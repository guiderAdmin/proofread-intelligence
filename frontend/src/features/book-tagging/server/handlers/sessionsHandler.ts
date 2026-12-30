import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDb } from "@shared/server/db.js";
import { apiError, assertSameOrigin, HttpError, readJsonBody } from "@shared/server/http.js";
import TaggingSession from "../models/TaggingSession.js";
import { serializeSession } from "../serializeSession.js";
import {
  findCompetencyInKnowledge,
  getValidSdgCodes,
  getValidSkillNames,
} from "../ncfKnowledgeEngine.js";
import {
  learnFromAuthorFeedback,
  recordMemoryDismissal,
} from "./memoryHandler";

export async function listTaggingSessions() {
  try {
    await connectDb();
    const docs = await TaggingSession.find()
      .select("-structuredMarkdown")
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();
    return NextResponse.json({
      sessions: docs.map((d: any) => serializeSession(d, false)),
    });
  } catch (error) {
    return apiError(error, "Unable to load tagging sessions");
  }
}

export async function createTaggingSession(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request);
    await connectDb();

    const filename = String(body.filename || "").trim();
    if (!filename) throw new HttpError(400, "filename is required.");

    const title = String(body.title || filename.replace(/\.pdf$/i, "")).slice(0, 180);
    const structuredMarkdown = String(body.structuredMarkdown || "").slice(0, 1_500_000);

    const created = await TaggingSession.create({
      title,
      filename,
      proofreaderBookId: body.proofreaderBookId && mongoose.isValidObjectId(String(body.proofreaderBookId))
        ? String(body.proofreaderBookId)
        : null,
      stage: ["Foundational", "Preparatory", "Middle"].includes(body.stage) ? body.stage : "Middle",
      subject: String(body.subject || "Science"),
      language: body.language === "Hindi" ? "Hindi" : "English",
      taggingGranularity: body.taggingGranularity === "whole_page" ? "whole_page" : "block",
      targetSdgs: Array.isArray(body.targetSdgs) ? body.targetSdgs.map(String) : ["SDG 4", "SDG 5"],
      pageCount: Math.max(1, Number(body.pageCount || 1)),
      structuredMarkdown,
      activities: Array.isArray(body.activities) ? body.activities : [],
      omittedCount: Number(body.omittedCount || 0),
      chatHistory: Array.isArray(body.chatHistory) && body.chatHistory.length > 0
        ? body.chatHistory
        : [
            {
              id: `ai-welcome-${Date.now()}`,
              sender: "ai",
              text: `Loaded **${filename}** (${Math.max(1, Number(body.pageCount || 1))} pages). Click **Run Verified Audit** to generate NCF 2023 Curricular Goals, Competencies, 21st Century Skills, and SDG tags, or ask about specific pages below.`,
            },
          ],
      lastActivePage: Math.max(1, Number(body.lastActivePage || 1)),
    });

    return NextResponse.json({ session: serializeSession(created, true) }, { status: 201 });
  } catch (error) {
    return apiError(error, "Unable to create tagging session");
  }
}

export async function getTaggingSession(_request: NextRequest, id: string) {
  try {
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid tagging session id");
    await connectDb();
    const doc = await TaggingSession.findById(id).lean();
    if (!doc) throw new HttpError(404, "Tagging session not found");
    return NextResponse.json({ session: serializeSession(doc, true) });
  } catch (error) {
    return apiError(error, "Unable to load tagging session");
  }
}

export async function updateTaggingSession(request: NextRequest, id: string) {
  try {
    assertSameOrigin(request);
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid tagging session id");
    const body = await readJsonBody(request);
    await connectDb();

    const existing: any = await TaggingSession.findById(id);
    if (!existing) throw new HttpError(404, "Tagging session not found");

    if (body.stage && ["Foundational", "Preparatory", "Middle"].includes(body.stage)) {
      existing.stage = body.stage;
    }
    if (typeof body.subject === "string" && body.subject.trim()) {
      existing.subject = body.subject.trim();
    }
    if (body.language === "English" || body.language === "Hindi") {
      existing.language = body.language;
    }
    if (body.taggingGranularity === "block" || body.taggingGranularity === "whole_page") {
      existing.taggingGranularity = body.taggingGranularity;
    }
    if (Array.isArray(body.targetSdgs)) {
      existing.targetSdgs = body.targetSdgs.map(String);
    }
    if (Number.isInteger(Number(body.lastActivePage)) && Number(body.lastActivePage) >= 1) {
      existing.lastActivePage = Number(body.lastActivePage);
    }
    if (Array.isArray(body.activities)) {
      existing.activities = body.activities;
    }
    if (Array.isArray(body.chatHistory)) {
      existing.chatHistory = body.chatHistory;
    }

    let learnedRule: any = null;

    // Granular activity human review decision update (+ supervised Tag Memory feedback)
    if (body.activityDecision && typeof body.activityDecision === "object") {
      const { activityId, decision, saveToMemory = true } = body.activityDecision as {
        activityId?: string;
        decision?: string;
        saveToMemory?: boolean;
      };
      const validDecisions = new Set(["pending", "approved", "flagged", "dismissed"]);
      if (!activityId || !decision || !validDecisions.has(decision)) {
        throw new HttpError(400, "Invalid activity review decision");
      }
      let targetActivity: any = null;
      existing.activities = (existing.activities || []).map((act: any) => {
        if (act.id !== activityId) return act;
        targetActivity = { ...act, reviewDecision: decision };
        return targetActivity;
      });
      existing.markModified("activities");

      if (targetActivity && decision === "approved" && saveToMemory !== false) {
        try {
          learnedRule = await learnFromAuthorFeedback({
            stage: existing.stage,
            subject: existing.subject,
            activity: targetActivity,
            source: targetActivity.tagSource === "author" ? "corrected" : "approved",
          });
        } catch {
          // Non-fatal learning failure
        }
      } else if (targetActivity && decision === "dismissed" && targetActivity.memoryRuleId) {
        await recordMemoryDismissal(String(targetActivity.memoryRuleId)).catch(() => {});
      }
    }

    // Author supervised tag edit/correction + immediate Tag Memory learning
    if (body.activityEdit && typeof body.activityEdit === "object") {
      const {
        activityId,
        competencyCode,
        skillName,
        sdgGoals,
        whyCompetencyFits,
        saveToMemory = true,
      } = body.activityEdit as {
        activityId?: string;
        competencyCode?: string;
        skillName?: string;
        sdgGoals?: string[];
        whyCompetencyFits?: string;
        saveToMemory?: boolean;
      };

      if (!activityId || !competencyCode || !skillName) {
        throw new HttpError(400, "activityId, competencyCode, and skillName are required.");
      }

      const comp = findCompetencyInKnowledge(existing.stage, existing.subject, competencyCode);
      if (!comp) {
        throw new HttpError(400, `Competency ${competencyCode} is not valid for ${existing.stage} (${existing.subject}).`);
      }
      const validSkills = getValidSkillNames();
      if (!validSkills.has(String(skillName).trim())) {
        throw new HttpError(400, `Skill "${skillName}" is not an official 21st Century Skill.`);
      }
      const validSdgs = getValidSdgCodes();
      const cleanedSdgs = Array.isArray(sdgGoals)
        ? sdgGoals.map(String).filter((code) => validSdgs.has(code)).slice(0, 2)
        : undefined;

      let editedActivity: any = null;
      let previousCode = "";

      existing.activities = (existing.activities || []).map((act: any) => {
        if (act.id !== activityId) return act;
        previousCode = act.competencyCode || "";
        editedActivity = {
          ...act,
          curricularGoalCode: comp.curricularGoalCode,
          curricularGoalName: comp.curricularGoalName,
          competencyCode: comp.competencyCode,
          competencyText: comp.competencyText,
          skillName: String(skillName).trim(),
          ...(cleanedSdgs !== undefined ? { sdgGoals: cleanedSdgs } : {}),
          ...(typeof whyCompetencyFits === "string" && whyCompetencyFits.trim()
            ? {
                whyCompetencyFits: whyCompetencyFits.trim(),
                whyNcfGuidelineFits: whyCompetencyFits.trim(),
              }
            : {}),
          auditStatus:
            act.printedCompetency && act.printedCompetency !== comp.competencyCode
              ? "Incorrect"
              : act.printedCompetency === comp.competencyCode
              ? "Correct"
              : "Missing",
          tagSource: "author",
          reviewDecision: "approved",
          confidence: 1,
        };
        return editedActivity;
      });
      existing.markModified("activities");

      if (!editedActivity) {
        throw new HttpError(404, "Activity not found in this session.");
      }

      if (saveToMemory !== false) {
        try {
          learnedRule = await learnFromAuthorFeedback({
            stage: existing.stage,
            subject: existing.subject,
            activity: editedActivity,
            source: "corrected",
            correctedFromCode: previousCode && previousCode !== comp.competencyCode ? previousCode : "",
          });
        } catch {
          // Non-fatal learning failure
        }
      }
    }

    await existing.save();
    return NextResponse.json({ session: serializeSession(existing, true), learnedRule });
  } catch (error) {
    return apiError(error, "Unable to update tagging session");
  }
}

export async function deleteTaggingSession(request: NextRequest, id: string) {
  try {
    assertSameOrigin(request);
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid tagging session id");
    await connectDb();
    await TaggingSession.deleteOne({ _id: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error, "Unable to delete tagging session");
  }
}
