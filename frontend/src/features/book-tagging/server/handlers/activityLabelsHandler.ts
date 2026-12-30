import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDb } from "@shared/server/db.js";
import { apiError, assertSameOrigin, HttpError, readJsonBody } from "@shared/server/http.js";
import ActivityLabelRule from "../models/ActivityLabelRule.js";
import TaggingSession from "../models/TaggingSession.js";
import {
  buildActivityLabelPayload,
  inferZoneFromBox,
  serializeActivityLabelRule,
} from "../activityLabelEngine.js";
import { serializeSession } from "../serializeSession.js";

function jaccardOverlap(a: string[], b: string[]): number {
  const setA = new Set(a || []);
  const setB = new Set(b || []);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const item of setA) {
    if (setB.has(item)) inter += 1;
  }
  return inter / Math.max(1, setA.size + setB.size - inter);
}

export async function listActivityLabels(request: NextRequest) {
  try {
    await connectDb();
    const { searchParams } = new URL(request.url);
    const stage = searchParams.get("stage");
    const subject = searchParams.get("subject");

    const filter: Record<string, any> = {};
    if (stage && ["Foundational", "Preparatory", "Middle"].includes(stage)) {
      filter.$or = [{ stage }, { stage: "" }];
    }
    if (subject && subject.trim()) {
      const subjCond = [{ subject: subject.trim() }, { subject: "" }];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: subjCond }];
        delete filter.$or;
      } else {
        filter.$or = subjCond;
      }
    }

    const docs = await ActivityLabelRule.find(filter)
      .sort({ confirmCount: -1, matchCount: -1, updatedAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({
      rules: docs.map((d: any) => serializeActivityLabelRule(d)),
    });
  } catch (error) {
    return apiError(error, "Unable to load supervised activity labels");
  }
}

export async function createActivityLabel(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request);
    await connectDb();

    const payload = buildActivityLabelPayload({
      title: String(body.title || ""),
      excerpt: String(body.excerpt || body.sampleExcerpt || body.rawText || ""),
      box: body.box || body.sampleBox || null,
      activityFormat: String(body.activityFormat || ""),
      labelKind: body.labelKind === "exclude_noise" ? "exclude_noise" : "include_activity",
      matchStrategy:
        body.matchStrategy === "theme" || body.matchStrategy === "hybrid" || body.matchStrategy === "format"
          ? body.matchStrategy
          : "format",
      stage: String(body.stage || ""),
      subject: String(body.subject || ""),
      headingPattern: String(body.headingPattern || ""),
      triggerKeywords: Array.isArray(body.triggerKeywords) ? body.triggerKeywords.map(String) : null,
      themeKeywords: Array.isArray(body.themeKeywords) ? body.themeKeywords.map(String) : null,
    });

    if (!payload) {
      throw new HttpError(400, "Provide an activity title, heading pattern, or excerpt to save a supervised label.");
    }

    const existingCandidates: any[] = await ActivityLabelRule.find({
      labelKind: payload.labelKind,
    }).limit(50);

    const existing = existingCandidates.find((doc) => {
      if ((doc.matchStrategy || "format") !== payload.matchStrategy) return false;
      if (payload.matchStrategy === "format") {
        return (
          doc.formatSignature?.formatType &&
          payload.formatSignature?.formatType &&
          doc.formatSignature.formatType === payload.formatSignature.formatType &&
          Boolean(doc.formatSignature.hasBlanks) === Boolean(payload.formatSignature.hasBlanks) &&
          Boolean(doc.formatSignature.hasOptionMarkers) === Boolean(payload.formatSignature.hasOptionMarkers)
        );
      }
      return (
        (payload.headingPattern &&
          doc.headingPattern &&
          doc.headingPattern === payload.headingPattern) ||
        jaccardOverlap(doc.themeKeywords || doc.triggerKeywords || [], payload.themeKeywords || payload.triggerKeywords) >= 0.5
      );
    });

    let savedRule: any;
    if (existing) {
      existing.triggerKeywords = Array.from(
        new Set([...(existing.triggerKeywords || []), ...payload.triggerKeywords])
      ).slice(0, 12);
      existing.themeKeywords = Array.from(
        new Set([...(existing.themeKeywords || []), ...(payload.themeKeywords || [])])
      ).slice(0, 14);
      existing.matchStrategy = payload.matchStrategy;
      if (payload.formatSignature) existing.formatSignature = payload.formatSignature;
      existing.confirmCount = Number(existing.confirmCount || 1) + 1;
      existing.enabled = true;
      if (payload.sampleBox) existing.sampleBox = payload.sampleBox;
      if (payload.activityFormat) existing.activityFormat = payload.activityFormat;
      await existing.save();
      savedRule = serializeActivityLabelRule(existing);
    } else {
      const created = await ActivityLabelRule.create({
        ...payload,
        confirmCount: 1,
        matchCount: 0,
      });
      savedRule = serializeActivityLabelRule(created);
    }

    // Optionally persist the reviewer-mapped box block onto the active TaggingSession
    let updatedSession: any = null;
    if (
      body.sessionId &&
      mongoose.isValidObjectId(String(body.sessionId)) &&
      body.mappedBlock &&
      typeof body.mappedBlock === "object"
    ) {
      const sessionDoc: any = await TaggingSession.findById(body.sessionId);
      if (sessionDoc) {
        const mb = body.mappedBlock as any;
        const pageNumber = Math.max(1, Number(mb.pageNumber || 1));
        const newBlock = {
          id: String(mb.id || `p${pageNumber}-map-${Date.now()}`),
          pageNumber,
          title: payload.title,
          activityFormat: payload.activityFormat,
          positionAnchor: mb.positionAnchor || inferZoneFromBox(payload.sampleBox),
          lineStart: Number(mb.lineStart || 1),
          lineEnd: Number(mb.lineEnd || 1),
          excerpt: payload.sampleExcerpt,
          rawText: String(mb.rawText || payload.sampleExcerpt),
          printedTags: mb.printedTags || { curricularGoals: [], competencies: [], sdgs: [] },
          ...(payload.sampleBox ? { box: payload.sampleBox } : {}),
          detectionSource: "reviewer_mapped",
          matchedLabelTitle: savedRule.title,
          labelRuleId: savedRule.id,
        };
        const currentMapped = Array.isArray(sessionDoc.mappedBlocks) ? sessionDoc.mappedBlocks : [];
        sessionDoc.mappedBlocks = [
          ...currentMapped.filter((b: any) => b.id !== newBlock.id),
          newBlock,
        ];
        sessionDoc.markModified("mappedBlocks");
        await sessionDoc.save();
        updatedSession = serializeSession(sessionDoc, true);
      }
    }

    return NextResponse.json(
      { rule: savedRule, ...(updatedSession ? { session: updatedSession } : {}) },
      { status: 201 }
    );
  } catch (error) {
    return apiError(error, "Unable to save supervised activity label");
  }
}

export async function updateActivityLabel(request: NextRequest, id: string) {
  try {
    assertSameOrigin(request);
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid label rule ID.");
    const body = await readJsonBody(request);
    await connectDb();

    const existing: any = await ActivityLabelRule.findById(id);
    if (!existing) throw new HttpError(404, "Activity label rule not found.");

    if (typeof body.enabled === "boolean") existing.enabled = body.enabled;
    if (typeof body.title === "string" && body.title.trim()) {
      existing.title = body.title.trim().slice(0, 140);
    }
    if (typeof body.headingPattern === "string") {
      existing.headingPattern = body.headingPattern.trim().toLowerCase();
    }
    if (body.labelKind === "include_activity" || body.labelKind === "exclude_noise") {
      existing.labelKind = body.labelKind;
    }
    if (body.matchStrategy === "format" || body.matchStrategy === "theme" || body.matchStrategy === "hybrid") {
      existing.matchStrategy = body.matchStrategy;
    }
    if (body.confirm === true) {
      existing.confirmCount = Number(existing.confirmCount || 1) + 1;
    }

    await existing.save();
    return NextResponse.json({ rule: serializeActivityLabelRule(existing) });
  } catch (error) {
    return apiError(error, "Unable to update supervised activity label");
  }
}

export async function deleteActivityLabel(request: NextRequest, id: string) {
  try {
    assertSameOrigin(request);
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid label rule ID.");
    await connectDb();
    await ActivityLabelRule.deleteOne({ _id: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error, "Unable to delete supervised activity label");
  }
}
