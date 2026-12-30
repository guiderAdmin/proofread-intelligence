import { resolveNcfTarget } from "./stageSubjectMapper.js";
import { lintPrintedTags } from "./printedTagLinter.js";
import {
  buildAuditEvidenceContext,
  groundActivityBoxesFromLayout,
  prepareActivities,
  retrieveCompetencyCandidates,
  validateAuditActivities,
} from "./hybridAuditEngine.js";
import { applySupervisedActivityLabels } from "./activityLabelEngine.js";
import {
  findCompetencyInKnowledge,
  findGoalInKnowledge,
  getCompressedCompetencyContext,
  getCompressedSkillsContext,
} from "./ncfKnowledgeEngine.js";
import { buildSupervisedMemoryPromptContext } from "./tagMemoryEngine.js";

const MAX_TAGGING_CONTEXT_CHARS = 6000;

/**
 * Prepares zero-extra-call NCF / CG / SDG tagging context & deterministic findings
 * for a single page inside the Proofreader queue pipeline.
 */
export function prepareProofreaderPageTagging({
  book,
  pageNumber,
  text = "",
  memoryRules = [],
  activityLabelRules = [],
}) {
  if (!book || book?.taggingConfig?.enabled === false) {
    return {
      enabled: false,
      stage: null,
      subject: null,
      granularity: "block",
      targetSdgs: [],
      taggingContext: "",
      preparedActivities: [],
      deterministicIssues: [],
    };
  }

  const target = resolveNcfTarget({
    classLevel: book.classLevel || "",
    subject: book.subject || "",
    explicitStage: book.taggingConfig?.stage || "",
    explicitSubject: book.taggingConfig?.subject || "",
  });

  if (!target.applicable || !target.stage || !target.subject) {
    return {
      enabled: false,
      stage: null,
      subject: null,
      granularity: "block",
      targetSdgs: [],
      taggingContext: "",
      preparedActivities: [],
      deterministicIssues: [],
    };
  }

  const granularity = book.taggingConfig?.granularity === "whole_page" ? "whole_page" : "block";
  const targetSdgs = Array.isArray(book.taggingConfig?.targetSdgs) && book.taggingConfig.targetSdgs.length > 0
    ? book.taggingConfig.targetSdgs
    : ["SDG 4", "SDG 5", "SDG 12"];

  const cleanText = String(text || "");
  const deterministicIssues = lintPrintedTags({
    text: cleanText,
    stage: target.stage,
    subject: target.subject,
    pageNumber,
  });

  const markdown = `## Page ${pageNumber}\n${cleanText}`;
  let preparedActivities;
  if (Array.isArray(activityLabelRules) && activityLabelRules.length > 0) {
    const labeled = applySupervisedActivityLabels(markdown, activityLabelRules, { granularity });
    preparedActivities = labeled.segments.slice(0, 8).map((seg) => ({
      ...seg,
      candidates: retrieveCompetencyCandidates(seg.text, target.stage, target.subject),
    }));
  } else {
    preparedActivities = prepareActivities(markdown, target.stage, target.subject, {
      maxActivities: 8,
      granularity,
    });
  }

  const evidenceBlock = preparedActivities.length > 0
    ? buildAuditEvidenceContext(preparedActivities).slice(0, 3200)
    : `No explicit student-activity headers were pre-segmented in raw text. Inspect the page image visually for student activities/picture tasks and still verify any printed NCF/CG/Skill/SDG badges.\n${getCompressedCompetencyContext(target.stage, target.subject).slice(0, 2000)}`;

  const skillsBlock = getCompressedSkillsContext();
  const memoryBlock = buildSupervisedMemoryPromptContext(
    memoryRules,
    target.stage,
    target.subject,
    cleanText,
    4
  );

  const pageTagInstruction =
    granularity === "whole_page"
      ? `3. WHOLE-PAGE MODE ACTIVE: Treat this ENTIRE page as ONE single unit ("p${pageNumber}-page"). Return at most 1 entry in "pageTags" representing the overarching CG | C | Skill | SDG for the whole page with "box_2d" framing the page content (e.g., [45, 45, 955, 955]), shortlisted competencyCode, allowed skillName, verbatim sourceExcerpt, and confidence (0..1).`
      : `3. For every verified student activity in "pageTags", provide tight "box_2d": [ymin, xmin, ymax, xmax] (0-1000) framing ONLY that exact bounded activity block (heading + instructions + sub-questions + directly attached activity illustration/table — excluding unrelated theory prose or neighboring activities). Evaluate CG | C | Skill | SDG strictly for ONLY the bounded content inside box_2d.\n4. Use exact segmentId + shortlisted competencyCode + 4-25 word verbatim sourceExcerpt for pre-segmented SEGMENTS, or "p${pageNumber}-v1", "p${pageNumber}-v2" with tight box_2d + visible sourceExcerpt + official competencyCode for visually-spotted picture/scanned activities. Never invent codes.`;

  const rawPromptBlock = [
    `NCF Stage: ${target.stage} | Subject: ${target.subject} | Target SDGs: ${targetSdgs.join(", ")}`,
    evidenceBlock,
    skillsBlock,
    ...(memoryBlock ? [memoryBlock] : []),
    `INSTRUCTIONS FOR NCF / CG / SDG PROOFREADING (BOUNDED ACTIVITY BLOCK PROTOCOL):`,
    `1. Inspect any printed NCF / Curricular Goal (CG-x) / Competency (C-x.y) / 21st Century Skill / SDG tags visible on the page image.`,
    `2. If a printed tag contradicts the activity content, references a non-existent code, or mismatches the stage/subject, report an issue with type "ncf_tagging", exact printed quote, verified replacement suggestion from CANDIDATES ("CG-X | C-X.Y (Skill Name)"), brief explanation, and tight box_2d.`,
    pageTagInstruction,
  ].join("\n\n");

  return {
    enabled: true,
    stage: target.stage,
    subject: target.subject,
    granularity,
    targetSdgs,
    taggingContext: rawPromptBlock.slice(0, MAX_TAGGING_CONTEXT_CHARS),
    preparedActivities,
    deterministicIssues,
  };
}

function suggestionMentionsOnlyValidCodes(suggestion, stage, subject) {
  const raw = String(suggestion || "");
  const compMatches = [...raw.matchAll(/\bC\s*[-–]?\s*(\d+\.\d+)\b/gi)];
  const cgMatches = [...raw.matchAll(/\bCG\s*[-–]?\s*(\d+)\b/gi)];

  for (const m of compMatches) {
    if (!findCompetencyInKnowledge(stage, subject, `C-${m[1]}`)) {
      return false;
    }
  }
  for (const m of cgMatches) {
    if (!findGoalInKnowledge(stage, subject, `CG-${m[1]}`)) {
      return false;
    }
  }
  return true;
}

/**
 * Validates AI pageTags and filters any hallucinated ncf_tagging issue codes
 * before merging with deterministic printed-tag linter findings.
 */
export function reconcileProofreaderTaggingResult({
  rawPageTags = [],
  aiIssues = [],
  preparedActivities = [],
  stage,
  subject,
  deterministicIssues = [],
  pageNumber = null,
  layoutItems = [],
  granularity = "block",
}) {
  if (!stage || !subject) {
    return { verifiedIssues: aiIssues || [], pageTags: [] };
  }

  const normalizedPageNum = Number(pageNumber);
  const hasPageNum = Number.isInteger(normalizedPageNum) && normalizedPageNum >= 1;
  const validatedTags = validateAuditActivities(
    rawPageTags || [],
    preparedActivities || [],
    stage,
    subject,
    {
      allowVisualActivities: hasPageNum,
      allowedPages: hasPageNum ? [normalizedPageNum] : null,
      granularity,
    }
  );
  const pageTags =
    hasPageNum && Array.isArray(layoutItems) && layoutItems.length > 0
      ? groundActivityBoxesFromLayout(validatedTags, new Map([[normalizedPageNum, layoutItems]]), {
          granularity,
        })
      : validatedTags;

  const filteredAiIssues = (aiIssues || []).filter((issue) => {
    if (issue?.type !== "ncf_tagging") return true;
    return suggestionMentionsOnlyValidCodes(issue.suggestion, stage, subject);
  });

  return {
    verifiedIssues: [...(deterministicIssues || []), ...filteredAiIssues],
    pageTags,
  };
}
