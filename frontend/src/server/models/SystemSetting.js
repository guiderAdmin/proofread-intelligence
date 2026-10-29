/* eslint-disable */
import mongoose from "mongoose";

const systemSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    provider: { type: String, default: "gemini" }, // "gemini" | "openai" | "custom"
    model: { type: String, default: "gemini-1.5-flash" },
    activeModel: { type: String, default: "gemini-1.5-flash" },
    activeProvider: { type: String, default: "gemini" },
    apiKey: { type: String, default: "" },
    baseUrl: { type: String, default: "" },
    keys: {
      type: [
        {
          id: { type: String, required: true },
          provider: { type: String, required: true },
          providerName: { type: String, required: true },
          key: { type: String, required: true },
          maskedKey: { type: String, default: "" },
          label: { type: String, default: "" },
          baseUrl: { type: String, default: "" },
          enabled: { type: Boolean, default: true },
          status: { type: String, default: "healthy" },
          selectedModels: { type: [String], default: [] },
          createdAt: { type: String, default: "" },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

delete mongoose.models.SystemSetting;
export default mongoose.model("SystemSetting", systemSettingSchema);
