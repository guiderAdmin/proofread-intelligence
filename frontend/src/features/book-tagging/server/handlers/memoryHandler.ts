import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDb } from "@shared/server/db.js";
import { apiError, assertSameOrigin, HttpError, readJsonBody } from "@shared/server/http.js";
import TagMemoryRule from "../models/TagMemoryRule.js";
import {
  buildMemoryRulePayload,
  serializeMemoryRule,
  shouldAutoDisableRule,
} from "../tagMemoryEngine.js";
import {
  findCompetencyInKnowledge,
  getValidSdgCodes,
  getValidSkillNames,
} from "../ncfKnowledgeEngine.js";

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

/**
 * Learn or reinforce an author-verified TagMemoryRule in MongoDB.
 */
export async function learnFromAuthorFeedback({
  stage,
  subject,
  activity,
  source = "approved",
  correctedFromCode = "",
  customTitle = "",
  customKeywords = null,
}: {
  stage: string;
  subject: string;
  activity: any;
  source?: "approved" | "corrected" | "manual";
  correctedFromCode?: string;
  customTitle?: string;
  customKeywords?: string[] | null;
}) {
  const payload = buildMemoryRulePayload({
    activity,
    stage,
    subject,
    source,
    correctedFromCode,
    customTitle,
    customKeywords,
  });
  if (!payload) return null;

  const existingCandidates: any[] = await TagMemoryRule.find({
    stage: payload.stage,
    subject: payload.subject,
    competencyCode: payload.competencyCode,
  }).limit(25);

  const match = existingCandidates.find(
    (doc) => jaccardOverlap(doc.triggerKeywords || [], payload.triggerKeywords) >= 0.45
  );

  if (match) {
    const mergedKeywords = Array.from(
      new Set([...(match.triggerKeywords || []), ...payload.triggerKeywords])
    ).slice(0, 12);
    const mergedExcerpts = Array.from(
      new Set([...(match.sampleExcerpts || []), ...(payload.sampleExcerpts || [])])
    ).slice(0, 4);
    match.triggerKeywords = mergedKeywords;
    match.sampleExcerpts = mergedExcerpts;
    match.approvalCount = Number(match.approvalCount || 1) + 1;
    if (payload.rationale && !match.rationale) match.rationale = payload.rationale;
    if (source === "corrected") {
      match.source = "corrected";
      if (correctedFromCode) match.correctedFromCode = correctedFromCode;
    }
    match.autoApply = true;
    await match.save();
    return serializeMemoryRule(match);
  }

  const created = await TagMemoryRule.create({
    ...payload,
    approvalCount: 1,
    matchCount: 0,
    dismissCount: 0,
  });
  return serializeMemoryRule(created);
}

/**
 * Self-healing calibration: record author dismissal of a memory-matched tag
 * and disable autoApply automatically if the rule proves inaccurate.
 */
export async function recordMemoryDismissal(ruleId: string) {
  if (!ruleId || !mongoose.isValidObjectId(ruleId)) return null;
  const doc: any = await TagMemoryRule.findById(ruleId);
  if (!doc) return null;
  doc.dismissCount = Number(doc.dismissCount || 0) + 1;
  if (shouldAutoDisableRule(doc.approvalCount, doc.dismissCount)) {
    doc.autoApply = false;
  }
  await doc.save();
  return serializeMemoryRule(doc);
}

export async function listMemoryRules(request: NextRequest) {
  try {
    await connectDb();
    const { searchParams } = new URL(request.url);
    const stage = searchParams.get("stage");
    const subject = searchParams.get("subject");

    const filter: Record<string, any> = {};
    if (stage && ["Foundational", "Preparatory", "Middle"].includes(stage)) {
      filter.stage = stage;
    }
    if (subject && subject.trim()) {
      filter.subject = subject.trim();
    }

    const docs = await TagMemoryRule.find(filter)
      .sort({ approvalCount: -1, matchCount: -1, updatedAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json({
      rules: docs.map((d: any) => serializeMemoryRule(d)),
    });
  } catch (error) {
    return apiError(error, "Unable to load Tag Memory rules");
  }
}

export async function createOrLearnMemoryRule(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request);
    await connectDb();

    const stage = ["Foundational", "Preparatory", "Middle"].includes(String(body.stage))
      ? String(body.stage)
      : "Middle";
    const subject = String(body.subject || "").trim();
    if (!subject) throw new HttpError(400, "subject is required.");

    const learned = await learnFromAuthorFeedback({
      stage,
      subject,
      activity: body.activity || {
        activityName: body.title,
        competencyCode: body.competencyCode,
        skillName: body.skillName,
        sdgGoals: body.sdgGoals,
        sourceExcerpt: body.sampleExcerpt,
        whyCompetencyFits: body.rationale,
        activityFormat: body.activityFormat,
      },
      source: body.source === "corrected" ? "corrected" : body.source === "approved" ? "approved" : "manual",
      correctedFromCode: String(body.correctedFromCode || ""),
      customTitle: String(body.title || ""),
      customKeywords: Array.isArray(body.triggerKeywords) ? body.triggerKeywords.map(String) : null,
    });

    if (!learned) {
      throw new HttpError(400, "Valid official NCF competencyCode, skillName, and trigger keywords are required.");
    }

    return NextResponse.json({ rule: learned }, { status: 201 });
  } catch (error) {
    return apiError(error, "Unable to save Tag Memory rule");
  }
}

export async function updateMemoryRule(request: NextRequest, id: string) {
  try {
    assertSameOrigin(request);
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid rule ID.");
    const body = await readJsonBody(request);
    await connectDb();

    const existing: any = await TagMemoryRule.findById(id);
    if (!existing) throw new HttpError(404, "Tag Memory rule not found.");

    if (typeof body.autoApply === "boolean") {
      existing.autoApply = body.autoApply;
    }
    if (typeof body.title === "string" && body.title.trim()) {
      existing.title = body.title.trim().slice(0, 140);
    }
    if (typeof body.rationale === "string") {
      existing.rationale = body.rationale.trim().slice(0, 280);
    }
    if (Array.isArray(body.triggerKeywords)) {
      existing.triggerKeywords = body.triggerKeywords
        .map((k: unknown) => String(k || "").trim().toLowerCase())
        .filter((k: string) => k.length >= 3)
        .slice(0, 12);
    }
    if (typeof body.competencyCode === "string" && body.competencyCode.trim()) {
      const comp = findCompetencyInKnowledge(existing.stage, existing.subject, body.competencyCode);
      if (!comp) throw new HttpError(400, `Competency ${body.competencyCode} not valid for ${existing.stage} (${existing.subject}).`);
      existing.competencyCode = comp.competencyCode;
      existing.curricularGoalCode = comp.curricularGoalCode;
      existing.competencyText = comp.competencyText;
    }
    if (typeof body.skillName === "string" && body.skillName.trim()) {
      const validSkills = getValidSkillNames();
      if (!validSkills.has(body.skillName.trim())) {
        throw new HttpError(400, `Skill "${body.skillName}" is not an official 21st Century Skill.`);
      }
      existing.skillName = body.skillName.trim();
    }
    if (Array.isArray(body.sdgGoals)) {
      const validSdgs = getValidSdgCodes();
      existing.sdgGoals = body.sdgGoals.map(String).filter((c: string) => validSdgs.has(c)).slice(0, 2);
    }

    await existing.save();
    return NextResponse.json({ rule: serializeMemoryRule(existing) });
  } catch (error) {
    return apiError(error, "Unable to update Tag Memory rule");
  }
}

export async function deleteMemoryRule(request: NextRequest, id: string) {
  try {
    assertSameOrigin(request);
    if (!mongoose.isValidObjectId(id)) throw new HttpError(400, "Invalid rule ID.");
    await connectDb();
    await TagMemoryRule.deleteOne({ _id: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error, "Unable to delete Tag Memory rule");
  }
}
