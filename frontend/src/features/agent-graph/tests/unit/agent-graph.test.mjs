import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  START,
  END,
  StateGraph,
  lastValue,
  appendList,
  mergeObject,
} from "../../server/stateGraph.js";
import { runTaggingAgentGraph } from "../../server/graphs/taggingGraph.js";
import { runWorkspaceOrchestratorGraph } from "../../server/graphs/workspaceOrchestratorGraph.js";
import {
  applySupervisedActivityLabels,
  buildActivityLabelPayload,
  extractFormatSignature,
} from "../../../book-tagging/server/activityLabelEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "../../../..");

test("StateGraph executes channel reducers, conditional routing, checkpointer, and maxSteps guard", async () => {
  const checkpoints = [];
  const mockCheckpointer = {
    async saveCheckpoint(cp) {
      checkpoints.push(cp);
    },
  };

  const graph = new StateGraph({
    channels: {
      count: lastValue(0),
      log: appendList([]),
      meta: mergeObject({ init: true }),
    },
  });

  graph.addNode("step_a", async (state) => ({
    count: state.count + 1,
    log: ["a"],
    meta: { visitedA: true },
    _traceDecision: "Incremented in A",
    _traceReasoning: "First node run",
  }));

  graph.addNode("step_b", async () => ({
    log: { __replace: ["replaced"] },
    meta: { visitedB: true },
    _traceDecision: "Replaced log in B",
  }));

  graph.addEdge(START, "step_a");
  graph.addConditionalEdges(
    "step_a",
    (state) => (state.count < 2 ? "again" : "finish"),
    { again: "step_a", finish: "step_b" }
  );
  graph.addEdge("step_b", END);

  const compiled = graph.compile({
    checkpointer: mockCheckpointer,
    maxSteps: 10,
    graphName: "reducer-test",
  });
  const result = await compiled.invoke({}, { sessionId: "sess_1" });

  assert.equal(result.count, 2);
  assert.deepEqual(result.log, ["replaced"]);
  assert.deepEqual(result.meta, { init: true, visitedA: true, visitedB: true });
  assert.equal(result.finalRoute, "completed");
  assert.equal(result.agentTrace.length, 3);
  assert.equal(checkpoints.at(-1)?.status, "completed");
  assert.equal(checkpoints.at(-1)?.sessionId, "sess_1");

  // Loop guard test
  const loopGraph = new StateGraph({ channels: { n: lastValue(0) } });
  loopGraph.addNode("looper", async (s) => ({ n: s.n + 1 }));
  loopGraph.addEdge(START, "looper");
  loopGraph.addEdge("looper", "looper");
  const guarded = loopGraph.compile({ maxSteps: 3, graphName: "loop-guard-test" });
  const loopRes = await guarded.invoke();
  assert.equal(loopRes.finalRoute, "max_steps_reached");
  assert.equal(loopRes.n, 3);
  assert.ok(loopRes.agentTrace.some((t) => t.agent === "graph_guard"));
});

test("Supervised Activity Boundary Labels build patterns and persist across future PDFs", () => {
  const builtInclude = buildActivityLabelPayload({
    title: "Brain Booster Corner",
    excerpt: "Brain Booster Corner: Sort five magnetic and non-magnetic household objects in pairs.",
    box: { ymin: 320, xmin: 80, ymax: 540, xmax: 920 },
    activityFormat: "Hands-on Activity",
    labelKind: "include_activity",
    stage: "Middle",
    subject: "Science",
  });

  assert.ok(builtInclude);
  assert.equal(builtInclude.labelKind, "include_activity");
  assert.equal(builtInclude.typicalZone, "middle");
  assert.ok(builtInclude.headingPattern.includes("brain booster corner"));
  assert.ok(builtInclude.sampleBox);

  const builtNoise = buildActivityLabelPayload({
    title: "Teacher Assessment Rubric Notice",
    excerpt: "Assessment Rubric Notice: Do not grade this administrative footer block.",
    labelKind: "exclude_noise",
    stage: "Middle",
    subject: "Science",
  });
  assert.ok(builtNoise);
  assert.equal(builtNoise.labelKind, "exclude_noise");

  // Simulate uploading a SECOND book containing both a Brain Booster Corner & noise block
  const nextBookMarkdown = `## Page 2
Brain Booster Corner: Observe leaves from three garden plants and record venation patterns in your science journal.

Activity 2.1: Compare rainwater harvesting models with your classmates.

## Page 3
Activity 3.0 Assessment Rubric Notice: Do not grade this administrative footer block. Count only printed attendance checkboxes.`;

  const res = applySupervisedActivityLabels(
    nextBookMarkdown,
    [
      { id: "lbl_inc_1", ...builtInclude },
      { id: "lbl_exc_1", ...builtNoise },
    ],
    {
      granularity: "block",
      reviewerMappedBlocks: [
        {
          id: "rev_box_p2",
          pageNumber: 2,
          title: "Custom Mapped Diagram Task",
          rawText: "Label the parts of a leaf stomatal pore observed under the microscope.",
          box: { ymin: 600, xmin: 120, ymax: 780, xmax: 880 },
        },
      ],
    }
  );

  assert.ok(res.matchedIncludeLabelIds.includes("lbl_inc_1"));
  assert.ok(res.matchedExcludeLabelIds.includes("lbl_exc_1"));
  assert.ok(res.skippedNoiseCount >= 1);

  const combinedLabels = res.segments.map((s) => `${s.title} ${s.matchedLabelTitle || ""} ${s.text}`).join(" ").toLowerCase();
  const titles = res.segments.map((s) => s.title.toLowerCase());
  assert.ok(combinedLabels.includes("brain booster corner"));
  assert.ok(!titles.some((t) => t.includes("assessment rubric notice")));
  assert.ok(res.segments.some((s) => s.detectionSource === "reviewer_mapped"));
  assert.ok(res.segments.some((s) => s.detectionSource === "supervised_label"));
});

test("runTaggingAgentGraph handles Step-1 extraction and memory-first short-circuit with 0 LLM calls", async () => {
  const markdown = `## Page 4
Activity 4.1: Observe bean seeds sprouting over five days and record root length changes in a data table.`;

  // 1) Extract mode never invokes LLM
  let modelCalls = 0;
  const extractResult = await runTaggingAgentGraph(
    {
      mode: "extract",
      structuredMarkdown: markdown,
      stage: "Middle",
      subject: "Science",
      targetSdgs: ["SDG 4"],
      taggingGranularity: "block",
    },
    {
      checkpointer: null,
      modelCaller: async () => {
        modelCalls += 1;
        return { rawActivities: [], modelUsed: "mock" };
      },
    }
  );

  assert.equal(modelCalls, 0);
  assert.ok(extractResult.extractedQueue.length >= 1);
  assert.deepEqual(
    extractResult.agentTrace.map((s) => s.agent),
    ["supervisor_planner", "activity_detector_agent", "tag_memory_agent"]
  );

  // 2) Audit mode short-circuits LLM when Tag Memory resolves all blocks
  const memoryRule = {
    id: "mem_seeds_1",
    title: "Seed Observation Rule",
    stage: "Middle",
    subject: "Science",
    activityFormat: "Observation",
    curricularGoalCode: "CG-1",
    competencyCode: "C-1.1",
    competencyText: "Classifies living organisms based on observable characteristics",
    skillName: "Critical Thinking",
    sdgGoals: ["SDG 4"],
    triggerKeywords: ["observe", "seeds", "sprouting", "record", "table"],
    autoApply: true,
    matchCount: 2,
    approvalCount: 2,
    dismissCount: 0,
  };

  const memoryAuditResult = await runTaggingAgentGraph(
    {
      mode: "audit",
      structuredMarkdown: markdown,
      stage: "Middle",
      subject: "Science",
      targetSdgs: ["SDG 4"],
      taggingGranularity: "block",
      memoryRules: [memoryRule],
    },
    {
      checkpointer: null,
      modelCaller: async () => {
        modelCalls += 1;
        return { rawActivities: [], modelUsed: "mock" };
      },
    }
  );

  assert.equal(modelCalls, 0);
  assert.equal(memoryAuditResult.modelCalls, 0);
  assert.ok(memoryAuditResult.activities.length >= 1);
  assert.ok(memoryAuditResult.matchedRuleIds.includes("mem_seeds_1"));
  assert.ok(memoryAuditResult.agentTrace.some((s) => s.agent === "finalizer_agent"));
  assert.ok(!memoryAuditResult.agentTrace.some((s) => s.agent === "curriculum_tagger_agent"));
});

test("runTaggingAgentGraph triggers autonomous Critic self-correction retry when first proposal fails grounding", async () => {
  const markdown = `## Page 6
Activity 6.2: Design a simple water filtration column using sand, gravel, and charcoal, then test water clarity.`;

  let invocations = 0;
  let receivedFeedbackOnRetry = "";

  const retryResult = await runTaggingAgentGraph(
    {
      mode: "audit",
      structuredMarkdown: markdown,
      stage: "Middle",
      subject: "Science",
      targetSdgs: ["SDG 6", "SDG 4"],
      taggingGranularity: "block",
    },
    {
      checkpointer: null,
      modelCaller: async ({ preparedActivities, criticFeedback }) => {
        invocations += 1;
        if (invocations === 1) {
          // Deliberately emit hallucinated code & non-verbatim quote so Critic rejects
          return {
            modelUsed: "mock-gemini",
            rawActivities: [
              {
                segmentId: preparedActivities[0].id,
                pageNum: 6,
                activityName: "Hallucinated Tag",
                curricularGoalCode: "CG-99",
                competencyCode: "C-99.9",
                skillName: "NotARealSkill",
                sdgGoals: ["SDG 6"],
                sourceExcerpt: "completely fabricated text not on page",
              },
            ],
          };
        }

        receivedFeedbackOnRetry = criticFeedback;
        const target = preparedActivities[0];
        const validCandidate = target.candidates[0];
        return {
          modelUsed: "mock-gemini",
          rawActivities: [
            {
              segmentId: target.id,
              pageNum: 6,
              activityName: "Water Filtration Column",
              curricularGoalCode: validCandidate.curricularGoalCode || "CG-6",
              competencyCode: validCandidate.competencyCode,
              skillName: "Critical Thinking and Problem Solving",
              sdgGoals: ["SDG 6"],
              sourceExcerpt: "Design a simple water filtration column using sand, gravel, and charcoal",
              whyCurricularGoalFits: "Develops scientific inquiry through model building.",
              whyCompetencyFits: "Applies properties of mixtures and separation in real life.",
              whySkillFits: "Students test, observe clarity, and refine materials.",
              whySdgGuidelineFits: "Connects filtration to clean water access (SDG 6).",
              box_2d: { ymin: 210, xmin: 80, ymax: 480, xmax: 910 },
            },
          ],
        };
      },
    }
  );

  assert.equal(invocations, 2);
  assert.equal(retryResult.modelCalls, 2);
  assert.equal(retryResult.retryCount, 1);
  assert.ok(receivedFeedbackOnRetry.includes("failed strict grounding"));
  assert.equal(retryResult.activities.length, 1);
  assert.ok(
    retryResult.agentTrace.some(
      (s) => s.agent === "critic_verifier_agent" && s.decision.includes("self-correction")
    )
  );
});

test("runWorkspaceOrchestratorGraph routes coverage_gap_audit, memory_health_audit, and page_quality_triage", async () => {
  const covRes = await runWorkspaceOrchestratorGraph(
    {
      goal: "coverage_gap_audit",
      stage: "Middle",
      subject: "Science",
      session: {
        stage: "Middle",
        subject: "Science",
        activities: [{ competencyCode: "C-1.1", reviewDecision: "approved" }],
      },
    },
    { checkpointer: null }
  );
  assert.equal(covRes.intent, "coverage_gap_audit");
  assert.ok(covRes.summary.includes("NCF Coverage"));
  assert.ok(covRes.recommendedActions.length >= 1);

  const memRes = await runWorkspaceOrchestratorGraph(
    {
      goal: "memory_health_audit",
      stage: "Middle",
      subject: "Science",
      memoryRules: [
        { id: "r1", title: "Weak Rule", approvalCount: 1, dismissCount: 5, matchCount: 4, autoApply: true },
      ],
      activityLabels: [{ id: "l1", enabled: true }],
    },
    { checkpointer: null }
  );
  assert.equal(memRes.intent, "memory_health_audit");
  assert.ok(memRes.summary.includes("Supervised System"));
  assert.ok(memRes.recommendedActions.some((a) => a.includes("Weak Rule")));

  const triageRes = await runWorkspaceOrchestratorGraph(
    {
      goal: "page_quality_triage",
      book: { id: "b1", title: "Science 6" },
      pages: [
        {
          pageNumber: 3,
          issues: [
            {
              type: "spelling",
              severity: "critical",
              quote: "experment",
              suggestion: "experiment",
              decision: "pending",
            },
          ],
          ncfTags: [{ code: "C-1.1" }],
        },
      ],
    },
    { checkpointer: null }
  );
  assert.equal(triageRes.intent, "page_quality_triage");
  assert.ok(triageRes.summary.includes("1"));
  assert.ok(triageRes.agentTrace.some((s) => s.agent === "proofread_triage_agent"));
});

test("Next.js API route handlers export required HTTP methods for activity-labels and agent-graph", () => {
  const labelsRoute = fs.readFileSync(
    path.join(APP_ROOT, "app/api/tagging/activity-labels/route.ts"),
    "utf8"
  );
  assert.match(labelsRoute, /export async function GET\b/);
  assert.match(labelsRoute, /export async function POST\b/);

  const labelByIdRoute = fs.readFileSync(
    path.join(APP_ROOT, "app/api/tagging/activity-labels/[id]/route.ts"),
    "utf8"
  );
  assert.match(labelByIdRoute, /export async function PATCH\b/);
  assert.match(labelByIdRoute, /export async function DELETE\b/);

  const agentGraphRoute = fs.readFileSync(
    path.join(APP_ROOT, "app/api/agent-graph/route.ts"),
    "utf8"
  );
  assert.match(agentGraphRoute, /export async function GET\b/);
  assert.match(agentGraphRoute, /export async function POST\b/);
});

test("Format-based labels match structure across zero shared words while Theme labels match by content", () => {
  // 1) Train a Format-based Fill-in-the-blanks label from Chapter 1 ("My name is ___")
  const formatRule = buildActivityLabelPayload({
    title: "Fill-in-the-blanks Format",
    excerpt: "1. My name is _____. 2. I live in _____.",
    box: { ymin: 200, xmin: 70, ymax: 420, xmax: 930 },
    activityFormat: "Fill-in-the-blanks",
    labelKind: "include_activity",
    matchStrategy: "format",
  });
  assert.ok(formatRule);
  assert.equal(formatRule.matchStrategy, "format");
  assert.equal(formatRule.formatSignature.formatType, "fill_in_blanks");
  assert.equal(formatRule.formatSignature.hasBlanks, true);

  // 2) Train a Theme-based label for Water Conservation (regardless of layout format)
  const themeRule = buildActivityLabelPayload({
    title: "Water Conservation Theme",
    excerpt: "Talk with elders about saving rainwater during summer.",
    labelKind: "include_activity",
    matchStrategy: "theme",
    themeKeywords: ["rainwater", "conservation", "water"],
  });
  assert.ok(themeRule);
  assert.equal(themeRule.matchStrategy, "theme");

  // 3) Upload a brand-new book with ZERO overlapping words for the fill-in-the-blank + a rainwater theme block
  const newBookMarkdown = `## Page 5
1. Plants absorb _____ through roots. 2. Sunlight helps leaves prepare _____.

Ordinary chapter explanation paragraph with no blanks and no activity prompt at all.

## Page 6
Share a short story with your partner about rainwater conservation in villages.`;

  const result = applySupervisedActivityLabels(
    newBookMarkdown,
    [
      { id: "rule_fmt_1", ...formatRule },
      { id: "rule_thm_1", ...themeRule },
    ],
    { granularity: "block", supervisedOnly: true }
  );

  assert.ok(result.matchedIncludeLabelIds.includes("rule_fmt_1"));
  assert.ok(result.matchedIncludeLabelIds.includes("rule_thm_1"));

  const fmtSeg = result.segments.find((s) => s.labelRuleId === "rule_fmt_1");
  const thmSeg = result.segments.find((s) => s.labelRuleId === "rule_thm_1");
  assert.ok(fmtSeg, "Expected format-based label to match new book despite 0 shared words");
  assert.equal(fmtSeg.matchedByStrategy, "format");
  assert.ok(fmtSeg.box && fmtSeg.box.ymax > fmtSeg.box.ymin);

  assert.ok(thmSeg, "Expected theme-based label to match by content meaning");
  assert.equal(thmSeg.matchedByStrategy, "theme");
  assert.ok(thmSeg.box && thmSeg.box.ymax > thmSeg.box.ymin);

  // Confirm ordinary non-matching prose was NOT included in supervisedOnly mode
  assert.equal(result.segments.length, 2);

  // Verify extractFormatSignature detects MCQ & visual draw formats cleanly
  assert.equal(extractFormatSignature("Tick the right option: (a) Sun (b) Moon").formatType, "mcq");
  assert.equal(extractFormatSignature("Draw and colour a picture of a butterfly.").formatType, "draw_colour_paste");
});
