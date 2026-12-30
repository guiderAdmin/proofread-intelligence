import { END, START, StateGraph, lastValue } from "../stateGraph.js";
import { createMongoCheckpointer } from "../models/AgentGraphRun.js";
import { applySupervisedActivityLabels } from "../../../book-tagging/server/activityLabelEngine.js";
import {
  groundActivityBoxesFromLayout,
  retrieveCompetencyCandidates,
  validateAuditActivities,
} from "../../../book-tagging/server/hybridAuditEngine.js";
import { matchSegmentsWithTagMemory } from "../../../book-tagging/server/tagMemoryEngine.js";
import {
  invokeTaggingModelPass,
  sliceMarkdownByPageRange,
} from "../../../book-tagging/server/taggingLlmService.js";

/**
 * Builds the LangGraph multi-agent workflow for curriculum tagging & supervised label application:
 *   supervisor_planner
 *     -> activity_detector_agent
 *     -> tag_memory_agent
 *     --(extract)--> END
 *     --(skip LLM)--> finalizer_agent
 *     --(needs AI)--> curriculum_tagger_agent
 *                       -> critic_verifier_agent
 *                       --(retry if rejected)--> curriculum_tagger_agent
 *                       --(verified)--> finalizer_agent -> END
 */
export function buildTaggingGraph({ modelCaller = invokeTaggingModelPass, checkpointer = null } = {}) {
  const graph = new StateGraph({
    channels: {
      mode: lastValue("audit"),
      structuredMarkdown: lastValue(""),
      slicedMarkdown: lastValue(""),
      stage: lastValue("Middle"),
      subject: lastValue("Science"),
      language: lastValue("English"),
      targetSdgs: lastValue(["SDG 4", "SDG 5"]),
      taggingGranularity: lastValue("block"),
      pageRange: lastValue(null),
      pageImages: lastValue([]),
      layoutByPage: lastValue(null),
      memoryRules: lastValue([]),
      activityLabelRules: lastValue([]),
      reviewerMappedBlocks: lastValue([]),
      excludedSegmentIds: lastValue(null),
      forceRetagPage: lastValue(false),
      skipMemoryMatched: lastValue(true),
      supervisedOnly: lastValue(false),
      // Intermediate agent outputs
      segments: lastValue([]),
      skippedNoiseCount: lastValue(0),
      matchedIncludeLabelIds: lastValue([]),
      matchedExcludeLabelIds: lastValue([]),
      extractedQueue: lastValue([]),
      memoryResolvedActivities: lastValue([]),
      matchedRuleIds: lastValue([]),
      extractionStats: lastValue({}),
      pendingSegments: lastValue([]),
      rawProposals: lastValue([]),
      verifiedAiActivities: lastValue([]),
      criticFeedback: lastValue(""),
      retryCount: lastValue(0),
      modelCalls: lastValue(0),
      modelUsed: lastValue(null),
      activities: lastValue([]),
      omittedCount: lastValue(0),
      totalDetected: lastValue(0),
    },
  });

  // Agent 1: Supervisor Planner
  graph.addNode("supervisor_planner", async (state) => {
    const granularity = state.taggingGranularity === "whole_page" ? "whole_page" : "block";
    const slicedMarkdown = sliceMarkdownByPageRange(state.structuredMarkdown, state.pageRange);
    const validImages = (Array.isArray(state.pageImages) ? state.pageImages : []).filter(
      (img) =>
        img && Number.isInteger(Number(img.pageNumber)) && typeof img.base64 === "string" && img.base64.length > 0
    );

    const rangeLabel = state.pageRange
      ? `Pages ${state.pageRange.start}–${state.pageRange.end}`
      : "Full document";

    return {
      taggingGranularity: granularity,
      slicedMarkdown,
      pageImages: validImages,
      _traceDecision: `${state.mode === "extract" ? "Plan Step-1 Extraction" : "Plan Tagging Run"} (${granularity})`,
      _traceReasoning: `Scoped ${rangeLabel} for ${state.stage} · ${state.subject} with ${validImages.length} page image(s), ${(state.activityLabelRules || []).length} supervised boundary label(s), and ${(state.memoryRules || []).length} Tag Memory rule(s).`,
      _traceMetrics: {
        granularity,
        imagesAttached: validImages.length,
        labelRulesLoaded: (state.activityLabelRules || []).length,
        memoryRulesLoaded: (state.memoryRules || []).length,
      },
    };
  });

  // Agent 2: Supervised Activity Detector
  graph.addNode("activity_detector_agent", async (state) => {
    const excludedSet =
      state.excludedSegmentIds instanceof Set
        ? state.excludedSegmentIds
        : Array.isArray(state.excludedSegmentIds)
        ? new Set(state.excludedSegmentIds.map(String))
        : null;

    const detected = applySupervisedActivityLabels(state.slicedMarkdown, state.activityLabelRules || [], {
      granularity: state.taggingGranularity,
      reviewerMappedBlocks: state.reviewerMappedBlocks || [],
      supervisedOnly: Boolean(state.supervisedOnly),
    });

    const filteredSegments = detected.segments
      .filter((seg) => !excludedSet || !excludedSet.has(seg.id))
      .slice(0, 100)
      .map((seg) => ({
        ...seg,
        candidates: retrieveCompetencyCandidates(seg.text, state.stage, state.subject),
      }));

    const supervisedHits = filteredSegments.filter(
      (s) => s.detectionSource === "supervised_label" || s.detectionSource === "reviewer_mapped"
    ).length;

    return {
      segments: filteredSegments,
      skippedNoiseCount: detected.skippedNoiseCount,
      matchedIncludeLabelIds: detected.matchedIncludeLabelIds,
      matchedExcludeLabelIds: detected.matchedExcludeLabelIds,
      _traceDecision: `Detected ${filteredSegments.length} taggable block(s), skipped ${detected.skippedNoiseCount} noise block(s)`,
      _traceReasoning:
        supervisedHits > 0
          ? `Applied ${supervisedHits} reviewer-mapped / supervised boundary label(s) and excluded ${detected.matchedExcludeLabelIds.length} negative noise rule match(es).`
          : `Segmented document cleanly under ${state.taggingGranularity} granularity.`,
      _traceMetrics: {
        detectedBlocks: filteredSegments.length,
        supervisedLabelHits: supervisedHits,
        noiseSkipped: detected.skippedNoiseCount,
      },
    };
  });

  // Agent 3: Tag Memory Agent (deterministic zero-cost pattern resolver)
  graph.addNode("tag_memory_agent", async (state) => {
    const matched = matchSegmentsWithTagMemory(
      state.segments || [],
      state.memoryRules || [],
      state.stage,
      state.subject
    );

    const matchedIds = new Set(matched.preTaggedActivities.map((a) => a.id));
    const pendingSegments =
      state.mode === "audit" && state.skipMemoryMatched && !state.forceRetagPage
        ? (state.segments || []).filter((seg) => !matchedIds.has(seg.id))
        : state.segments || [];

    const enrichedMemoryActivities = groundActivityBoxesFromLayout(
      matched.preTaggedActivities,
      state.layoutByPage,
      { granularity: state.taggingGranularity }
    );

    return {
      extractedQueue: matched.extractedQueue,
      memoryResolvedActivities: enrichedMemoryActivities,
      matchedRuleIds: matched.matchedRuleIds,
      extractionStats: {
        ...matched.stats,
        skippedNoise: state.skippedNoiseCount || 0,
      },
      pendingSegments,
      _traceDecision:
        matched.preTaggedActivities.length > 0
          ? `Pre-tagged ${matched.preTaggedActivities.length} block(s) from Tag Memory; ${pendingSegments.length} queued for AI`
          : `No high-confidence Tag Memory hits; queued ${pendingSegments.length} block(s) for AI`,
      _traceReasoning: `Evaluated ${state.segments.length} blocks against ${(state.memoryRules || []).length} author-verified rules (matched rule IDs: ${matched.matchedRuleIds.length}).`,
      _traceMetrics: {
        memoryMatched: matched.preTaggedActivities.length,
        pendingAi: pendingSegments.length,
      },
    };
  });

  // Agent 4: Curriculum Tagger Agent (Multimodal LLM)
  graph.addNode("curriculum_tagger_agent", async (state) => {
    const preparedForModel = (state.pendingSegments || []).slice(0, 60);
    if (preparedForModel.length === 0 && (state.pageImages || []).length === 0) {
      return {
        rawProposals: [],
        _traceDecision: "Skipped AI call (no text segments or page images)",
        _traceReasoning: "Nothing actionable remained after extraction & exclusion filters.",
      };
    }

    const res = await modelCaller({
      preparedActivities: preparedForModel,
      slicedMarkdown: state.slicedMarkdown,
      stage: state.stage,
      subject: state.subject,
      targetSdgs: state.targetSdgs,
      language: state.language,
      pageImages: state.pageImages || [],
      memoryRules: state.memoryRules || [],
      taggingGranularity: state.taggingGranularity,
      criticFeedback: state.criticFeedback || "",
    });

    const proposals = Array.isArray(res?.rawActivities) ? res.rawActivities : [];
    const nextCalls = Number(state.modelCalls || 0) + 1;

    return {
      rawProposals: proposals,
      modelUsed: res?.modelUsed || state.modelUsed,
      modelCalls: nextCalls,
      _traceDecision:
        state.retryCount > 0
          ? `Re-ran AI Tagger (attempt ${nextCalls}) with Critic feedback -> ${proposals.length} proposal(s)`
          : `AI Tagger proposed ${proposals.length} candidate tag(s)`,
      _traceReasoning: state.criticFeedback
        ? `Addressed critic feedback: ${state.criticFeedback}`
        : `Evaluated ${preparedForModel.length} text segment(s) and ${(state.pageImages || []).length} visual page(s) using ${res?.modelUsed || "configured model"}.`,
      _traceMetrics: {
        proposals: proposals.length,
        modelCalls: nextCalls,
      },
    };
  });

  // Agent 5: Critic Verifier Agent (Strict NCF KB + Excerpt + Spatial Grounding Gate + Self-Correction)
  graph.addNode("critic_verifier_agent", async (state) => {
    const validImages = state.pageImages || [];
    const prepared = (state.pendingSegments || []).slice(0, 60);
    const validationOptions = {
      allowVisualActivities: !state.supervisedOnly && validImages.length > 0,
      allowedPages: validImages.map((img) => Number(img.pageNumber)),
      granularity: state.taggingGranularity,
    };

    const validated = validateAuditActivities(
      state.rawProposals || [],
      prepared,
      state.stage,
      state.subject,
      validationOptions
    );

    const grounded = groundActivityBoxesFromLayout(validated, state.layoutByPage, {
      granularity: state.taggingGranularity,
    });

    const rawCount = (state.rawProposals || []).length;
    const rejectedCount = Math.max(0, rawCount - grounded.length);
    const shouldRetry = rawCount > 0 && grounded.length === 0 && Number(state.retryCount || 0) < 1;

    const feedback = shouldRetry
      ? `All ${rawCount} previous proposals failed strict grounding. Ensure every competencyCode exists verbatim in that segment's CANDIDATES, every skillName matches one of the 12 official 21st Century Skills, sourceExcerpt is a verbatim 4-25 word quote, and box_2d tightly bounds the activity.`
      : "";

    return {
      verifiedAiActivities: grounded,
      criticFeedback: feedback,
      retryCount: shouldRetry ? Number(state.retryCount || 0) + 1 : state.retryCount,
      _traceDecision: shouldRetry
        ? `Critic rejected ${rejectedCount}/${rawCount} proposals — triggering autonomous self-correction`
        : `Critic verified ${grounded.length}/${rawCount} AI tag(s)`,
      _traceReasoning:
        rejectedCount > 0
          ? `Filtered out ${rejectedCount} hallucinated, ungrounded, or full-page candidate(s) against official NCF 2023 JSONs.`
          : `All AI proposals passed NCF competency, skill, quote, and spatial box checks.`,
      _traceMetrics: {
        rawProposals: rawCount,
        verifiedCount: grounded.length,
        rejectedCount,
        triggerRetry: shouldRetry,
      },
    };
  });

  // Agent 6: Finalizer Agent (Merges Memory + Verified AI Tags)
  graph.addNode("finalizer_agent", async (state) => {
    const memoryList = state.memoryResolvedActivities || [];
    const aiList = state.verifiedAiActivities || [];

    const byKey = new Map();
    for (const item of memoryList) {
      byKey.set(item.id, item);
    }
    for (const item of aiList) {
      if (state.forceRetagPage || !byKey.has(item.id)) {
        byKey.set(item.id, item);
      }
    }

    let finalActivities = Array.from(byKey.values());
    if (state.taggingGranularity === "whole_page") {
      const onePerPage = new Map();
      for (const act of finalActivities) {
        const p = Number(act.pageNum || 1);
        if (!onePerPage.has(p) || act.tagSource === "memory") {
          onePerPage.set(p, act);
        }
      }
      finalActivities = Array.from(onePerPage.values());
    }

    finalActivities.sort((a, b) => (a.pageNum || 0) - (b.pageNum || 0));

    const totalDetected = Math.max((state.segments || []).length, finalActivities.length);
    const omittedCount = Math.max(0, (state.segments || []).length - finalActivities.length);

    return {
      activities: finalActivities,
      totalDetected,
      omittedCount,
      _traceDecision: `Finalized ${finalActivities.length} verified tag(s) (${memoryList.length} from Memory, ${aiList.length} from AI)`,
      _traceReasoning:
        state.modelCalls === 0 && memoryList.length > 0
          ? `Saved 1 LLM call: Tag Memory deterministically resolved every activity on this batch.`
          : `Combined Tag Memory matches with Critic-verified AI detections in ${state.taggingGranularity} mode.`,
      _traceMetrics: {
        finalTags: finalActivities.length,
        omittedCount,
        modelCalls: state.modelCalls || 0,
      },
    };
  });

  // Edges & Conditional Routers
  graph.addEdge(START, "supervisor_planner");
  graph.addEdge("supervisor_planner", "activity_detector_agent");
  graph.addEdge("activity_detector_agent", "tag_memory_agent");

  graph.addConditionalEdges(
    "tag_memory_agent",
    (state) => {
      if (state.mode === "extract") return "extract_done";
      const hasPending = (state.pendingSegments || []).length > 0;
      const hasImages = (state.pageImages || []).length > 0;
      const memorySatisfied = (state.memoryResolvedActivities || []).length > 0;
      // Short-circuit LLM when Tag Memory resolved all segments cleanly (unless forced page re-tag or image scan with no matches)
      if (!hasPending && !state.forceRetagPage && (!hasImages || memorySatisfied)) {
        return "skip_ai";
      }
      if (!hasPending && !hasImages) return "skip_ai";
      return "run_ai";
    },
    {
      extract_done: END,
      skip_ai: "finalizer_agent",
      run_ai: "curriculum_tagger_agent",
    }
  );

  graph.addEdge("curriculum_tagger_agent", "critic_verifier_agent");

  graph.addConditionalEdges(
    "critic_verifier_agent",
    (state) => {
      if (state.criticFeedback && Number(state.retryCount || 0) <= 1 && (state.verifiedAiActivities || []).length === 0) {
        return "retry_ai";
      }
      return "accept";
    },
    {
      retry_ai: "curriculum_tagger_agent",
      accept: "finalizer_agent",
    }
  );

  graph.addEdge("finalizer_agent", END);

  return graph.compile({
    checkpointer,
    maxSteps: 14,
    graphName: "tagging-multi-agent-graph",
  });
}

export async function runTaggingAgentGraph(input = {}, options = {}) {
  const checkpointer =
    options.checkpointer !== undefined ? options.checkpointer : createMongoCheckpointer();
  const compiled = buildTaggingGraph({
    modelCaller: options.modelCaller || invokeTaggingModelPass,
    checkpointer,
  });
  return compiled.invoke(input, {
    sessionId: options.sessionId || null,
    bookId: options.bookId || null,
    runId: options.runId,
  });
}
