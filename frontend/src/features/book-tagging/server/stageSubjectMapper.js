import { STAGE_OPTIONS, STAGE_SUBJECT_MAP } from "./ncfKnowledgeEngine.js";

function normalizeStageInput(rawStage) {
  const s = String(rawStage || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("found")) return "Foundational";
  if (s.includes("prep")) return "Preparatory";
  if (s.includes("mid")) return "Middle";
  return null;
}

export function inferStageFromClassLevel(classLevel) {
  const raw = String(classLevel || "").trim().toLowerCase();
  if (!raw) return null;
  if (/^(nursery|lkg|ukg|kg|balvatika|pre[- ]?primary|class\s*[12]\b|grade\s*[12]\b)/i.test(raw)) {
    return "Foundational";
  }
  if (/^(class\s*[345]\b|grade\s*[345]\b)/i.test(raw)) {
    return "Preparatory";
  }
  if (/^(class\s*[678]\b|grade\s*[678]\b)/i.test(raw)) {
    return "Middle";
  }
  // Class 9-12 or General Proofread are outside NCF Foundational/Preparatory/Middle stages
  return null;
}

export function normalizeSubjectForStage(stage, rawSubject) {
  const available = STAGE_SUBJECT_MAP[stage] || STAGE_SUBJECT_MAP.Middle;
  if (stage === "Foundational") {
    return { subject: available[0], confidence: "exact" };
  }

  const clean = String(rawSubject || "").trim();
  if (!clean) {
    return { subject: available[0], confidence: "default" };
  }

  const exact = available.find((item) => item.toLowerCase() === clean.toLowerCase());
  if (exact) return { subject: exact, confidence: "exact" };

  const lower = clean.toLowerCase();
  const rules = [
    { re: /\b(math|maths|mathematics)\b|गणित/i, target: "Mathematics" },
    { re: /\b(sci|science)\b|विज्ञान/i, target: "Science" },
    { re: /\b(eng|english)\b|अंग्रेजी/i, target: "English" },
    { re: /\b(hin|hindi)\b|हिंदी|हिन्दी/i, target: "Hindi" },
    { re: /\b(san|sanskrit)\b|संस्कृत/i, target: "Sanskrit" },
    { re: /\b(evs|environmental)\b|पर्यावरण/i, target: stage === "Preparatory" ? "Environmental Studies (EVS)" : "Science" },
    { re: /\b(sst|social\s*studies|social\s*science|history|geography|civics|polity)\b|सामाजिक/i, target: "Social Studies (SST)" },
    { re: /\b(art|arts|drawing|craft|painting|music)\b|कला/i, target: "Art Education" },
    { re: /\b(ct|ai|computer|coding|informatics|ict|computational|scratch)\b/i, target: "CT and AI" },
  ];

  for (const rule of rules) {
    if (rule.re.test(lower) && available.includes(rule.target)) {
      return { subject: rule.target, confidence: "inferred" };
    }
  }

  return { subject: available[0], confidence: "default" };
}

/**
 * Maps Proofreader classLevel + free-text subject (or explicit stage/subject overrides)
 * to an official NCF 2023 (stage, subject) pair.
 */
export function resolveNcfTarget({ classLevel = "", subject = "", explicitStage = "", explicitSubject = "" } = {}) {
  const forcedStage = normalizeStageInput(explicitStage);
  const inferredStage = inferStageFromClassLevel(classLevel);
  const stage = forcedStage || inferredStage;

  if (!stage || !STAGE_OPTIONS.includes(stage)) {
    return {
      applicable: false,
      stage: null,
      subject: null,
      confidence: "none",
    };
  }

  const subjectInput = String(explicitSubject || subject || "").trim();
  const mappedSubject = normalizeSubjectForStage(stage, subjectInput);

  return {
    applicable: true,
    stage,
    subject: mappedSubject.subject,
    confidence: forcedStage && explicitSubject ? "exact" : mappedSubject.confidence,
  };
}
