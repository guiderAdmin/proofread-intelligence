import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDb } from "@shared/server/db.js";
import { apiError, assertSameOrigin, readJsonBody } from "@shared/server/http.js";
import Book from "@features/proofreader/server/models/Book.js";
import Page from "@features/proofreader/server/models/Page.js";
import TaggingSession from "@features/book-tagging/server/models/TaggingSession.js";
import TagMemoryRule from "@features/book-tagging/server/models/TagMemoryRule.js";
import ActivityLabelRule from "@features/book-tagging/server/models/ActivityLabelRule.js";
import AgentGraphRun from "../models/AgentGraphRun.js";
import { runWorkspaceOrchestratorGraph } from "../graphs/workspaceOrchestratorGraph.js";

export async function listAgentGraphRuns(request: NextRequest) {
  try {
    await connectDb();
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");
    const bookId = searchParams.get("bookId");

    const filter: Record<string, any> = {};
    if (sessionId) filter.sessionId = sessionId;
    if (bookId) filter.bookId = bookId;

    const runs = await AgentGraphRun.find(filter)
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    return NextResponse.json({
      runs: runs.map((r: any) => ({
        id: String(r._id),
        runId: r.runId,
        graphName: r.graphName,
        sessionId: r.sessionId || null,
        bookId: r.bookId || null,
        status: r.status,
        finalRoute: r.finalRoute,
        decisionTrace: r.decisionTrace || [],
        metrics: r.metrics || {},
        totalLatencyMs: r.totalLatencyMs || 0,
        createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
      })),
    });
  } catch (error) {
    return apiError(error, "Unable to load agent graph runs");
  }
}

export async function runAgentGraphOrchestration(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request);
    await connectDb();

    const sessionId = body.sessionId && mongoose.isValidObjectId(String(body.sessionId))
      ? String(body.sessionId)
      : null;
    const bookId = body.bookId && mongoose.isValidObjectId(String(body.bookId))
      ? String(body.bookId)
      : null;

    const [session, book, pages, memoryRules, activityLabels] = await Promise.all([
      sessionId ? TaggingSession.findById(sessionId).select("-structuredMarkdown").lean() : null,
      bookId ? Book.findById(bookId).lean() : null,
      bookId ? Page.find({ bookId }).select("pageNumber issues pageTags").lean() : [],
      TagMemoryRule.find().sort({ approvalCount: -1 }).limit(100).lean().catch(() => []),
      ActivityLabelRule.find().sort({ confirmCount: -1 }).limit(100).lean().catch(() => []),
    ]);

    const result = await runWorkspaceOrchestratorGraph(
      {
        goal: String(body.goal || "auto"),
        stage: String(body.stage || (session as any)?.stage || "Middle"),
        subject: String(body.subject || (session as any)?.subject || "Science"),
        session,
        book,
        pages,
        memoryRules,
        activityLabels,
      },
      { sessionId, bookId }
    );

    return NextResponse.json({
      runId: result.runId,
      graphName: result.graphName,
      intent: result.intent,
      summary: result.summary,
      analysisData: result.analysisData,
      recommendedActions: result.recommendedActions,
      agentTrace: result.agentTrace,
      totalLatencyMs: result.totalLatencyMs,
    });
  } catch (error) {
    return apiError(error, "Agent graph execution failed");
  }
}
