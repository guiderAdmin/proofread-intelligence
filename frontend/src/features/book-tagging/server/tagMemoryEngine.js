import {
  findCompetencyInKnowledge,
  getValidSdgCodes,
  getValidSkillNames,
  normalizeCodeKey,
} from "./ncfKnowledgeEngine.js";
import { classifyActivityFormat, normalizeText } from "./hybridAuditEngine.js";

const MEMORY_STOP_WORDS = new Set([
  "about", "above", "after", "again", "all", "also", "among", "and", "any", "are", "ask", "based",
  "been", "below", "between", "both", "but", "can", "could", "does", "done", "each", "exercise",
  "fill", "find", "following", "for", "from", "give", "has", "have", "here", "how", "into", "its",
  "let", "line", "make", "more", "most", "much", "must", "name", "new", "not", "now", "one", "only",
  "other", "our", "out", "page", "part", "read", "same", "see", "she", "should", "show", "some",
  "such", "take", "tell", "than", "that", "the", "their", "them", "then", "there", "these", "they",
  "this", "three", "through", "two", "use", "using", "very", "was", "what", "when", "where", "which",
  "who", "why", "will", "with", "work", "would", "write", "you", "your", "yours",
]);

/**
 * Extract salient keywords from an activity block + title for supervised Tag Memory matching.
 */
export function extractTriggerKeywords(text, title = "", limit = 10) {
  const combined = `${title || ""} ${title || ""} ${text || ""}`;
  const rawTokens = normalizeText(combined)
    .split(" ")
    .filter((token) => token.length >= 3 && !MEMORY_STOP_WORDS.has(token) && !/^\d+$/.test(token));

  const counts = new Map();
  for (const token of rawTokens) {
    counts.set(token, (counts.get(token) || 0) + (token.length >= 6 ? 2 : 1));
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([token]) => token);
}

/**
 * Validate and construct a clean TagMemoryRule payload from an author-approved or corrected activity.
 * Returns null if competencyCode or skillName is invalid in the official NCF knowledge base.
 * @param {{
 *   activity: any,
 *   stage: string,
 *   subject: string,
 *   source?: string,
 *   correctedFromCode?: string,
 *   customTitle?: string,
 *   customKeywords?: string[] | null,
 * }} params
 */
export function buildMemoryRulePayload({
  activity,
  stage,
  subject,
  source = "approved",
  correctedFromCode = "",
  customTitle = "",
  customKeywords = null,
}) {
  if (!activity || !stage || !subject) return null;

  const competency = findCompetencyInKnowledge(stage, subject, activity.competencyCode);
  const validSkills = getValidSkillNames();
  const validSdgs = getValidSdgCodes();

  const skillName = String(activity.skillName || "").trim();
  if (!competency || !validSkills.has(skillName)) return null;

  const sourceText = String(
    activity.rawTaskText || activity.sourceExcerpt || activity.activityName || ""
  ).trim();
  const title = String(
    customTitle || activity.activityName || competency.curricularGoalName || competency.competencyCode
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);

  const keywords =
    Array.isArray(customKeywords) && customKeywords.length > 0
      ? customKeywords.map((k) => normalizeText(k)).filter((k) => k.length >= 3).slice(0, 12)
      : extractTriggerKeywords(sourceText, title, 10);

  if (keywords.length === 0) return null;

  const sampleExcerpt = String(activity.sourceExcerpt || sourceText.slice(0, 160)).trim();
  const sdgGoals = Array.isArray(activity.sdgGoals)
    ? activity.sdgGoals.map(String).filter((c) => validSdgs.has(c)).slice(0, 2)
    : [];

  return {
    title,
    stage,
    subject,
    activityFormat: String(activity.activityFormat || classifyActivityFormat(sourceText)),
    triggerKeywords: keywords,
    sampleExcerpts: sampleExcerpt ? [sampleExcerpt.slice(0, 200)] : [],
    curricularGoalCode: competency.curricularGoalCode,
    competencyCode: competency.competencyCode,
    competencyText: competency.competencyText,
    skillName,
    sdgGoals,
    rationale: String(activity.whyCompetencyFits || activity.whyNcfGuidelineFits || "").trim().slice(0, 280),
    autoApply: true,
    source: ["approved", "corrected", "manual"].includes(source) ? source : "approved",
    correctedFromCode: String(correctedFromCode || "").trim(),
  };
}

/**
 * Self-healing calibration: auto-disable rules repeatedly dismissed by authors.
 */
export function shouldAutoDisableRule(approvalCount = 1, dismissCount = 0) {
  const approvals = Math.max(0, Number(approvalCount) || 0);
  const dismissals = Math.max(0, Number(dismissCount) || 0);
  if (dismissals < 2) return false;
  return dismissals / Math.max(1, approvals + dismissals) >= 0.4;
}

/**
 * Compute similarity score between a segmented activity block and a saved TagMemoryRule.
 */
export function scoreMemoryRuleMatch(segment, rule) {
  const keywords = Array.isArray(rule?.triggerKeywords) ? rule.triggerKeywords : [];
  if (keywords.length === 0) return { score: 0, matchedKeywords: [] };

  const segmentTokens = new Set(extractTriggerKeywords(segment.text || "", segment.title || "", 40));
  const normalizedSegmentText = normalizeText(`${segment.title || ""} ${segment.text || ""}`);

  const matchedKeywords = [];
  for (const kw of keywords) {
    const cleanKw = normalizeText(kw);
    if (!cleanKw) continue;
    if (segmentTokens.has(cleanKw) || normalizedSegmentText.includes(cleanKw)) {
      matchedKeywords.push(cleanKw);
    }
  }

  if (matchedKeywords.length === 0) return { score: 0, matchedKeywords: [] };

  let score = matchedKeywords.length / Math.min(keywords.length, 6);
  if (score > 1) score = 1;

  // Format alignment boost
  if (
    segment.activityFormat &&
    rule.activityFormat &&
    segment.activityFormat.toLowerCase() === String(rule.activityFormat).toLowerCase()
  ) {
    score = Math.min(1, score + 0.12);
  }

  // Exact or high-overlap sample excerpt boost
  const excerpts = Array.isArray(rule.sampleExcerpts) ? rule.sampleExcerpts : [];
  for (const ex of excerpts) {
    const normEx = normalizeText(ex);
    if (normEx.length >= 16 && normalizedSegmentText.includes(normEx)) {
      score = Math.min(1, score + 0.28);
      break;
    }
  }

  // Author trust calibration
  const approvals = Number(rule.approvalCount || 1);
  const dismissals = Number(rule.dismissCount || 0);
  if (approvals >= 3 && dismissals === 0) {
    score = Math.min(1, score + 0.05);
  } else if (dismissals > 0) {
    score = Math.max(0, score - dismissals * 0.1);
  }

  return { score: Number(score.toFixed(3)), matchedKeywords };
}

/**
 * Match extracted activity segments against saved author Tag Memory rules and build
 * ready-to-review pre-tagged items for matching patterns.
 */
export function matchSegmentsWithTagMemory(segments, memoryRules, stage, subject) {
  const activeRules = (Array.isArray(memoryRules) ? memoryRules : []).filter(
    (rule) =>
      rule &&
      rule.autoApply !== false &&
      (!rule.stage || rule.stage === stage) &&
      (!rule.subject || rule.subject.toLowerCase() === String(subject || "").toLowerCase()) &&
      Boolean(findCompetencyInKnowledge(stage, subject, rule.competencyCode))
  );

  const preTaggedActivities = [];
  const matchedRuleIds = new Set();
  let midCount = 0;
  let endCount = 0;
  let fullSheetCount = 0;
  let topCount = 0;

  const extractedQueue = (Array.isArray(segments) ? segments : []).map((segment) => {
    const anchor = segment.positionAnchor || "top";
    if (anchor === "middle") midCount += 1;
    else if (anchor === "end") endCount += 1;
    else if (anchor === "full_sheet") fullSheetCount += 1;
    else topCount += 1;

    let bestRule = null;
    let bestResult = { score: 0, matchedKeywords: [] };

    for (const rule of activeRules) {
      const res = scoreMemoryRuleMatch(segment, rule);
      if (res.score > bestResult.score) {
        bestResult = res;
        bestRule = rule;
      }
    }

    const isStrongMatch =
      bestRule &&
      ((bestResult.score >= 0.58 && bestResult.matchedKeywords.length >= 2) ||
        bestResult.score >= 0.8);

    if (isStrongMatch && bestRule) {
      const ruleId = String(bestRule.id || bestRule._id || "");
      const competency = findCompetencyInKnowledge(stage, subject, bestRule.competencyCode);
      if (competency) {
        if (ruleId) matchedRuleIds.add(ruleId);
        const printedCgs = segment.printedTags?.curricularGoals || [];
        const printedComps = segment.printedTags?.competencies || [];
        const printedCg = printedCgs[0] || undefined;
        const printedComp = printedComps[0] || undefined;

        let auditStatus = "Missing";
        const warnings = [];
        if (printedComp || printedCg) {
          const compMatches =
            !printedComp || normalizeCodeKey(printedComp) === normalizeCodeKey(competency.competencyCode);
          const cgMatches =
            !printedCg || normalizeCodeKey(printedCg) === normalizeCodeKey(competency.curricularGoalCode);
          if (compMatches && cgMatches) {
            auditStatus = "Correct";
          } else {
            auditStatus = "Incorrect";
            warnings.push(
              `Printed tag (${[printedCg, printedComp].filter(Boolean).join(" | ")}) does not match learned rule ${competency.curricularGoalCode} | ${competency.competencyCode}.`
            );
          }
        }

        const confidence = Math.min(0.98, Math.max(0.82, bestResult.score));
        const rationale =
          bestRule.rationale ||
          `Auto-applied from Tag Memory rule "${bestRule.title}" (matched: ${bestResult.matchedKeywords.join(", ")}).`;

        preTaggedActivities.push({
          id: segment.id,
          activityName: segment.title || segment.text.slice(0, 90),
          pageNumber: `Page ${segment.pageNumber}`,
          pageNum: segment.pageNumber,
          competencyCode: competency.competencyCode,
          competencyText: competency.competencyText,
          curricularGoalCode: competency.curricularGoalCode,
          curricularGoalName: competency.curricularGoalName,
          whatStudentAchieved: rationale,
          whyNcfGuidelineFits: rationale,
          whyCurricularGoalFits: `Aligned with ${competency.curricularGoalCode} (${competency.curricularGoalName}).`,
          whyCompetencyFits: rationale,
          whySkillFits: `Exercises ${bestRule.skillName}.`,
          sdgGoals: Array.isArray(bestRule.sdgGoals) ? bestRule.sdgGoals.slice(0, 2) : [],
          whySdgGuidelineFits: "",
          skillName: bestRule.skillName,
          auditStatus,
          reviewDecision: "pending",
          printedCompetency: printedComp,
          printedCurricularGoal: printedCg,
          rawTaskText: segment.text,
          sourceExcerpt: segment.text.split(/\s+/).slice(0, 22).join(" "),
          confidence,
          validationWarnings: warnings,
          activityFormat: segment.activityFormat || bestRule.activityFormat || "Student Activity",
          tagSource: "memory",
          memoryRuleId: ruleId,
          positionAnchor: anchor,
          lineStart: segment.lineStart,
          lineEnd: segment.lineEnd,
          ...(segment.box ? { box: segment.box, boxSource: "ai" } : {}),
        });

        return {
          id: segment.id,
          pageNumber: segment.pageNumber,
          title: segment.title || segment.text.slice(0, 70),
          activityFormat: segment.activityFormat || "Student Activity",
          positionAnchor: anchor,
          lineStart: segment.lineStart || 1,
          lineEnd: segment.lineEnd || 1,
          excerpt: segment.text.slice(0, 175),
          rawText: segment.text,
          printedTags: segment.printedTags || { curricularGoals: [], competencies: [], sdgs: [] },
          ...(segment.box ? { box: segment.box } : {}),
          ...(segment.detectionSource ? { detectionSource: segment.detectionSource } : {}),
          ...(segment.matchedLabelTitle ? { matchedLabelTitle: segment.matchedLabelTitle } : {}),
          ...(segment.labelRuleId ? { labelRuleId: segment.labelRuleId } : {}),
          memoryMatch: {
            ruleId,
            ruleTitle: bestRule.title,
            curricularGoalCode: competency.curricularGoalCode,
            competencyCode: competency.competencyCode,
            competencyText: competency.competencyText,
            skillName: bestRule.skillName,
            sdgGoals: Array.isArray(bestRule.sdgGoals) ? bestRule.sdgGoals.slice(0, 2) : [],
            rationale,
            confidence,
          },
        };
      }
    }

    return {
      id: segment.id,
      pageNumber: segment.pageNumber,
      title: segment.title || segment.text.slice(0, 70),
      activityFormat: segment.activityFormat || "Student Activity",
      positionAnchor: anchor,
      lineStart: segment.lineStart || 1,
      lineEnd: segment.lineEnd || 1,
      excerpt: segment.text.slice(0, 175),
      rawText: segment.text,
      printedTags: segment.printedTags || { curricularGoals: [], competencies: [], sdgs: [] },
      ...(segment.box ? { box: segment.box } : {}),
      ...(segment.detectionSource ? { detectionSource: segment.detectionSource } : {}),
      ...(segment.matchedLabelTitle ? { matchedLabelTitle: segment.matchedLabelTitle } : {}),
      ...(segment.matchedByStrategy ? { matchedByStrategy: segment.matchedByStrategy } : {}),
      ...(segment.labelRuleId ? { labelRuleId: segment.labelRuleId } : {}),
      memoryMatch: null,
    };
  });

  return {
    extractedQueue,
    preTaggedActivities,
    matchedRuleIds: Array.from(matchedRuleIds),
    stats: {
      totalBlocks: extractedQueue.length,
      midCount,
      endCount,
      fullSheetCount,
      topCount,
      memoryMatchedCount: preTaggedActivities.length,
      pendingAiCount: Math.max(0, extractedQueue.length - preTaggedActivities.length),
    },
  };
}

/**
 * Format relevant author-verified Tag Memory rules as supervised few-shot instructions
 * for both Book Tagging Studio and Proofreading Gemini calls.
 */
export function buildSupervisedMemoryPromptContext(
  memoryRules,
  stage,
  subject,
  referenceText = "",
  maxRules = 6
) {
  const candidates = (Array.isArray(memoryRules) ? memoryRules : []).filter(
    (r) =>
      r &&
      r.autoApply !== false &&
      (!r.stage || r.stage === stage) &&
      (!r.subject || r.subject.toLowerCase() === String(subject || "").toLowerCase()) &&
      Boolean(findCompetencyInKnowledge(stage, subject, r.competencyCode))
  );

  if (candidates.length === 0) return "";

  const refNorm = normalizeText(referenceText);
  const ranked = candidates
    .map((rule) => {
      const kws = Array.isArray(rule.triggerKeywords) ? rule.triggerKeywords : [];
      const hits = refNorm
        ? kws.filter((kw) => refNorm.includes(normalizeText(kw))).length
        : 0;
      const correctionBoost = rule.source === "corrected" ? 3 : 0;
      const approvalBoost = Math.min(2, Number(rule.approvalCount || 1) * 0.5);
      return { rule, rank: hits * 2 + correctionBoost + approvalBoost };
    })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, maxRules);

  const lines = ranked.map(({ rule }) => {
    const sdgPart = Array.isArray(rule.sdgGoals) && rule.sdgGoals.length > 0
      ? ` + ${rule.sdgGoals.join(", ")}`
      : "";
    const kws = (rule.triggerKeywords || []).slice(0, 6).join(", ");
    const correctionNote = rule.correctedFromCode
      ? ` [Author correction: prefer ${rule.competencyCode} over ${rule.correctedFromCode}]`
      : "";
    return `- "${rule.title}" (${rule.activityFormat || "Activity"}; cues: ${kws}) => Prefer ${rule.curricularGoalCode} | ${rule.competencyCode} (${rule.skillName})${sdgPart}.${correctionNote}`;
  });

  return [
    `AUTHOR-SUPERVISED TAG MEMORY (LEARNED FROM PRIOR AUTHOR APPROVALS & CORRECTIONS FOR ${stage} · ${subject}):`,
    `Follow these validated editorial precedents whenever a page activity matches the cues (still confirm code presence in CANDIDATES):`,
    ...lines,
  ].join("\n");
}

export function serializeMemoryRule(doc) {
  const d = doc?.toObject ? doc.toObject() : doc;
  return {
    id: String(d._id || d.id),
    title: d.title || "",
    stage: d.stage || "Middle",
    subject: d.subject || "Science",
    activityFormat: d.activityFormat || "Student Activity",
    triggerKeywords: Array.isArray(d.triggerKeywords) ? d.triggerKeywords : [],
    sampleExcerpts: Array.isArray(d.sampleExcerpts) ? d.sampleExcerpts : [],
    curricularGoalCode: d.curricularGoalCode || "",
    competencyCode: d.competencyCode || "",
    competencyText: d.competencyText || "",
    skillName: d.skillName || "",
    sdgGoals: Array.isArray(d.sdgGoals) ? d.sdgGoals : [],
    rationale: d.rationale || "",
    autoApply: d.autoApply !== false,
    source: d.source || "approved",
    correctedFromCode: d.correctedFromCode || "",
    matchCount: Number(d.matchCount || 0),
    approvalCount: Number(d.approvalCount || 1),
    dismissCount: Number(d.dismissCount || 0),
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : new Date().toISOString(),
  };
}
