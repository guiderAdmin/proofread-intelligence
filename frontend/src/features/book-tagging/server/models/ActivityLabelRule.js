/* eslint-disable */
import mongoose from "mongoose";

const activityLabelRuleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    labelKind: {
      type: String,
      enum: ["include_activity", "exclude_noise"],
      default: "include_activity",
      index: true,
    },
    matchStrategy: {
      type: String,
      enum: ["format", "theme", "hybrid"],
      default: "format",
      index: true,
    },
    stage: { type: String, default: "", index: true },
    subject: { type: String, default: "", index: true },
    activityFormat: { type: String, default: "Student Activity", trim: true },
    formatSignature: { type: mongoose.Schema.Types.Mixed, default: undefined },
    headingPattern: { type: String, default: "", trim: true, index: true },
    triggerKeywords: { type: [String], default: () => [] },
    themeKeywords: { type: [String], default: () => [] },
    sampleExcerpt: { type: String, default: "" },
    typicalZone: {
      type: String,
      enum: ["top", "middle", "end", "full_sheet"],
      default: "middle",
    },
    sampleBox: { type: mongoose.Schema.Types.Mixed, default: undefined },
    enabled: { type: Boolean, default: true },
    matchCount: { type: Number, default: 0 },
    confirmCount: { type: Number, default: 1 },
    lastMatchedAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "activitylabelrules" }
);

export default mongoose.models.ActivityLabelRule ||
  mongoose.model("ActivityLabelRule", activityLabelRuleSchema);
