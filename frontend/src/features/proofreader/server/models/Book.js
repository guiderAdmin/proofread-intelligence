/* eslint-disable */
import mongoose from "mongoose";

const bookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    originalName: String,
    classLevel: { type: String, default: "" },
    subject: { type: String, default: "" },
    filePath: { type: String, required: true },
    pageCount: { type: Number, default: 0 },
    language: {
      type: String,
      default: "auto",
    },
    bookType: {
      type: String,
      enum: ["textbook", "workbook", "story", "general"],
      default: "textbook",
    },
    model: { type: String, default: "gemini-3.6-flash" },
    aiProvider: { type: String, default: "gemini" },
    customApiKey: { type: String, default: "" },
    customBaseUrl: { type: String, default: "" },
    thinkingLevel: { type: String, default: "low" },
    proofreadingInstructions: { type: String, default: "", maxlength: 2000 },
    status: {
      type: String,
      enum: ["setup", "queued", "context_approval", "processing", "paused", "done", "error"],
      default: "queued",
    },
    progress: {
      current: { type: Number, default: 0 },
      done: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      indexed: { type: Number, default: 0 },
    },
    stats: {
      issues: { type: Number, default: 0 },
      critical: { type: Number, default: 0 },
      major: { type: Number, default: 0 },
      minor: { type: Number, default: 0 },
      accepted: { type: Number, default: 0 },
      dismissed: { type: Number, default: 0 },
    },
    structure: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ toc: [], units: [], chapters: [] }),
    },
    chapterAnalysis: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ status: "pending", version: "", chapters: 0, tokensUsed: 0, contextApproved: false }),
    },
    customMarks: {
      type: mongoose.Schema.Types.Mixed,
      default: () => [],
    },
    analysisFailureCount: { type:Number,default:0 },
    knowledgeBase: { type: [String], default: () => [] },
    taggingConfig: {
      enabled: { type: Boolean, default: true },
      stage: { type: String, default: "" },
      subject: { type: String, default: "" },
      granularity: { type: String, enum: ["block", "whole_page"], default: "block" },
      targetSdgs: { type: [String], default: () => [] },
    },
    error: String,
    // Local storage key for source PDF upload parts
    pdfStorageKey: { type: String, default: "" },
    cloudinaryPdfKey: { type: String, default: "" }, // legacy alias for backwards compatibility
    pdfParts: { type: Number, default: 1 },
  },
  { timestamps: true }
);

delete mongoose.models.Book;
export default mongoose.model("Book", bookSchema);
