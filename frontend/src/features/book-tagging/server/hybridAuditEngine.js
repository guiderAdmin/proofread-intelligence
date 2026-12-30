import {
  findCompetencyInKnowledge,
  getSdgKnowledge,
  getStageKnowledge,
  getValidSdgCodes,
  getValidSkillNames,
  normalizeCodeKey,
} from "./ncfKnowledgeEngine.js";
import { findTextMatches, tokenizeForLocation } from "../../../shared/lib/text-geometry.js";

const ACTIVITY_START =
  /^(?:#{1,4}\s*)?(?:activity|exercise|task|experiment|project|investigate|explore|discuss|debate|reflect|try this|check your progress|practice time|do and learn|hands[- ]?on|group discussion|oral questions?|picture study|map work|life skills?|competency[- ]?based|assertion|complete the table|label the diagram|find out|look at the picture|give reasons?|differentiate|define|state true or false|answer in brief|(?:very\s+)?(?:short|long)\s+answer|let(?:'s| us)(?:\s+(?:do|try|recall|explore|learn|find out|practi[cs]e))?|think(?:\s*(?:&|and)\s*(?:answer|discuss))?|answer the following|hots|value[- ]based|case study|lab activity|fun time|brain teaser|worksheet|test yourself|true or false|mcq|multiple choice|fill in the blanks|match the following|write|observe|calculate|solve|compare|classify|match|fill in|choose|draw|make|create|conduct|work in (?:pairs|groups))\b/i;

const DEVANAGARI_ACTIVITY_START =
  /^(?:#{1,4}\s*)?(?:प्रश्न|प्रश्नाः|गतिविधि|क्रियाकलाप|अभ्यास|अभ्यासः|चर्चा|लिखिए|सोचिए|सोचो और बताओ|बताइए|करके देखो|आओ करें|परियोजना|बहुविकल्पीय|उत्तर दीजिए|मिलान कीजिए|रिक्त स्थान|सही उत्तर|सही या गलत|सत्य\s*\/?\s*असत्य|निम्नलिखित प्रश्नों|संक्षेप में उत्तर|विस्तार से उत्तर|चित्र देखकर|शब्दार्थ|व्याकरण अभ्यास)/i;

const QUESTION_START =
  /^(?:#{1,4}\s*)?(?:q(?:uestion)?\s*\d+[.):\s]|\d+[.)]\s+|[A-F][.)]\s+(?:tick|choose|fill|match|state|write|answer|short|long|true|name|define|give|find|solve|observe|identify|circle|underline)\b|[a-z][.)]\s+)/i;

const NON_ACTIVITY =
  /^(?:learning outcomes?|objectives?|introduction|summary|key words?|glossary|chapter\s+\d+|contents?|table of contents|omr\b|general instructions?|copyright|isbn\b|preface|acknowledgements?|foreword|answer key|printed at|published by)\b/i;

const STOP_WORDS = new Set([
  "about", "after", "again", "also", "among", "and", "are", "based", "been", "being", "can", "could",
  "does", "each", "from", "have", "into", "more", "other", "should", "such", "than", "that", "their",
  "them", "then", "these", "they", "this", "through", "using", "with", "would", "your", "will", "which",
]);

const BILINGUAL_KEYWORD_EXPANSIONS = [
  [/मापन|नाप|नापना|माप|तापमान|वजन|आयतन/i, "measure temperature volume weight unit instrument"],
  [/वर्गीक|छाँट|अलग|प्रकार|भेद/i, "classify compare sort physical property group"],
  [/प्रयोग|अवलोकन|निरीक्षण|जाँच|करके देखो/i, "experiment observe investigate evidence phenomenon"],
  [/पौध|जीव|जंतु|प्राणी|पेड़|वनस्पति/i, "living organism plant animal habitat environment"],
  [/जल|पानी|वायु|हवा|पर्यावरण|प्रदूषण|स्वच्छ/i, "water air environment pollution clean conservation"],
  [/कहानी|कविता|पाठ|गद्यांश|पढ़|सारांश/i, "story poem read comprehension summary main idea"],
  [/लिख|पत्र|अनुच्छेद|निबंध|संवाद/i, "write letter essay paragraph dialogue express"],
  [/जोड़|घटाव|गुणा|भाग|भिन्न|आकृति|रेखा|कोण|संख्या/i, "number fraction addition subtraction geometry shape measure"],
  [/कंप्यूटर|कोड|एआई|प्रोग्राम|चरण/i, "computer coding algorithm steps digital ai"],
];

export function normalizeText(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(value) {
  return new Set(
    normalizeText(value)
      .split(" ")
      .filter((token) => token.length > 2 && !STOP_WORDS.has(token))
  );
}

function expandBilingualTerms(text) {
  const extras = [];
  for (const [pattern, expansion] of BILINGUAL_KEYWORD_EXPANSIONS) {
    if (pattern.test(text)) extras.push(expansion);
  }
  return extras.length ? `${text} ${extras.join(" ")}` : text;
}

export function extractPrintedTags(text) {
  const raw = String(text || "");
  const curricularGoals = [];
  const competencies = [];
  const sdgs = [];

  for (const match of raw.matchAll(/\bCG\s*[-–]?\s*(\d+)\b/gi)) {
    const code = `CG-${match[1]}`;
    if (!curricularGoals.includes(code)) curricularGoals.push(code);
  }
  for (const match of raw.matchAll(/\bC\s*[-–]?\s*(\d+\.\d+)\b/gi)) {
    const code = `C-${match[1]}`;
    if (!competencies.includes(code)) competencies.push(code);
  }
  for (const match of raw.matchAll(/\bSDG\s*[-–]?\s*(\d+)\b/gi)) {
    const code = `SDG ${match[1]}`;
    if (!sdgs.includes(code)) sdgs.push(code);
  }

  return { curricularGoals, competencies, sdgs };
}

function pageSections(markdown) {
  const matches = Array.from(String(markdown || "").matchAll(/^##\s+Page\s+(\d+)\s*$/gim));
  if (matches.length === 0) return [{ pageNumber: 1, content: String(markdown || "") }];

  return matches.map((match, index) => ({
    pageNumber: Number(match[1]),
    content: markdown.slice(
      (match.index ?? 0) + match[0].length,
      matches[index + 1]?.index ?? markdown.length
    ),
  }));
}

function cleanLine(line) {
  return line.replace(/^#{1,4}\s*/, "").replace(/\s+/g, " ").trim();
}

export function classifyActivityFormat(text) {
  const raw = String(text || "");
  if (/_{2,}|fill in the blank|रिक्त स्थान/i.test(raw)) return "Fill-in-blanks";
  if (/\b(?:mcq|multiple choice|tick the correct)\b|\([a-d]\)|बहुविकल्पीय|सही उत्तर चुनिए/i.test(raw)) {
    return "Multiple Choice";
  }
  if (/\b(?:match the following|match column)\b|मिलान कीजिए/i.test(raw)) return "Match the Following";
  if (/\b(?:true or false|state true)\b|सत्य\s*\/?\s*असत्य|सही या गलत/i.test(raw)) return "True / False";
  if (/\b(?:partner|pair|friend|classmate)\b.*\b(?:share|talk|discuss|tell)\b|\bpartner\b/i.test(raw)) {
    return "Partner Sharing";
  }
  if (/\b(?:look at the picture|picture study|paste.*picture|draw.*picture)\b|चित्र देखकर/i.test(raw)) {
    return "Picture Study";
  }
  if (/\b(?:hands[- ]?on|experiment|paste|colour|color|arrange|make|create|roleplay|act out|craft|collect)\b|करके देखो|परियोजना|गतिविधि/i.test(raw)) {
    return "Hands-on Activity";
  }
  if (/\b(?:group discussion|debate|discuss)\b|चर्चा/i.test(raw)) return "Group Discussion";
  if (/\b(?:worksheet|test yourself|check your progress)\b/i.test(raw)) return "Worksheet";
  if (/\b(?:answer in brief|short answer|answer the following|question)\b|उत्तर दीजिए|प्रश्न/i.test(raw)) {
    return "Short Answer";
  }
  return "Student Activity";
}

export function extractBlockTitle(firstLine) {
  const cleaned = cleanLine(String(firstLine || ""))
    .replace(/^(?:activity|exercise|task|question|let's practise|check your progress|गतिविधि|अभ्यास)\s*\d*[:.\-–]?\s*/i, "")
    .trim();
  const base = cleaned || cleanLine(String(firstLine || ""));
  if (base.length <= 68) return base;
  return `${base.slice(0, 65).trimEnd()}…`;
}

function resolvePositionAnchor(lineStart, lineEnd, totalPageLines) {
  const total = Math.max(1, totalPageLines || 1);
  const span = Math.max(1, lineEnd - lineStart + 1);
  if (span / total >= 0.68 && span >= 4) return "full_sheet";
  const startRatio = (lineStart - 1) / total;
  if (startRatio >= 0.58) return "end";
  if (startRatio >= 0.18) return "middle";
  return "top";
}

export function segmentStudentActivitiesWithStats(markdown, { granularity = "block" } = {}) {
  const segments = [];
  let skippedNoiseCount = 0;

  if (granularity === "whole_page") {
    for (const page of pageSections(markdown)) {
      const lines = page.content.split(/\n+/).map(cleanLine).filter(Boolean);
      const usefulLines = lines.filter((line) => !NON_ACTIVITY.test(line));
      if (usefulLines.length === 0) {
        if (lines.length > 0) skippedNoiseCount += lines.length;
        continue;
      }
      const fullText = usefulLines.join(" ").trim().slice(0, 1800);
      if (fullText.length < 20) {
        skippedNoiseCount += 1;
        continue;
      }
      skippedNoiseCount += Math.max(0, lines.length - usefulLines.length);
      segments.push({
        id: `p${page.pageNumber}-page`,
        pageNumber: page.pageNumber,
        text: fullText,
        title: extractBlockTitle(usefulLines[0]) || `Page ${page.pageNumber} — Whole Page`,
        activityFormat: "Whole Page",
        lineStart: 1,
        lineEnd: Math.max(1, lines.length),
        totalPageLines: Math.max(1, lines.length),
        positionAnchor: "full_sheet",
        printedTags: extractPrintedTags(fullText),
      });
    }
    return {
      segments: segments.slice(0, 1000),
      skippedNoiseCount,
    };
  }

  for (const page of pageSections(markdown)) {
    const lines = page.content.split(/\n+/).map(cleanLine).filter(Boolean);
    const totalPageLines = Math.max(1, lines.length);
    let current = [];
    let currentLen = 0;
    let blockLineStart = 1;
    let blockLineEnd = 1;

    const flush = () => {
      const text = current.join(" ").trim();
      const firstLine = current[0] || text;
      const startLine = blockLineStart;
      const endLine = Math.max(startLine, blockLineEnd);
      current = [];
      currentLen = 0;
      if (!text) return;
      if (text.length < 20 || NON_ACTIVITY.test(text)) {
        skippedNoiseCount += 1;
        return;
      }
      segments.push({
        id: `p${page.pageNumber}-a${segments.length + 1}`,
        pageNumber: page.pageNumber,
        text,
        title: extractBlockTitle(firstLine),
        activityFormat: classifyActivityFormat(text),
        lineStart: startLine,
        lineEnd: endLine,
        totalPageLines,
        positionAnchor: resolvePositionAnchor(startLine, endLine, totalPageLines),
        printedTags: extractPrintedTags(text),
      });
    };

    lines.forEach((line, idx) => {
      const lineNum = idx + 1;
      const startsActivity =
        ACTIVITY_START.test(line) ||
        DEVANAGARI_ACTIVITY_START.test(line) ||
        QUESTION_START.test(line);
      if (startsActivity) {
        // Keep a short bare section heading (e.g. "Check Your Progress") attached to its first task
        const isShortBareHeader = current.length === 1 && currentLen < 28 && !/[.?!।]/.test(current[0]);
        if (isShortBareHeader) {
          current.push(line);
          currentLen += line.length;
          blockLineEnd = lineNum;
        } else {
          flush();
          current = [line];
          currentLen = line.length;
          blockLineStart = lineNum;
          blockLineEnd = lineNum;
        }
      } else if (current.length > 0 && currentLen < 900) {
        current.push(line);
        currentLen += line.length;
        blockLineEnd = lineNum;
      } else if (current.length > 0 && currentLen >= 900) {
        flush();
      } else if (NON_ACTIVITY.test(line)) {
        skippedNoiseCount += 1;
      }
    });
    flush();
  }

  return {
    segments: segments.slice(0, 1000),
    skippedNoiseCount,
  };
}

export function segmentStudentActivities(markdown, options = {}) {
  return segmentStudentActivitiesWithStats(markdown, options).segments;
}

export function flattenCompetencies(stage, subject) {
  const kb = getStageKnowledge(stage, subject);
  const goals = kb.goals || kb.curricular_goals || [];
  return goals.flatMap((goal) =>
    (goal.competencies || []).map((competency) => ({
      curricularGoalCode: goal.goal_id,
      curricularGoalName: goal.goal_name || goal.name || goal.goal_id,
      competencyCode: competency.code,
      competencyText: competency.text_en || competency.text || "",
      retrievalScore: 0,
    }))
  );
}

export function retrieveCompetencyCandidates(activityText, stage, subject, limit = 10) {
  const all = flattenCompetencies(stage, subject);
  // Preserve full candidate set when a stage/subject has a compact schema (<= 15 competencies)
  const effectiveLimit = all.length <= 15 ? all.length : limit;

  const expandedText = expandBilingualTerms(activityText);
  const queryTokens = tokens(expandedText);
  const queryText = normalizeText(expandedText);

  return all
    .map((candidate) => {
      const candidateTokens = tokens(`${candidate.curricularGoalName} ${candidate.competencyText}`);
      let overlap = 0;
      for (const token of queryTokens) {
        if (candidateTokens.has(token)) overlap += token.length >= 7 ? 2 : 1;
      }
      const normalizedComp = normalizeText(candidate.competencyText);
      const actionBonus = ["classif", "compar", "explain", "observ", "measur", "analys", "creat", "describ"]
        .reduce(
          (score, stem) => score + (queryText.includes(stem) && normalizedComp.includes(stem) ? 2 : 0),
          0
        );
      return { ...candidate, retrievalScore: overlap + actionBonus };
    })
    .sort((a, b) => b.retrievalScore - a.retrievalScore || a.competencyCode.localeCompare(b.competencyCode))
    .slice(0, effectiveLimit);
}

export function prepareActivities(markdown, stage, subject, { maxActivities = 100, excludedSegmentIds = null, granularity = "block" } = {}) {
  const excludedSet =
    excludedSegmentIds instanceof Set
      ? excludedSegmentIds
      : Array.isArray(excludedSegmentIds)
      ? new Set(excludedSegmentIds.map(String))
      : null;

  return segmentStudentActivities(markdown, { granularity })
    .filter((segment) => !excludedSet || !excludedSet.has(segment.id))
    .slice(0, maxActivities)
    .map((segment) => ({
      ...segment,
      candidates: retrieveCompetencyCandidates(segment.text, stage, subject),
    }));
}

export function buildAuditEvidenceContext(activities) {
  return activities
    .map((activity) => {
      const candidates = activity.candidates
        .map((candidate) => `${candidate.curricularGoalCode} | ${candidate.competencyCode}: ${candidate.competencyText}`)
        .join("\n");
      const printedSummary =
        activity.printedTags?.competencies?.length || activity.printedTags?.curricularGoals?.length
          ? `\nPRINTED_TAGS_FOUND: ${[...(activity.printedTags.curricularGoals || []), ...(activity.printedTags.competencies || []), ...(activity.printedTags.sdgs || [])].join(", ")}`
          : "";
      return `SEGMENT ${activity.id} | Page ${activity.pageNumber}\nSOURCE: ${activity.text}${printedSummary}\nCANDIDATES:\n${candidates}`;
    })
    .join("\n\n---\n\n");
}

export function excerptIsGrounded(excerpt, source) {
  const normalizedExcerpt = normalizeText(excerpt);
  const normalizedSource = normalizeText(source);
  if (!normalizedExcerpt || !normalizedSource) return false;
  const excerptWords = normalizedExcerpt.split(" ").filter(Boolean);
  if (excerptWords.length < 4 || excerptWords.length > 35) return false;
  if (normalizedSource.includes(normalizedExcerpt)) return true;

  // Allow minor OCR spacing/punctuation differences as long as >=80% of words appear in order
  const sourceWords = normalizedSource.split(" ").filter(Boolean);
  let searchFrom = 0;
  let matched = 0;
  for (const word of excerptWords) {
    const foundAt = sourceWords.indexOf(word, searchFrom);
    if (foundAt !== -1) {
      matched += 1;
      searchFrom = foundAt + 1;
    }
  }
  return matched / excerptWords.length >= 0.8;
}

export function normalizeActivityBox(rawBox, { allowFullPage = false } = {}) {
  if (!rawBox) return undefined;
  let ymin;
  let xmin;
  let ymax;
  let xmax;

  if (Array.isArray(rawBox)) {
    if (rawBox.length < 4) return undefined;
    ymin = Number(rawBox[0]);
    xmin = Number(rawBox[1]);
    ymax = Number(rawBox[2]);
    xmax = Number(rawBox[3]);
  } else if (typeof rawBox === "object") {
    ymin = Number(rawBox.ymin);
    xmin = Number(rawBox.xmin);
    ymax = Number(rawBox.ymax);
    xmax = Number(rawBox.xmax);
  } else {
    return undefined;
  }

  if (![ymin, xmin, ymax, xmax].every(Number.isFinite)) return undefined;

  ymin = Math.round(Math.max(0, Math.min(1000, ymin)));
  xmin = Math.round(Math.max(0, Math.min(1000, xmin)));
  ymax = Math.round(Math.max(0, Math.min(1000, ymax)));
  xmax = Math.round(Math.max(0, Math.min(1000, xmax)));

  if (ymax - ymin < 6 || xmax - xmin < 12) return undefined;
  // Reject lazy full-page boxes in per-block mode so only genuinely bounded activity blocks render
  if (!allowFullPage) {
    if (xmax - xmin >= 920 && ymax - ymin >= 920) return undefined;
    if (xmin <= 5 && ymin <= 5 && xmax >= 950 && ymax >= 950) return undefined;
  }

  return { ymin, xmin, ymax, xmax };
}

function boxIoU(a, b) {
  if (!a || !b) return 0;
  const xOverlap = Math.max(0, Math.min(a.xmax, b.xmax) - Math.max(a.xmin, b.xmin));
  const yOverlap = Math.max(0, Math.min(a.ymax, b.ymax) - Math.max(a.ymin, b.ymin));
  const inter = xOverlap * yOverlap;
  if (inter <= 0) return 0;
  const areaA = Math.max(1, (a.xmax - a.xmin) * (a.ymax - a.ymin));
  const areaB = Math.max(1, (b.xmax - b.xmin) * (b.ymax - b.ymin));
  return inter / (areaA + areaB - inter);
}

function buildValidatedActivity({
  id,
  pageNumber,
  raw,
  competency,
  skillName,
  printedComp,
  printedCg,
  rawTaskText,
  standard,
  sourceExcerpt,
  box,
  boxSource,
  validSdgs,
  segment = null,
}) {
  const rawConfidence = Number(raw.confidence);
  const confidence = Number.isFinite(rawConfidence) ? Math.max(0, Math.min(1, rawConfidence)) : 0;

  let auditStatus = "Missing";
  const warnings = [];
  if (confidence < 0.72) {
    auditStatus = "Needs Review";
    warnings.push("Low-confidence match: verify before applying.");
  } else if (printedComp || printedCg) {
    const compMatches =
      !printedComp || normalizeCodeKey(printedComp) === normalizeCodeKey(competency.competencyCode);
    const cgMatches =
      !printedCg || normalizeCodeKey(printedCg) === normalizeCodeKey(competency.curricularGoalCode);
    if (compMatches && cgMatches) {
      auditStatus = "Correct";
    } else {
      auditStatus = "Incorrect";
      warnings.push(
        `Printed tag (${[printedCg, printedComp].filter(Boolean).join(" | ")}) does not match verified ${competency.curricularGoalCode} | ${competency.competencyCode}.`
      );
    }
  }

  const sdgGoals = Array.isArray(raw.sdgGoals)
    ? raw.sdgGoals.map(String).filter((code) => validSdgs.has(code)).slice(0, 2)
    : [];

  return {
    id,
    activityName: String(raw.activityName || rawTaskText.slice(0, 90)),
    pageNumber: `Page ${pageNumber}`,
    pageNum: pageNumber,
    competencyCode: competency.competencyCode,
    competencyText: competency.competencyText,
    curricularGoalCode: competency.curricularGoalCode,
    curricularGoalName: competency.curricularGoalName,
    whatStudentAchieved: String(raw.whatStudentAchieved || raw.whyCompetencyFits || ""),
    whyNcfGuidelineFits: String(raw.whyCompetencyFits || ""),
    whyCurricularGoalFits: String(raw.whyCurricularGoalFits || ""),
    whyCompetencyFits: String(raw.whyCompetencyFits || ""),
    whySkillFits: String(raw.whySkillFits || ""),
    sdgGoals,
    whySdgGuidelineFits: sdgGoals.length > 0 ? String(raw.whySdgGuidelineFits || "") : "",
    skillName,
    auditStatus,
    reviewDecision: "pending",
    printedCompetency: printedComp,
    printedCurricularGoal: printedCg,
    printedSkill: raw.printedSkill ? String(raw.printedSkill) : undefined,
    rawTaskText,
    standard: standard || undefined,
    sourceExcerpt,
    confidence,
    validationWarnings: warnings,
    activityFormat: String(raw.activityFormat || segment?.activityFormat || classifyActivityFormat(rawTaskText)),
    tagSource: "ai",
    ...(segment?.positionAnchor ? { positionAnchor: segment.positionAnchor } : {}),
    ...(segment?.lineStart ? { lineStart: segment.lineStart, lineEnd: segment.lineEnd } : {}),
    ...(box ? { box, boxSource: boxSource || "ai" } : { boxSource: "unverified" }),
  };
}

export function validateAuditActivities(rawActivities, prepared, stage, subject, options = {}) {
  const kb = getStageKnowledge(stage, subject);
  let standard = kb.standard || "";
  if (!standard && kb.subject && kb.subject.includes("Standard")) {
    standard = kb.subject.split("–")[1]?.trim() || "";
  }

  const granularity = options?.granularity === "whole_page" ? "whole_page" : "block";
  const allowFullPage = granularity === "whole_page";
  const allowVisualActivities = Boolean(options?.allowVisualActivities);
  const allowedPagesSet = options?.allowedPages
    ? new Set(Array.from(options.allowedPages).map(Number).filter((n) => Number.isInteger(n) && n >= 1))
    : null;

  const segmentMap = new Map((prepared || []).map((item) => [item.id, item]));
  const validSkills = getValidSkillNames();
  const validSdgs = getValidSdgCodes();
  const usedSegments = new Set();
  const validated = [];
  let visualCounter = 0;

  for (const raw of rawActivities || []) {
    if (!raw || typeof raw !== "object") continue;
    const segmentId = String(raw.segmentId || raw.id || "").trim();
    const segment = segmentMap.get(segmentId);
    const competency = findCompetencyInKnowledge(stage, subject, raw.competencyCode);
    const sourceExcerpt = String(raw.sourceExcerpt || "").trim();
    const skillName = String(raw.skillName || "").trim();

    if (!competency || !validSkills.has(skillName)) continue;

    if (segment) {
      if (usedSegments.has(segmentId)) continue;
      if (!segment.candidates.some((c) => normalizeCodeKey(c.competencyCode) === normalizeCodeKey(competency.competencyCode))) {
        continue;
      }
      if (!excerptIsGrounded(sourceExcerpt, segment.text)) continue;

      const printedComps = segment.printedTags?.competencies || [];
      const printedCgs = segment.printedTags?.curricularGoals || [];
      const printedComp = String(raw.printedCompetency || printedComps[0] || "").trim() || undefined;
      const printedCg = String(raw.printedCurricularGoal || printedCgs[0] || "").trim() || undefined;
      const box = normalizeActivityBox(raw.box_2d ?? raw.box, { allowFullPage });

      usedSegments.add(segmentId);
      validated.push(
        buildValidatedActivity({
          id: segmentId,
          pageNumber: segment.pageNumber,
          raw,
          competency,
          skillName,
          printedComp,
          printedCg,
          rawTaskText: segment.text,
          standard,
          sourceExcerpt,
          box,
          boxSource: box ? raw.boxSource || "ai" : "unverified",
          validSdgs,
          segment,
        })
      );
      continue;
    }

    // Visually detected bounded activity (no pre-segmented text segment, e.g., picture-study/scanned page)
    if (!allowVisualActivities) continue;
    const pageNum = Number(raw.pageNum ?? String(raw.pageNumber || "").replace(/\D+/g, ""));
    if (!Number.isInteger(pageNum) || pageNum < 1) continue;
    if (allowedPagesSet && !allowedPagesSet.has(pageNum)) continue;

    const box = normalizeActivityBox(raw.box_2d ?? raw.box, { allowFullPage }) ||
      (allowFullPage ? { ymin: 45, xmin: 45, ymax: 955, xmax: 955 } : undefined);
    if (!box) continue;
    const activityName = String(raw.activityName || "").trim();
    if (!activityName || sourceExcerpt.length < 3) continue;

    const normExcerpt = normalizeText(sourceExcerpt);
    const isDuplicate = validated.some(
      (existing) =>
        existing.pageNum === pageNum &&
        ((existing.box && boxIoU(existing.box, box) > 0.6) ||
          (normExcerpt && normalizeText(existing.sourceExcerpt) === normExcerpt))
    );
    if (isDuplicate) continue;

    visualCounter += 1;
    const printedTags = extractPrintedTags(`${raw.printedCurricularGoal || ""} ${raw.printedCompetency || ""} ${sourceExcerpt}`);
    const printedComp = String(raw.printedCompetency || printedTags.competencies[0] || "").trim() || undefined;
    const printedCg = String(raw.printedCurricularGoal || printedTags.curricularGoals[0] || "").trim() || undefined;

    validated.push(
      buildValidatedActivity({
        id: allowFullPage ? `p${pageNum}-page` : segmentId || `p${pageNum}-v${visualCounter}`,
        pageNumber: pageNum,
        raw: allowFullPage ? { ...raw, activityFormat: "Whole Page" } : raw,
        competency,
        skillName,
        printedComp,
        printedCg,
        rawTaskText: sourceExcerpt,
        standard,
        sourceExcerpt,
        box,
        boxSource: "ai",
        validSdgs,
      })
    );
  }

  if (granularity === "whole_page") {
    // Enforce strictly at most 1 verified tag per page (highest confidence wins)
    const bestByPage = new Map();
    for (const item of validated) {
      const pNum = Number(item.pageNum || 1);
      const prev = bestByPage.get(pNum);
      if (!prev || Number(item.confidence || 0) > Number(prev.confidence || 0)) {
        bestByPage.set(pNum, {
          ...item,
          id: `p${pNum}-page`,
          activityFormat: "Whole Page",
          positionAnchor: "full_sheet",
        });
      }
    }
    return Array.from(bestByPage.values()).sort((a, b) => (a.pageNum || 0) - (b.pageNum || 0));
  }

  return validated;
}

export function groundActivityBoxesFromLayout(activities, layoutByPage, { granularity = "block" } = {}) {
  const allowFullPage = granularity === "whole_page";
  if (!Array.isArray(activities) || !layoutByPage || typeof layoutByPage.get !== "function") {
    if (allowFullPage && Array.isArray(activities)) {
      for (const act of activities) {
        if (act && !act.box) {
          act.box = { ymin: 45, xmin: 45, ymax: 955, xmax: 955 };
          act.boxSource = "ai";
        }
      }
    }
    return activities || [];
  }

  for (const activity of activities) {
    if (!activity || activity.box) continue;
    const pageNum = Number(activity.pageNum ?? String(activity.pageNumber || "").replace(/\D+/g, ""));
    const layoutItems = layoutByPage.get(pageNum);
    if (!Array.isArray(layoutItems) || layoutItems.length === 0) {
      if (allowFullPage) {
        activity.box = { ymin: 45, xmin: 45, ymax: 955, xmax: 955 };
        activity.boxSource = "ai";
      } else {
        activity.boxSource = "unverified";
      }
      continue;
    }

    if (allowFullPage) {
      const fullContentBox = normalizeActivityBox(
        {
          xmin: Math.min(...layoutItems.map((i) => i.xmin ?? i.x ?? 50)) - 15,
          ymin: Math.min(...layoutItems.map((i) => i.ymin ?? i.y ?? 50)) - 12,
          xmax: Math.max(...layoutItems.map((i) => i.xmax ?? (i.x ?? 50) + (i.width ?? 10))) + 15,
          ymax: Math.max(...layoutItems.map((i) => i.ymax ?? (i.y ?? 50) + (i.height ?? 10))) + 15,
        },
        { allowFullPage: true }
      );
      if (fullContentBox) {
        activity.box = fullContentBox;
        activity.boxSource = layoutItems.some((i) => i.source === "ocr_text") ? "ocr_text" : "pdf_text";
      } else {
        activity.box = { ymin: 45, xmin: 45, ymax: 955, xmax: 955 };
        activity.boxSource = "ai";
      }
      continue;
    }

    const words = layoutItems.map((item) => ({
      text: item.str ?? item.text ?? "",
      x: item.xmin ?? item.x ?? 0,
      y: item.ymin ?? item.y ?? 0,
      width: item.xmax !== undefined ? item.xmax - item.xmin : item.width ?? 0,
      height: item.ymax !== undefined ? item.ymax - item.ymin : item.height ?? 0,
      textStart: item.textStart,
      textEnd: item.textEnd,
      source: item.source || "pdf_text",
    }));

    const collectedBoxes = [];
    const sources = new Set();

    const fullText = String(activity.rawTaskText || activity.sourceExcerpt || "").trim();
    const rawTokens = tokenizeForLocation(fullText);

    if (activity.sourceExcerpt) {
      const excerptMatches = findTextMatches(words, activity.sourceExcerpt, { allowFuzzy: true });
      if (excerptMatches.length > 0) {
        collectedBoxes.push(excerptMatches[0].box);
        if (excerptMatches[0].source) sources.add(excerptMatches[0].source);
      }
    }

    let anchorY = collectedBoxes[0]?.ymin ?? null;
    if (rawTokens.length >= 4) {
      const headPhrase = rawTokens.slice(0, Math.min(5, rawTokens.length)).join(" ");
      const headMatches = findTextMatches(words, headPhrase, { allowFuzzy: true });
      if (headMatches.length > 0) {
        collectedBoxes.push(headMatches[0].box);
        anchorY = headMatches[0].box.ymin;
        if (headMatches[0].source) sources.add(headMatches[0].source);
      }

      if (rawTokens.length >= 9) {
        const tailPhrase = rawTokens.slice(-5).join(" ");
        const tailMatches = findTextMatches(words, tailPhrase, { allowFuzzy: true });
        const bestTail = anchorY !== null
          ? tailMatches.find((m) => Math.abs(m.box.ymin - anchorY) <= 600)
          : tailMatches[0];
        if (bestTail) {
          collectedBoxes.push(bestTail.box);
          if (bestTail.source) sources.add(bestTail.source);
        }
      }
    }

    const filtered = anchorY !== null
      ? collectedBoxes.filter((b) => Math.abs(b.ymin - anchorY) <= 600)
      : collectedBoxes;

    if (filtered.length === 0) {
      activity.boxSource = "unverified";
      continue;
    }

    const padded = normalizeActivityBox(
      {
        xmin: Math.min(...filtered.map((b) => b.xmin)) - 12,
        ymin: Math.min(...filtered.map((b) => b.ymin)) - 8,
        xmax: Math.max(...filtered.map((b) => b.xmax)) + 12,
        ymax: Math.max(...filtered.map((b) => b.ymax)) + 10,
      },
      { allowFullPage }
    );

    if (padded) {
      activity.box = padded;
      activity.boxSource = sources.has("ocr_text") && !sources.has("pdf_text") ? "ocr_text" : "pdf_text";
    } else {
      activity.boxSource = "unverified";
    }
  }

  return activities;
}

export function attachSdgFallbackNotice(sdgCodes) {
  const valid = getValidSdgCodes();
  return (sdgCodes || []).filter((c) => valid.has(c));
}

export { getSdgKnowledge };
