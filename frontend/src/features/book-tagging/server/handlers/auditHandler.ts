import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";
import { connectDb } from "@shared/server/db.js";
import { apiError, assertSameOrigin, HttpError, readJsonBody } from "@shared/server/http.js";
import Book from "@features/proofreader/server/models/Book.js";
import Page from "@features/proofreader/server/models/Page.js";
import { ensureLocalPdf } from "@features/proofreader/server/services/queue.js";
import {
  extractPageLayout,
  extractPageText,
  renderPageJpeg,
  withPdf,
} from "@features/proofreader/server/services/pdf.js";
import TaggingSession from "../models/TaggingSession.js";
import TagMemoryRule from "../models/TagMemoryRule.js";
import ActivityLabelRule from "../models/ActivityLabelRule.js";
import { resolveNcfTarget } from "../stageSubjectMapper.js";
import { runStandaloneTaggingAudit, runTaggingAuditorChat } from "../taggingLlmService.js";
import { runTaggingAgentGraph } from "@features/agent-graph/server/graphs/taggingGraph.js";
import { serializeSession } from "../serializeSession.js";

const VALID_STAGES = new Set(["Foundational", "Preparatory", "Middle"]);

function buildMarkdownFromProofreaderPages(pages: any[]) {
  return (pages || [])
    .map((p) => {
      const text = String(p.structuredText || p.textExtract || "").trim();
      return text ? `## Page ${p.pageNumber}\n${text}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}

function collectProofreaderPageTags(pages: any[]) {
  const collected: any[] = [];
  for (const p of pages || []) {
    if (Array.isArray(p.pageTags) && p.pageTags.length > 0) {
      for (const tag of p.pageTags) {
        collected.push({
          ...tag,
          pageNumber: tag.pageNumber || `Page ${p.pageNumber}`,
          pageNum: tag.pageNum || p.pageNumber,
        });
      }
    }
  }
  return collected;
}

async function fillMissingBookMarkdown(book: any, pages: any[]) {
  const byPage = new Map<number, string>();
  for (const p of pages || []) {
    const t = String(p.structuredText || p.textExtract || "").trim();
    if (t) byPage.set(Number(p.pageNumber), t);
  }

  const totalPages = Math.max(1, Number(book?.pageCount || pages?.length || 1));
  const missingNums: number[] = [];
  for (let n = 1; n <= totalPages; n++) {
    if (!byPage.get(n)) missingNums.push(n);
  }

  if (missingNums.length > 0) {
    try {
      const pdfPath = await ensureLocalPdf(book);
      await withPdf(pdfPath, async (doc: any) => {
        for (const n of missingNums) {
          try {
            const text = await extractPageText(doc, n);
            if (text && String(text).trim()) {
              byPage.set(n, String(text).trim());
            }
          } catch {
            // skip unreadable page
          }
        }
      });
    } catch {
      // Graceful degradation if source PDF is not locally available
    }
  }

  const orderedChunks: string[] = [];
  for (let n = 1; n <= totalPages; n++) {
    const t = byPage.get(n);
    if (t) orderedChunks.push(`## Page ${n}\n${t}`);
  }
  return orderedChunks.join("\n\n");
}

function mergeBatchActivities(
  existing: any[],
  incoming: any[],
  pageRange: { start: number; end: number } | null,
  forceRetagPage = false
) {
  if (!pageRange) return incoming;
  const { start, end } = pageRange;
  const pageNumOf = (item: any) =>
    Number(item?.pageNum || String(item?.pageNumber || "").replace(/\D+/g, "") || 0);

  const inRangeExisting = (existing || []).filter((item) => {
    const pNum = pageNumOf(item);
    return pNum >= start && pNum <= end;
  });

  // Preserve prior reviewer decisions & author/memory tags unless explicitly re-tagging the page
  const hydratedIncoming = (incoming || []).map((inc) => {
    const pNum = pageNumOf(inc);
    const match = inRangeExisting.find(
      (old) =>
        old.id === inc.id ||
        (pageNumOf(old) === pNum &&
          old.competencyCode === inc.competencyCode &&
          old.reviewDecision &&
          old.reviewDecision !== "pending")
    );
    if (match?.tagSource === "author" && !forceRetagPage) {
      return match;
    }
    if (match?.reviewDecision && match.reviewDecision !== "pending") {
      return { ...inc, reviewDecision: match.reviewDecision };
    }
    return inc;
  });

  const extraPreserved = forceRetagPage
    ? []
    : inRangeExisting.filter(
        (old) =>
          (old.tagSource === "memory" || old.tagSource === "author") &&
          !hydratedIncoming.some((inc) => inc.id === old.id)
      );

  const kept = (existing || []).filter((item) => {
    const pNum = pageNumOf(item);
    return pNum < start || pNum > end;
  });
  return [...kept, ...extraPreserved, ...hydratedIncoming].sort(
    (a, b) => pageNumOf(a) - pageNumOf(b)
  );
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function sanitizeClientPageImages(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const valid: Array<{ pageNumber: number; base64: string; mimeType: string }> = [];
  for (const item of raw.slice(0, 5)) {
    if (!item || typeof item !== "object") continue;
    const pageNumber = Number((item as any).pageNumber);
    const mimeType = String((item as any).mimeType || "image/jpeg").toLowerCase();
    const base64 = String((item as any).base64 || "").trim();
    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      !ALLOWED_IMAGE_MIME_TYPES.has(mimeType) ||
      !base64 ||
      base64.length > 1_500_000
    ) {
      continue;
    }
    valid.push({ pageNumber, mimeType, base64 });
  }
  return valid;
}

async function renderProofreaderBatchMedia(
  book: any,
  pageRange: { start: number; end: number } | null,
  pageCount: number
) {
  const start = pageRange ? Math.max(1, pageRange.start) : 1;
  const end = pageRange
    ? Math.min(pageCount, Math.max(start, Math.min(start + 4, pageRange.end)))
    : Math.min(pageCount, 3);

  const pageImages: Array<{ pageNumber: number; base64: string; mimeType: string }> = [];
  const layoutByPage = new Map<number, any[]>();

  try {
    const pdfPath = await ensureLocalPdf(book);
    await withPdf(pdfPath, async (doc: any) => {
      for (let n = start; n <= end; n++) {
        const tempPath = path.join(
          os.tmpdir(),
          `tagging_${book._id}_p${n}_${crypto.randomUUID()}.jpg`
        );
        try {
          await renderPageJpeg(doc, n, tempPath, 1.35, { maxSide: 1150, quality: 72 });
          const bytes = await fs.readFile(tempPath);
          pageImages.push({
            pageNumber: n,
            base64: bytes.toString("base64"),
            mimeType: "image/jpeg",
          });
        } catch {
          // skip unreadable page render
        } finally {
          await fs.unlink(tempPath).catch(() => {});
        }

        try {
          const layoutItems = await extractPageLayout(doc, n);
          if (Array.isArray(layoutItems) && layoutItems.length > 0) {
            layoutByPage.set(n, layoutItems);
          }
        } catch {
          // non-fatal layout extraction failure
        }
      }
    });
  } catch {
    // Graceful fallback to text-only if PDF is unavailable locally
  }

  return { pageImages, layoutByPage };
}

export async function postTagging(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request);
    await connectDb();

    const mode = String(body.mode || "audit");
    if (!["audit", "chat", "import-proofreader-book", "extract"].includes(mode)) {
      throw new HttpError(400, "Invalid tagging mode.");
    }

    let stage = String(body.stage || "Middle");
    let subject = String(body.subject || "Science");
    const language = body.language === "Hindi" ? "Hindi" : "English";
    const taggingGranularity: "block" | "whole_page" =
      body.taggingGranularity === "whole_page" ? "whole_page" : "block";
    const targetSdgs =
      Array.isArray(body.targetSdgs) && body.targetSdgs.length > 0
        ? body.targetSdgs.map(String)
        : ["SDG 4", "SDG 5"];

    let markdown = typeof body.structuredMarkdown === "string" ? body.structuredMarkdown : "";
    let filename = String(body.filename || "Chapter.pdf");
    let pageCount = Number(body.pageCount || 1);
    let syncedActivities: any[] = [];
    let loadedBook: any = null;
    const proofreaderBookId: string | null = body.proofreaderBookId
      ? String(body.proofreaderBookId)
      : null;

    if (proofreaderBookId) {
      if (!mongoose.isValidObjectId(proofreaderBookId)) {
        throw new HttpError(400, "Invalid Proofreader book ID.");
      }
      loadedBook = await Book.findById(proofreaderBookId).lean();
      if (!loadedBook) throw new HttpError(404, "Proofreader book not found.");

      const pages: any[] = await Page.find({ bookId: loadedBook._id })
        .sort({ pageNumber: 1 })
        .select("pageNumber textExtract structuredText pageTags")
        .lean();

      filename = loadedBook.originalName || loadedBook.title || filename;
      pageCount = Number(loadedBook.pageCount || pages.length || 1);

      if (!markdown.trim()) {
        markdown =
          mode === "import-proofreader-book" || mode === "extract"
            ? await fillMissingBookMarkdown(loadedBook, pages)
            : buildMarkdownFromProofreaderPages(pages);
      }
      syncedActivities = collectProofreaderPageTags(pages);

      if (!body.stage || !body.subject) {
        const mapped = resolveNcfTarget({
          classLevel: loadedBook.classLevel || "",
          subject: loadedBook.subject || "",
          explicitStage: loadedBook.taggingConfig?.stage || "",
          explicitSubject: loadedBook.taggingConfig?.subject || "",
        });
        if (mapped.applicable && mapped.stage && mapped.subject) {
          stage = body.stage || mapped.stage;
          subject = body.subject || mapped.subject;
        }
      }
    }

    if (!VALID_STAGES.has(stage)) {
      stage = "Middle";
    }

    // Mode 1: Import/Sync active Proofreader book directly into a TaggingSession
    if (mode === "import-proofreader-book") {
      if (!proofreaderBookId) {
        throw new HttpError(400, "proofreaderBookId is required.");
      }
      let existing: any = await TaggingSession.findOne({ proofreaderBookId }).sort({
        updatedAt: -1,
      });
      if (!existing) {
        existing = await TaggingSession.create({
          title: filename.replace(/\.pdf$/i, ""),
          filename,
          proofreaderBookId,
          stage,
          subject,
          language,
          taggingGranularity,
          targetSdgs,
          pageCount,
          structuredMarkdown: markdown.slice(0, 1_500_000),
          activities: syncedActivities,
          omittedCount: 0,
          chatHistory: [
            {
              id: `ai-init-${Date.now()}`,
              sender: "ai",
              text:
                syncedActivities.length > 0
                  ? `Synced **${filename}** (${pageCount} pages) with **${syncedActivities.length} verified tag(s)** from Proofreader. Click **Audit Whole Book** to tag all remaining pages.`
                  : `Loaded **${filename}** (${pageCount} pages, Stage: **${stage}**, Subject: **${subject}**). Click **Audit Whole Book** to tag every page across the book.`,
            },
          ],
          lastActivePage: Number(body.lastActivePage || 1),
        });
      } else {
        if (body.refreshText && markdown.trim()) {
          existing.structuredMarkdown = markdown.slice(0, 1_500_000);
        }
        if (syncedActivities.length > 0 && (!existing.activities || existing.activities.length === 0)) {
          existing.activities = syncedActivities;
        }
        existing.pageCount = pageCount;
        await existing.save();
      }
      return NextResponse.json({
        session: serializeSession(existing, true),
        syncedFromProofreader: syncedActivities.length,
      });
    }

    // Mode 2: Interactive NCF Auditor Chat
    if (mode === "chat") {
      const message = String(body.message || "").trim();
      if (!message) throw new HttpError(400, "A chat message is required.");
      const history = Array.isArray(body.history) ? body.history : [];
      const result = await runTaggingAuditorChat({
        message,
        history,
        structuredMarkdown: markdown,
        stage,
        subject,
        targetSdgs,
        language,
        deepThink: Boolean(body.deepThink),
      });

      if (body.sessionId && mongoose.isValidObjectId(String(body.sessionId))) {
        const userMsg = {
          id: `u-${Date.now()}`,
          sender: "user",
          text: message,
          createdAt: new Date().toISOString(),
        };
        const aiMsg = {
          id: `a-${Date.now() + 1}`,
          sender: "ai",
          text: result.reply,
          createdAt: new Date().toISOString(),
        };
        await TaggingSession.updateOne(
          { _id: body.sessionId },
          { $push: { chatHistory: { $each: [userMsg, aiMsg] } } }
        ).catch(() => {});
      }

      return NextResponse.json({ reply: result.reply, modelUsed: result.modelUsed });
    }

    // Mode 4: Deterministic Step-1 Extraction + Supervised Activity Labels + Tag Memory (via LangGraph)
    if (mode === "extract") {
      let sourceMarkdown = markdown;
      let existingSession: any = null;
      if (body.sessionId && mongoose.isValidObjectId(String(body.sessionId))) {
        existingSession = await TaggingSession.findById(body.sessionId);
        if (!sourceMarkdown.trim() && existingSession?.structuredMarkdown) {
          sourceMarkdown = existingSession.structuredMarkdown;
        }
      }

      const [memoryRules, activityLabelRules] = await Promise.all([
        TagMemoryRule.find({ stage, subject, autoApply: true })
          .sort({ approvalCount: -1, matchCount: -1 })
          .limit(60)
          .lean()
          .catch(() => []),
        ActivityLabelRule.find({
          enabled: true,
          $and: [
            { $or: [{ stage }, { stage: "" }] },
            { $or: [{ subject }, { subject: "" }] },
          ],
        })
          .sort({ confirmCount: -1, matchCount: -1 })
          .limit(60)
          .lean()
          .catch(() => []),
      ]);

      const reviewerMappedBlocks = Array.isArray(body.reviewerMappedBlocks)
        ? body.reviewerMappedBlocks
        : Array.isArray(existingSession?.mappedBlocks)
        ? existingSession.mappedBlocks
        : [];

      const graphResult = await runTaggingAgentGraph(
        {
          mode: "extract",
          structuredMarkdown: sourceMarkdown,
          stage,
          subject,
          language,
          targetSdgs,
          taggingGranularity,
          memoryRules,
          activityLabelRules,
          reviewerMappedBlocks,
          supervisedOnly: Boolean(body.supervisedOnly),
        },
        {
          sessionId: existingSession ? String(existingSession._id) : null,
          bookId: proofreaderBookId,
        }
      );

      const applyMemory = body.applyMemory !== false;
      if (applyMemory && graphResult.matchedRuleIds?.length > 0) {
        await TagMemoryRule.updateMany(
          { _id: { $in: graphResult.matchedRuleIds } },
          { $inc: { matchCount: 1 }, $set: { lastMatchedAt: new Date() } }
        ).catch(() => {});
      }

      const matchedLabelIds = [
        ...(graphResult.matchedIncludeLabelIds || []),
        ...(graphResult.matchedExcludeLabelIds || []),
      ].filter((id: string) => mongoose.isValidObjectId(id));
      if (matchedLabelIds.length > 0) {
        await ActivityLabelRule.updateMany(
          { _id: { $in: matchedLabelIds } },
          { $inc: { matchCount: 1 }, $set: { lastMatchedAt: new Date() } }
        ).catch(() => {});
      }

      let mergedActivities = existingSession?.activities || [];
      if (existingSession && body.persistPreTagged !== false) {
        const granularityChanged =
          (existingSession.taggingGranularity || "block") !== taggingGranularity;
        const baseList = granularityChanged ? [] : (existingSession.activities || []);
        const existingById = new Map<string, any>(baseList.map((a: any) => [a.id, a]));
        for (const pre of graphResult.memoryResolvedActivities || []) {
          const prev: any = existingById.get(pre.id);
          if (!prev || prev.tagSource === "memory") {
            existingById.set(pre.id, {
              ...(prev || {}),
              ...pre,
              reviewDecision: prev?.reviewDecision && prev.reviewDecision !== "pending" ? prev.reviewDecision : "pending",
              ...(prev?.box ? { box: prev.box, boxSource: prev.boxSource } : {}),
            });
          }
        }
        mergedActivities = Array.from(existingById.values()).sort(
          (a: any, b: any) => Number(a.pageNum || 0) - Number(b.pageNum || 0)
        );
        existingSession.stage = stage;
        existingSession.subject = subject;
        existingSession.language = language;
        existingSession.taggingGranularity = taggingGranularity;
        existingSession.targetSdgs = targetSdgs;
        existingSession.activities = mergedActivities;
        await existingSession.save();
      }

      return NextResponse.json({
        extractedQueue: graphResult.extractedQueue || [],
        preTaggedActivities: graphResult.memoryResolvedActivities || [],
        activities: mergedActivities,
        matchedRuleIds: graphResult.matchedRuleIds || [],
        matchedLabelIds,
        stats: graphResult.extractionStats || { skippedNoise: graphResult.skippedNoiseCount || 0 },
        agentTrace: graphResult.agentTrace || [],
        runId: graphResult.runId,
        memoryRulesCount: memoryRules.length,
        activityLabelsCount: activityLabelRules.length,
      });
    }

    // Mode 3: Verified Structured Audit (whole-book batched or single range)
    if (markdown.length > 1_500_000) {
      throw new HttpError(413, "Document text exceeds 1.5 MB limit.");
    }

    const pageRange =
      body.pageRange &&
      Number.isInteger(Number(body.pageRange.start)) &&
      Number.isInteger(Number(body.pageRange.end))
        ? { start: Number(body.pageRange.start), end: Number(body.pageRange.end) }
        : null;

    let pageImages = sanitizeClientPageImages(body.pageImages);
    let layoutByPage: Map<number, any[]> | null = null;

    if (loadedBook) {
      const serverMedia = await renderProofreaderBatchMedia(loadedBook, pageRange, pageCount);
      if (pageImages.length === 0) pageImages = serverMedia.pageImages;
      if (serverMedia.layoutByPage.size > 0) layoutByPage = serverMedia.layoutByPage;
    }

    if (!markdown.trim() && pageImages.length === 0) {
      throw new HttpError(
        400,
        "No extracted page text or page images are available for this range. Try uploading the PDF directly or ensure local storage is accessible."
      );
    }

    let existingSessionForAudit: any = null;
    if (body.sessionId && mongoose.isValidObjectId(String(body.sessionId))) {
      existingSessionForAudit = await TaggingSession.findById(body.sessionId);
    }

    const [activeMemoryRules, activeLabelRules] = await Promise.all([
      TagMemoryRule.find({ stage, subject, autoApply: true })
        .sort({ approvalCount: -1, matchCount: -1 })
        .limit(40)
        .lean()
        .catch(() => []),
      ActivityLabelRule.find({
        enabled: true,
        $and: [
          { $or: [{ stage }, { stage: "" }] },
          { $or: [{ subject }, { subject: "" }] },
        ],
      })
        .sort({ confirmCount: -1, matchCount: -1 })
        .limit(60)
        .lean()
        .catch(() => []),
    ]);

    const reviewerMappedBlocks = Array.isArray(body.reviewerMappedBlocks)
      ? body.reviewerMappedBlocks
      : Array.isArray(existingSessionForAudit?.mappedBlocks)
      ? existingSessionForAudit.mappedBlocks
      : [];

    const excludedSegmentIds = Array.isArray(body.excludedSegmentIds)
      ? body.excludedSegmentIds.map(String)
      : null;

    const auditResult = await runStandaloneTaggingAudit({
      structuredMarkdown: markdown,
      stage,
      subject,
      targetSdgs,
      language,
      pageRange,
      pageImages,
      layoutByPage,
      memoryRules: activeMemoryRules,
      activityLabelRules: activeLabelRules,
      reviewerMappedBlocks,
      excludedSegmentIds,
      taggingGranularity,
      forceRetagPage: Boolean(body.forceRetagPage),
      skipMemoryMatched: Boolean(body.skipMemoryMatched ?? true),
      sessionId: existingSessionForAudit ? String(existingSessionForAudit._id) : null,
      bookId: proofreaderBookId,
    });

    if (auditResult.matchedRuleIds?.length > 0) {
      await TagMemoryRule.updateMany(
        { _id: { $in: auditResult.matchedRuleIds.filter((id: string) => mongoose.isValidObjectId(id)) } },
        { $inc: { matchCount: 1 }, $set: { lastMatchedAt: new Date() } }
      ).catch(() => {});
    }

    let mergedActivities = auditResult.activities;

    if (existingSessionForAudit) {
      mergedActivities = body.appendToSession
        ? mergeBatchActivities(
            existingSessionForAudit.activities || [],
            auditResult.activities,
            pageRange,
            Boolean(body.forceRetagPage)
          )
        : auditResult.activities;

      existingSessionForAudit.stage = stage;
      existingSessionForAudit.subject = subject;
      existingSessionForAudit.language = language;
      existingSessionForAudit.taggingGranularity = taggingGranularity;
      existingSessionForAudit.targetSdgs = targetSdgs;
      existingSessionForAudit.activities = mergedActivities;
      existingSessionForAudit.omittedCount = body.appendToSession
        ? (existingSessionForAudit.omittedCount || 0) + (auditResult.omittedCount || 0)
        : auditResult.omittedCount || 0;
      await existingSessionForAudit.save();
    }

    return NextResponse.json({
      activities: auditResult.activities,
      mergedActivities,
      totalDetected: auditResult.totalDetected,
      omittedCount: auditResult.omittedCount,
      pageRange,
      modelUsed: auditResult.modelUsed,
      agentTrace: auditResult.agentTrace || [],
    });
  } catch (error) {
    return apiError(error, "Book Tagging processing failed");
  }
}

export { serializeSession };
