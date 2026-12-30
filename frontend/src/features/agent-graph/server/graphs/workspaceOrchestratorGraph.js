import { END, START, StateGraph, lastValue } from "../stateGraph.js";
import { createMongoCheckpointer } from "../models/AgentGraphRun.js";
import { getStageKnowledge } from "../../../book-tagging/server/ncfKnowledgeEngine.js";
import { shouldAutoDisableRule } from "../../../book-tagging/server/tagMemoryEngine.js";

/**
 * Multi-Agent Workspace Orchestrator Graph:
 * Autonomously routes workspace-level requests (coverage gap audit, supervised memory calibration,
 * proofread + NCF triage) to specialized agents and synthesizes actionable recommendations.
 */
export function buildWorkspaceOrchestratorGraph({ checkpointer = null } = {}) {
  const graph = new StateGraph({
    channels: {
      intent: lastValue(""),
      goal: lastValue("auto"),
      stage: lastValue("Middle"),
      subject: lastValue("Science"),
      session: lastValue(null),
      book: lastValue(null),
      pages: lastValue([]),
      memoryRules: lastValue([]),
      activityLabels: lastValue([]),
      analysisData: lastValue({}),
      summary: lastValue(""),
      recommendedActions: lastValue([]),
    },
  });

  graph.addNode("intent_supervisor_agent", async (state) => {
    const rawGoal = String(state.goal || "auto").toLowerCase();
    let intent = "coverage_gap_audit";
    if (
      rawGoal.includes("memory") ||
      rawGoal.includes("calibrat") ||
      rawGoal.includes("label") ||
      rawGoal.includes("learn")
    ) {
      intent = "memory_health_audit";
    } else if (
      rawGoal.includes("proofread") ||
      rawGoal.includes("issue") ||
      rawGoal.includes("triage") ||
      (state.book && (!state.session || (state.pages || []).length > 0))
    ) {
      intent = "page_quality_triage";
    } else {
      intent = "coverage_gap_audit";
    }

    return {
      intent,
      _traceDecision: `Routed goal "${state.goal}" -> ${intent}`,
      _traceReasoning: `Selected specialist agent based on active session (${state.session ? "loaded" : "none"}) and Proofreader book (${state.book ? "loaded" : "none"}).`,
    };
  });

  graph.addNode("coverage_advisor_agent", async (state) => {
    const stage = state.session?.stage || state.stage || "Middle";
    const subject = state.session?.subject || state.subject || "Science";
    const kb = getStageKnowledge(stage, subject);
    const goals = kb.goals || kb.curricular_goals || [];
    const activities = (state.session?.activities || []).filter(
      (a) => a.reviewDecision !== "dismissed"
    );

    const coveredCodes = new Set(activities.map((a) => a.competencyCode).filter(Boolean));
    const allComps = goals.flatMap((g) =>
      (g.competencies || []).map((c) => ({
        goalId: g.goal_id,
        goalName: g.goal_name || g.name || g.goal_id,
        code: c.code,
        text: c.text_en || c.text || "",
      }))
    );

    const gaps = allComps.filter((c) => !coveredCodes.has(c.code));
    const coveragePct =
      allComps.length > 0 ? Math.round(((allComps.length - gaps.length) / allComps.length) * 100) : 0;

    return {
      analysisData: {
        stage,
        subject,
        totalCompetencies: allComps.length,
        coveredCount: allComps.length - gaps.length,
        coveragePct,
        topGaps: gaps.slice(0, 6),
      },
      _traceDecision: `Assessed NCF coverage: ${coveragePct}% (${gaps.length} uncovered competencies)`,
      _traceReasoning: `Evaluated ${activities.length} active tags across ${allComps.length} official competencies for ${stage} · ${subject}.`,
    };
  });

  graph.addNode("memory_calibrator_agent", async (state) => {
    const memoryRules = Array.isArray(state.memoryRules) ? state.memoryRules : [];
    const labelRules = Array.isArray(state.activityLabels) ? state.activityLabels : [];

    const weakRules = memoryRules.filter((r) =>
      shouldAutoDisableRule(r.approvalCount, r.dismissCount)
    );
    const activeMemory = memoryRules.filter((r) => r.autoApply !== false).length;
    const totalMatches =
      memoryRules.reduce((s, r) => s + Number(r.matchCount || 0), 0) +
      labelRules.reduce((s, r) => s + Number(r.matchCount || 0), 0);

    return {
      analysisData: {
        memoryRulesTotal: memoryRules.length,
        activeMemoryRules: activeMemory,
        supervisedLabelsTotal: labelRules.length,
        totalAutoMatches: totalMatches,
        weakRulesToDisable: weakRules.map((r) => ({ id: r.id || String(r._id), title: r.title })),
      },
      _traceDecision: `Audited ${memoryRules.length} Tag Memory rules + ${labelRules.length} Activity Labels`,
      _traceReasoning: `Identified ${weakRules.length} underperforming rule(s) eligible for auto-disable and ${totalMatches} total auto-applications.`,
    };
  });

  graph.addNode("proofread_triage_agent", async (state) => {
    const pages = Array.isArray(state.pages) ? state.pages : [];
    const issues = pages.flatMap((p) =>
      (p.issues || [])
        .filter((i) => i.status !== "dismissed" && i.status !== "accepted")
        .map((i) => ({ ...i, pageNumber: p.pageNumber }))
    );
    const critical = issues.filter((i) => i.severity === "critical");
    const ncfIssues = issues.filter((i) => i.type === "ncf_tagging");
    const tagsCount = pages.reduce((sum, p) => sum + (Array.isArray(p.pageTags) ? p.pageTags.length : 0), 0);

    return {
      analysisData: {
        pagesCount: pages.length,
        openIssuesCount: issues.length,
        criticalCount: critical.length,
        ncfTaggingConflicts: ncfIssues.length,
        pageTagsCount: tagsCount,
        topCritical: critical.slice(0, 5).map((i) => ({
          pageNumber: i.pageNumber,
          type: i.type,
          quote: String(i.quote || "").slice(0, 80),
          suggestion: String(i.suggestion || "").slice(0, 80),
        })),
      },
      _traceDecision: `Triaged ${issues.length} open findings (${critical.length} critical, ${ncfIssues.length} NCF conflicts)`,
      _traceReasoning: `Scanned ${pages.length} book page(s) correlating editorial defects with ${tagsCount} NCF page tags.`,
    };
  });

  graph.addNode("response_synthesizer_agent", async (state) => {
    const d = state.analysisData || {};
    let summary = "";
    const actions = [];

    if (state.intent === "coverage_gap_audit") {
      summary = `NCF Coverage is **${d.coveragePct ?? 0}%** (${d.coveredCount ?? 0}/${d.totalCompetencies ?? 0} competencies) for **${d.stage} · ${d.subject}**.`;
      for (const gap of d.topGaps || []) {
        actions.push(`Add or verify an activity covering **${gap.code}**: ${gap.text.slice(0, 90)}`);
      }
    } else if (state.intent === "memory_health_audit") {
      summary = `Supervised System holds **${d.activeMemoryRules ?? 0}/${d.memoryRulesTotal ?? 0}** active Tag Memory rules and **${d.supervisedLabelsTotal ?? 0}** Activity Boundary labels (**${d.totalAutoMatches ?? 0}** total auto-matches).`;
      if ((d.weakRulesToDisable || []).length > 0) {
        actions.push(
          `Paused or flagged ${d.weakRulesToDisable.length} low-accuracy rule(s): ${d.weakRulesToDisable.map((r) => r.title).join(", ")}.`
        );
      } else {
        actions.push("All active supervised rules pass author precision thresholds.");
      }
    } else {
      summary = `Book triage found **${d.openIssuesCount ?? 0}** open issue(s) (**${d.criticalCount ?? 0}** critical, **${d.ncfTaggingConflicts ?? 0}** NCF tagging conflicts) and **${d.pageTagsCount ?? 0}** page tags.`;
      for (const item of d.topCritical || []) {
        actions.push(`Page ${item.pageNumber} [${item.type}]: "${item.quote}" -> "${item.suggestion}"`);
      }
    }

    return {
      summary,
      recommendedActions: actions,
      _traceDecision: `Synthesized ${actions.length} actionable recommendation(s)`,
      _traceReasoning: "Packaged verified multi-agent findings into structured workspace guidance.",
    };
  });

  graph.addEdge(START, "intent_supervisor_agent");
  graph.addConditionalEdges(
    "intent_supervisor_agent",
    (state) => state.intent || "coverage_gap_audit",
    {
      coverage_gap_audit: "coverage_advisor_agent",
      memory_health_audit: "memory_calibrator_agent",
      page_quality_triage: "proofread_triage_agent",
    }
  );
  graph.addEdge("coverage_advisor_agent", "response_synthesizer_agent");
  graph.addEdge("memory_calibrator_agent", "response_synthesizer_agent");
  graph.addEdge("proofread_triage_agent", "response_synthesizer_agent");
  graph.addEdge("response_synthesizer_agent", END);

  return graph.compile({
    checkpointer,
    maxSteps: 8,
    graphName: "workspace-orchestrator-graph",
  });
}

export async function runWorkspaceOrchestratorGraph(input = {}, options = {}) {
  const checkpointer =
    options.checkpointer !== undefined ? options.checkpointer : createMongoCheckpointer();
  const compiled = buildWorkspaceOrchestratorGraph({ checkpointer });
  return compiled.invoke(input, {
    sessionId: options.sessionId || null,
    bookId: options.bookId || null,
  });
}
