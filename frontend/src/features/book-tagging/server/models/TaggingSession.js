/* eslint-disable */
import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    sender: { type: String, enum: ["user", "ai"], required: true },
    text: { type: String, required: true },
    createdAt: { type: String, default: () => new Date().toISOString() },
  },
  { _id: false }
);

const taggingSessionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    filename: { type: String, required: true },
    proofreaderBookId: { type: mongoose.Schema.Types.ObjectId, ref: "Book", index: true, default: null },
    stage: {
      type: String,
      enum: ["Foundational", "Preparatory", "Middle"],
      default: "Middle",
    },
    subject: { type: String, default: "Science" },
    language: { type: String, enum: ["English", "Hindi"], default: "English" },
    taggingGranularity: {
      type: String,
      enum: ["block", "whole_page"],
      default: "block",
    },
    targetSdgs: { type: [String], default: () => ["SDG 4", "SDG 5"] },
    pageCount: { type: Number, default: 1 },
    structuredMarkdown: { type: String, default: "" },
    mappedBlocks: { type: [mongoose.Schema.Types.Mixed], default: () => [] },
    activities: { type: [mongoose.Schema.Types.Mixed], default: () => [] },
    omittedCount: { type: Number, default: 0 },
    chatHistory: { type: [chatMessageSchema], default: () => [] },
    lastActivePage: { type: Number, default: 1 },
  },
  { timestamps: true, collection: "taggingsessions" }
);

export default mongoose.models.TaggingSession ||
  mongoose.model("TaggingSession", taggingSessionSchema);
