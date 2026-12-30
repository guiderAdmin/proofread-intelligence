/* eslint-disable */
import mongoose from "mongoose";

const decisionStepSchema = new mongoose.Schema(
  {
    step: { type: Number, required: true },
    agent: { type: String, required: true },
    decision: { type: String, required: true },
    reasoning: { type: String, default: "" },
    latencyMs: { type: Number, default: 0 },
    metrics: { type: mongoose.Schema.Types.Mixed, default: undefined },
    timestamp: { type: String, default: () => new Date().toISOString() },
  },
  { _id: false }
);

const agentGraphRunSchema = new mongoose.Schema(
  {
    runId: { type: String, required: true, unique: true, index: true },
    graphName: { type: String, required: true, index: true },
    sessionId: { type: String, default: null, index: true },
    bookId: { type: String, default: null, index: true },
    status: {
      type: String,
      enum: ["running", "completed", "error"],
      default: "running",
    },
    finalRoute: { type: String, default: "completed" },
    decisionTrace: { type: [decisionStepSchema], default: () => [] },
    metrics: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    totalLatencyMs: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "agentgraphruns" }
);

const AgentGraphRun =
  mongoose.models.AgentGraphRun ||
  mongoose.model("AgentGraphRun", agentGraphRunSchema);

export function createMongoCheckpointer() {
  return {
    async saveCheckpoint(payload) {
      if (mongoose.connection?.readyState !== 1) return null;
      const { runId, ...rest } = payload;
      return AgentGraphRun.findOneAndUpdate(
        { runId },
        { $set: { runId, ...rest } },
        { upsert: true, new: true }
      ).lean();
    },
  };
}

export default AgentGraphRun;
