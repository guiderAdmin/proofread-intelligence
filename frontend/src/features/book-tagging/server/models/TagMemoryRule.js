/* eslint-disable */
import mongoose from "mongoose";

const tagMemoryRuleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    stage: {
      type: String,
      enum: ["Foundational", "Preparatory", "Middle"],
      required: true,
      index: true,
    },
    subject: { type: String, required: true, trim: true, index: true },
    activityFormat: { type: String, default: "Student Activity", trim: true },
    triggerKeywords: { type: [String], default: () => [] },
    sampleExcerpts: { type: [String], default: () => [] },
    curricularGoalCode: { type: String, required: true, trim: true },
    competencyCode: { type: String, required: true, trim: true },
    competencyText: { type: String, default: "" },
    skillName: { type: String, required: true, trim: true },
    sdgGoals: { type: [String], default: () => [] },
    rationale: { type: String, default: "" },
    autoApply: { type: Boolean, default: true },
    source: {
      type: String,
      enum: ["approved", "corrected", "manual"],
      default: "approved",
    },
    correctedFromCode: { type: String, default: "" },
    matchCount: { type: Number, default: 0 },
    approvalCount: { type: Number, default: 1 },
    dismissCount: { type: Number, default: 0 },
    lastMatchedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "tagmemoryrules" }
);

tagMemoryRuleSchema.index({ stage: 1, subject: 1, competencyCode: 1 });

export default mongoose.models.TagMemoryRule ||
  mongoose.model("TagMemoryRule", tagMemoryRuleSchema);
