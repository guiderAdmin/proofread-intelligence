import crypto from "node:crypto";
import {
  findCompetencyInKnowledge,
  findGoalInKnowledge,
  getStageKnowledge,
  getValidSdgCodes,
  normalizeCodeKey,
} from "./ncfKnowledgeEngine.js";
import { retrieveCompetencyCandidates } from "./hybridAuditEngine.js";

function suggestBestCompetencyFromSnippet(text, offset, stage, subject) {
  const start = Math.max(0, offset - 160);
  const end = Math.min(text.length, offset + 160);
  const snippet = text.slice(start, end).trim();
  const candidates = retrieveCompetencyCandidates(snippet, stage, subject, 1);
  if (candidates.length > 0 && candidates[0].retrievalScore > 0) {
    const best = candidates[0];
    return {
      codePair: `${best.curricularGoalCode} | ${best.competencyCode}`,
      goalCode: best.curricularGoalCode,
      compCode: best.competencyCode,
      text: best.competencyText,
    };
  }
  const kb = getStageKnowledge(stage, subject);
  const firstGoal = (kb.goals || kb.curricular_goals || [])[0];
  const firstComp = firstGoal?.competencies?.[0];
  if (firstGoal && firstComp) {
    return {
      codePair: `${firstGoal.goal_id} | ${firstComp.code}`,
      goalCode: firstGoal.goal_id,
      compCode: firstComp.code,
      text: firstComp.text_en || firstComp.text || "",
    };
  }
  return null;
}

/**
 * Deterministic linter that validates any pre-printed NCF Curricular Goal (CG-x),
 * Competency (C-x.y), or SDG codes found on a textbook page against the official
 * NCF 2023 knowledge base, recommending the concrete best-fit official replacement
 * from local activity context. Runs with zero LLM calls and exact character offsets.
 */
export function lintPrintedTags({ text = "", stage = "", subject = "", pageNumber = 1 } = {}) {
  const issues = [];
  if (!text || typeof text !== "string" || !stage || !subject) return issues;

  const kb = getStageKnowledge(stage, subject);
  const goals = kb.goals || kb.curricular_goals || [];
  const validGoalCodes = goals.map((g) => g.goal_id);
  const validCompCodes = goals.flatMap((g) => (g.competencies || []).map((c) => c.code));
  const validSdgSet = getValidSdgCodes();

  const seenOffsets = new Set();
  const pushLinterIssue = ({ quote, suggestion, explanation, severity = "major", textStart, textEnd }) => {
    const key = `${textStart}:${textEnd}`;
    if (seenOffsets.has(key)) return;
    seenOffsets.add(key);
    issues.push({
      uid: crypto.randomUUID(),
      type: "ncf_tagging",
      severity,
      quote,
      suggestion,
      explanation,
      box: { ymin: 0, xmin: 0, ymax: 1000, xmax: 1000 },
      boxSource: "unverified",
      source: "linter",
      confidence: 0.96,
      status: "open",
      textStart,
      textEnd,
    });
  };

  // 1. Check paired CG + Competency on the same line (e.g., "CG-2 | C-1.3")
  const lineRegex = /[^\n]+/g;
  let lineMatch;
  while ((lineMatch = lineRegex.exec(text)) !== null) {
    const line = lineMatch[0];
    const lineStart = lineMatch.index;
    const cgMatches = [...line.matchAll(/\bCG\s*[-–]?\s*(\d+)\b/gi)];
    const compMatches = [...line.matchAll(/\bC\s*[-–]?\s*(\d+\.\d+)\b/gi)];

    if (cgMatches.length === 1 && compMatches.length === 1) {
      const cgCode = `CG-${cgMatches[0][1]}`;
      const compCode = `C-${compMatches[0][1]}`;
      const goalInfo = findGoalInKnowledge(stage, subject, cgCode);
      const compInfo = findCompetencyInKnowledge(stage, subject, compCode);

      if (goalInfo && compInfo && normalizeCodeKey(compInfo.curricularGoalCode) !== normalizeCodeKey(goalInfo.goal_id)) {
        const startOffset = lineStart + Math.min(cgMatches[0].index ?? 0, compMatches[0].index ?? 0);
        const endOffset =
          lineStart +
          Math.max(
            (cgMatches[0].index ?? 0) + cgMatches[0][0].length,
            (compMatches[0].index ?? 0) + compMatches[0][0].length
          );
        pushLinterIssue({
          quote: text.slice(startOffset, endOffset),
          suggestion: `${compInfo.curricularGoalCode} | ${compInfo.competencyCode}`,
          explanation: `Printed tag "${cgCode} | ${compCode}" on Page ${pageNumber} mismatches parent goal. Replace "${cgCode}" with "${compInfo.curricularGoalCode}" (${compInfo.curricularGoalName}) so it matches "${compCode}".`,
          severity: "critical",
          textStart: startOffset,
          textEnd: endOffset,
        });
      }
    }
  }

  // 2. Check standalone CG-x codes against official stage/subject goals
  const cgRegex = /\bCG\s*[-–]?\s*(\d+)\b/gi;
  let m;
  while ((m = cgRegex.exec(text)) !== null) {
    const code = `CG-${m[1]}`;
    if (!findGoalInKnowledge(stage, subject, code)) {
      const best = suggestBestCompetencyFromSnippet(text, m.index, stage, subject);
      pushLinterIssue({
        quote: m[0],
        suggestion: best ? best.codePair : validGoalCodes[0] || "CG-1",
        explanation: best
          ? `Printed Curricular Goal "${m[0]}" does not exist in NCF ${stage} (${subject}). Replace with recommended match ${best.codePair} ("${best.text.slice(0, 90)}"). Valid goals: ${validGoalCodes.join(", ")}.`
          : `Printed Curricular Goal "${m[0]}" does not exist in NCF 2023 ${stage} Stage (${subject}). Valid goals: ${validGoalCodes.join(", ")}.`,
        severity: "major",
        textStart: m.index,
        textEnd: m.index + m[0].length,
      });
    }
  }

  // 3. Check standalone C-x.y competency codes against official stage/subject competencies
  const compRegex = /\bC\s*[-–]?\s*(\d+\.\d+)\b/gi;
  while ((m = compRegex.exec(text)) !== null) {
    const code = `C-${m[1]}`;
    if (!findCompetencyInKnowledge(stage, subject, code)) {
      const best = suggestBestCompetencyFromSnippet(text, m.index, stage, subject);
      pushLinterIssue({
        quote: m[0],
        suggestion: best ? best.codePair : validCompCodes[0] || "C-1.1",
        explanation: best
          ? `Printed Competency "${m[0]}" is not valid in NCF ${stage} (${subject}). Recommended official replacement from surrounding activity: ${best.codePair} ("${best.text.slice(0, 95)}").`
          : `Printed Competency "${m[0]}" is not part of official NCF 2023 ${stage} Stage (${subject}).`,
        severity: "major",
        textStart: m.index,
        textEnd: m.index + m[0].length,
      });
    }
  }

  // 4. Check SDG numbers (only SDG 1 to SDG 17 are valid UN SDGs)
  const sdgRegex = /\bSDG\s*[-–]?\s*(\d+)\b/gi;
  while ((m = sdgRegex.exec(text)) !== null) {
    const normalizedSdg = `SDG ${Number(m[1])}`;
    if (!validSdgSet.has(normalizedSdg)) {
      pushLinterIssue({
        quote: m[0],
        suggestion: "SDG 4",
        explanation: `Printed "${m[0]}" is not a valid UN Sustainable Development Goal (valid range is SDG 1 to SDG 17; e.g. SDG 4 Quality Education).`,
        severity: "major",
        textStart: m.index,
        textEnd: m.index + m[0].length,
      });
    }
  }

  return issues;
}
