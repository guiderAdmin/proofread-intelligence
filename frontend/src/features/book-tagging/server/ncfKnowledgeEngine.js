import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const STAGE_OPTIONS = ["Foundational", "Preparatory", "Middle"];

export const STAGE_SUBJECT_MAP = {
  Foundational: ["All Subjects (Integrated)"],
  Preparatory: [
    "English",
    "Hindi",
    "Mathematics",
    "Environmental Studies (EVS)",
    "Social Studies (SST)",
    "Science",
    "Art Education",
    "CT and AI",
  ],
  Middle: [
    "Science",
    "Mathematics",
    "English",
    "Hindi",
    "Social Studies (SST)",
    "Sanskrit",
    "Art Education",
    "CT and AI",
  ],
};

const jsonCache = new Map();

function resolveKnowledgePath(relPath) {
  const candidates = [];
  try {
    candidates.push(fileURLToPath(new URL(`../knowledge/${relPath}`, import.meta.url)));
  } catch {
    // ignore URL resolution edge cases
  }
  candidates.push(
    path.join(process.cwd(), "src/features/book-tagging/knowledge", relPath),
    path.join(process.cwd(), "frontend/src/features/book-tagging/knowledge", relPath)
  );
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`NCF knowledge file not found: ${relPath}`);
}

function loadJson(relPath) {
  if (jsonCache.has(relPath)) return jsonCache.get(relPath);
  const fullPath = resolveKnowledgePath(relPath);
  const parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
  jsonCache.set(relPath, parsed);
  return parsed;
}

const PREPARATORY_FILES = {
  English: "Preparatory/english.json",
  Hindi: "Preparatory/hindi.json",
  Mathematics: "Preparatory/mathematics.json",
  "Environmental Studies (EVS)": "Preparatory/evs.json",
  "Social Studies (SST)": "Preparatory/sst.json",
  Science: "Preparatory/science.json",
  "Art Education": "Preparatory/art.json",
  "CT and AI": "Preparatory/ct_ai.json",
  "Computational Thinking and Artificial Intelligence": "Preparatory/ct_ai.json",
};

const MIDDLE_FILES = {
  Science: "Middle/science.json",
  Mathematics: "Middle/mathematics.json",
  English: "Middle/english.json",
  Hindi: "Middle/hindi.json",
  "Social Studies (SST)": "Middle/sst.json",
  Sanskrit: "Middle/sanskrit.json",
  "Art Education": "Middle/art.json",
  "CT and AI": "Middle/ct_ai.json",
  "Computational Thinking and Artificial Intelligence": "Middle/ct_ai.json",
};

export function getStageKnowledge(stage = "Middle", subject = "Science") {
  const stg = String(stage || "Middle");
  if (stg.includes("Foundational") || stg.includes("Foundation")) {
    return loadJson("Foundation/foundation.json");
  }
  if (stg.includes("Preparatory")) {
    const file = PREPARATORY_FILES[subject] || PREPARATORY_FILES.Science;
    return loadJson(file);
  }
  const file = MIDDLE_FILES[subject] || MIDDLE_FILES.Science;
  return loadJson(file);
}

export function getSdgKnowledge() {
  const data = loadJson("Core/sdg.json");
  return Array.isArray(data?.items) ? data.items : [];
}

export function getTwentyFirstCenturySkills() {
  const data = loadJson("Core/21_century_skills.json");
  return Array.isArray(data?.categories) ? data.categories : [];
}

export function getValidSkillNames() {
  return new Set(
    getTwentyFirstCenturySkills().flatMap((category) =>
      (category.items || []).map((item) => item.name).filter(Boolean)
    )
  );
}

export function getValidSdgCodes() {
  return new Set(getSdgKnowledge().map((item) => item.code).filter(Boolean));
}

export function getCompetencyPromptContext(stage, subject) {
  const kb = getStageKnowledge(stage, subject);
  const goalsList = kb.goals || kb.curricular_goals || [];
  const skillsList = getTwentyFirstCenturySkills();

  let context = `STAGE & SUBJECT: Stage: ${kb.stage}, Subject: ${subject}\n\nNCF Curricular Goals & Competencies:\n`;

  for (const cg of goalsList) {
    const goalName = cg.goal_name || cg.name || cg.goal_id;
    context += `- [${cg.goal_id}] ${goalName}\n`;
    for (const c of cg.competencies || []) {
      const compText = c.text_en || c.text || "";
      if (compText) context += `  * [${c.code}] ${compText}\n`;
    }
  }

  context += `\n21st Century Skills:\n`;
  for (const category of skillsList) {
    for (const item of category.items || []) {
      context += `- ${item.name}: ${item.description || ""}\n`;
    }
  }

  return context;
}

export function getCompressedCompetencyContext(stage, subject) {
  const kb = getStageKnowledge(stage, subject);
  const goalsList = kb.goals || kb.curricular_goals || [];

  let context = `Stage: ${kb.stage} | Subject: ${subject}\n\nNCF Curricular Goals & Competencies:\n`;
  for (const cg of goalsList) {
    const goalName = cg.goal_name || cg.name || cg.goal_id;
    context += `${cg.goal_id}: ${goalName}\n`;
    for (const c of cg.competencies || []) {
      const compText = c.text_en || c.text || "";
      if (compText) context += `  ${c.code}: ${compText}\n`;
    }
  }
  return context;
}

export function getCompressedSkillsContext() {
  const categories = getTwentyFirstCenturySkills();
  let context = `\n21st Century Skills:\n`;
  for (const category of categories) {
    for (const item of category.items || []) {
      context += `- ${item.name}: ${item.description || ""}\n`;
    }
  }
  return context;
}

export function getKnowledgeCatalog(stage = "Middle", subject = "Science") {
  const kb = getStageKnowledge(stage, subject);
  const goalsList = kb.goals || kb.curricular_goals || [];
  let standard = kb.standard || "";
  if (!standard && kb.subject && kb.subject.includes("Standard")) {
    standard = kb.subject.split("–")[1]?.trim() || "";
  }
  return {
    stage: kb.stage || stage,
    subject,
    standard: standard || undefined,
    goals: goalsList.map((g) => ({
      goal_id: g.goal_id,
      goal_name: g.goal_name || g.name || g.goal_id,
      description: g.description || "",
      competencies: (g.competencies || []).map((c) => ({
        code: c.code,
        text: c.text_en || c.text || "",
      })),
    })),
    skills: getTwentyFirstCenturySkills(),
    sdgs: getSdgKnowledge(),
    stageOptions: STAGE_OPTIONS,
    stageSubjectMap: STAGE_SUBJECT_MAP,
  };
}

export function normalizeCodeKey(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
}

export function findCompetencyInKnowledge(stage, subject, code) {
  const target = normalizeCodeKey(code);
  if (!target) return null;
  const kb = getStageKnowledge(stage, subject);
  const goalsList = kb.goals || kb.curricular_goals || [];
  for (const cg of goalsList) {
    const goalName = cg.goal_name || cg.name || cg.goal_id;
    for (const comp of cg.competencies || []) {
      if (normalizeCodeKey(comp.code) === target) {
        return {
          curricularGoalCode: cg.goal_id,
          curricularGoalName: goalName,
          competencyCode: comp.code,
          competencyText: comp.text_en || comp.text || "",
        };
      }
    }
  }
  return null;
}

export function findGoalInKnowledge(stage, subject, goalId) {
  const target = normalizeCodeKey(goalId);
  if (!target) return null;
  const kb = getStageKnowledge(stage, subject);
  const goalsList = kb.goals || kb.curricular_goals || [];
  for (const cg of goalsList) {
    if (normalizeCodeKey(cg.goal_id) === target) {
      return {
        goal_id: cg.goal_id,
        goal_name: cg.goal_name || cg.name || cg.goal_id,
        competencies: cg.competencies || [],
      };
    }
  }
  return null;
}
