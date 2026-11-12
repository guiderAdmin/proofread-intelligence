import { NextRequest, NextResponse } from "next/server";
import { connectDb } from "@/server/db.js";
import SystemSetting from "@/server/models/SystemSetting.js";
import OpenAI from "openai";

export const dynamic = "force-dynamic";

function maskKey(key: string): string {
  if (!key) return "";
  const trimmed = key.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}..${trimmed.slice(-4)}`;
}

function sanitizeKeys(rawKeys: any[]) {
  if (!Array.isArray(rawKeys)) return [];
  return rawKeys.map((k) => ({
    id: k.id,
    provider: k.provider,
    providerName: k.providerName,
    maskedKey: k.maskedKey || maskKey(k.key),
    label: k.label,
    baseUrl: k.baseUrl,
    enabled: k.enabled,
    status: k.status,
    selectedModels: k.selectedModels,
    createdAt: k.createdAt,
  }));
}

export async function GET() {
  try {
    await connectDb();
    let setting: any = await SystemSetting.findOne({ key: "ai_config" }).lean();
    const hasEnvGeminiKey = Boolean(process.env.GEMINI_API_KEY);
    const hasEnvOpenAiKey = Boolean(process.env.OPENAI_API_KEY);

    let keys = Array.isArray(setting?.keys) ? [...setting.keys] : [];

    // If no keys yet, auto-seed detected environment keys so user sees them immediately in the table
    if (keys.length === 0) {
      const initialKeys: any[] = [];
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

      if (process.env.GEMINI_API_KEY) {
        initialKeys.push({
          id: "env-gemini-key",
          provider: "google",
          providerName: "Google AI Studio",
          key: process.env.GEMINI_API_KEY,
          maskedKey: maskKey(process.env.GEMINI_API_KEY),
          label: "Environment Key (.env)",
          baseUrl: "",
          enabled: true,
          status: "healthy",
          selectedModels: [
            "gemini-1.5-flash",
            "gemini-1.5-pro",
            "gemini-2.0-flash",
            "gemini-2.5-pro",
            "gemini-3.5-flash",
            "gemini-3.6-flash",
          ],
          createdAt: timeStr,
        });
      }

      if (process.env.OPENAI_API_KEY) {
        initialKeys.push({
          id: "env-openai-key",
          provider: "openai",
          providerName: "OpenAI",
          key: process.env.OPENAI_API_KEY,
          maskedKey: maskKey(process.env.OPENAI_API_KEY),
          label: "Environment Key (.env)",
          baseUrl: "",
          enabled: true,
          status: "healthy",
          selectedModels: [
            "gpt-4o",
            "gpt-4o-mini",
            "o1",
            "o1-mini",
            "o3-mini",
            "chatgpt-4o-latest",
          ],
          createdAt: timeStr,
        });
      }

      if (initialKeys.length > 0) {
        keys = initialKeys;
        await SystemSetting.findOneAndUpdate(
          { key: "ai_config" },
          { $set: { keys: initialKeys } },
          { upsert: true }
        );
      }
    }

    const activeModel = setting?.activeModel || setting?.model || (keys.some(k => k.provider === "openai" && k.enabled) ? "gpt-4o" : "gemini-1.5-flash");
    const activeProvider = setting?.activeProvider || setting?.provider || (activeModel.startsWith("gpt") || activeModel.startsWith("o1") ? "openai" : "gemini");

    return NextResponse.json({
      success: true,
      keys: sanitizeKeys(keys),
      activeModel,
      activeProvider,
      hasEnvGeminiKey,
      hasEnvOpenAiKey,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectDb();
    const body = await request.json();
    const { action } = body;

    // 1. Interactive Connection Test
    if (action === "test") {
      const { provider = "openai", model, apiKey = "", baseUrl = "" } = body;
      const activeModel = String(model || "").trim();
      if (!activeModel) {
        return NextResponse.json({ success: false, error: "Please enter or select a model name first." }, { status: 400 });
      }

      const isOpenAiCompatible =
        provider === "openai" ||
        provider === "openrouter" ||
        provider === "groq" ||
        provider === "custom" ||
        /^(gpt-|o1|o3|chatgpt|deepseek|claude)/i.test(activeModel);

      if (isOpenAiCompatible) {
        const key = apiKey.trim() || process.env.OPENAI_API_KEY;
        if (!key) {
          return NextResponse.json({
            success: false,
            error: "No API key provided. Paste key or configure OPENAI_API_KEY in .env",
          }, { status: 400 });
        }

        const client = new OpenAI({
          apiKey: key,
          baseURL: baseUrl.trim() || (provider === "openrouter" ? "https://openrouter.ai/api/v1" : provider === "groq" ? "https://api.groq.com/openai/v1" : undefined),
          timeout: 20000,
        });

        const start = Date.now();
        const response = await client.chat.completions.create({
          model: activeModel,
          messages: [{ role: "user", content: "ping" }],
          max_tokens: 5,
        });
        const latencyMs = Date.now() - start;

        return NextResponse.json({
          success: true,
          message: `Successfully connected to ${response.model || activeModel}`,
          latencyMs,
        });
      } else {
        // Google Gemini
        const key = apiKey.trim() || process.env.GEMINI_API_KEY;
        if (!key) {
          return NextResponse.json({
            success: false,
            error: "No Gemini API key provided. Paste key or configure GEMINI_API_KEY in .env",
          }, { status: 400 });
        }

        const { GoogleGenAI } = await import("@google/genai");
        const ai = new GoogleGenAI({ apiKey: key });

        const start = Date.now();
        await ai.models.generateContent({
          model: activeModel,
          contents: "ping",
        });
        const latencyMs = Date.now() - start;

        return NextResponse.json({
          success: true,
          message: `Successfully connected to ${activeModel}`,
          latencyMs,
        });
      }
    }

    // 2. Add Key
    if (action === "add_key") {
      const { provider, providerName, key, label, baseUrl = "", selectedModels = [] } = body;
      if (!key || !key.trim()) {
        return NextResponse.json({ success: false, error: "Please enter a valid API key." }, { status: 400 });
      }

      const trimmedKey = key.trim();
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const newKeyObj = {
        id: `key_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        provider: String(provider || "openai").toLowerCase(),
        providerName: providerName || provider,
        key: trimmedKey,
        maskedKey: maskKey(trimmedKey),
        label: label?.trim() || "Default",
        baseUrl: baseUrl?.trim() || "",
        enabled: true,
        status: "healthy",
        selectedModels: Array.isArray(selectedModels) ? selectedModels : [],
        createdAt: timeStr,
      };

      const updated = await SystemSetting.findOneAndUpdate(
        { key: "ai_config" },
        { $push: { keys: newKeyObj } },
        { upsert: true, new: true }
      );

      return NextResponse.json({
        success: true,
        key: sanitizeKeys([newKeyObj])[0],
        keys: sanitizeKeys(updated.keys),
      });
    }

    // 3. Update Key Models
    if (action === "update_key_models") {
      const { id, selectedModels } = body;
      const setting: any = await SystemSetting.findOne({ key: "ai_config" });
      if (!setting) return NextResponse.json({ success: false, error: "Settings not found" }, { status: 404 });

      const keys = setting.keys || [];
      const keyIndex = keys.findIndex((k: any) => k.id === id);
      if (keyIndex !== -1) {
        keys[keyIndex].selectedModels = selectedModels;
        setting.markModified("keys");
        await setting.save();
      }

      return NextResponse.json({ success: true, keys: sanitizeKeys(setting.keys) });
    }

    // 4. Toggle Key (Single key or entire provider)
    if (action === "toggle_key") {
      const { id, provider, enabled } = body;
      const setting: any = await SystemSetting.findOne({ key: "ai_config" });
      if (!setting) return NextResponse.json({ success: false, error: "Settings not found" }, { status: 404 });

      const keys = setting.keys || [];
      if (id) {
        const target = keys.find((k: any) => k.id === id);
        if (target) target.enabled = Boolean(enabled);
      } else if (provider) {
        keys.forEach((k: any) => {
          if (k.provider === provider) k.enabled = Boolean(enabled);
        });
      }

      setting.markModified("keys");
      await setting.save();
      return NextResponse.json({ success: true, keys: sanitizeKeys(setting.keys) });
    }

    // 5. Delete Key
    if (action === "delete_key") {
      const { id } = body;
      const setting: any = await SystemSetting.findOne({ key: "ai_config" });
      if (!setting) return NextResponse.json({ success: false, error: "Settings not found" }, { status: 404 });

      setting.keys = (setting.keys || []).filter((k: any) => k.id !== id);
      setting.markModified("keys");
      await setting.save();
      return NextResponse.json({ success: true, keys: sanitizeKeys(setting.keys) });
    }

    // 6. Set Active Model
    if (action === "set_active_model") {
      const { model, provider } = body;
      const saved = await SystemSetting.findOneAndUpdate(
        { key: "ai_config" },
        {
          $set: {
            activeModel: model,
            activeProvider: provider,
            model,
            provider,
          },
        },
        { upsert: true, new: true }
      );
      return NextResponse.json({ success: true, activeModel: saved.activeModel, activeProvider: saved.activeProvider });
    }

    // Default Save (for compatibility)
    const { provider = "gemini", model, apiKey = "", baseUrl = "" } = body;
    const activeModel = String(model || (provider === "openai" ? "gpt-4o" : "gemini-1.5-flash")).trim();

    const updateDoc: any = {
      provider,
      model: activeModel,
      activeModel,
      activeProvider: provider,
      baseUrl: baseUrl.trim(),
    };
    if (apiKey !== undefined && apiKey !== "") {
      updateDoc.apiKey = apiKey.trim();
    }

    const saved = await SystemSetting.findOneAndUpdate(
      { key: "ai_config" },
      { $set: updateDoc },
      { upsert: true, new: true }
    );

    const sanitizedSettings = {
      provider: saved.provider,
      model: saved.model,
      activeModel: saved.activeModel,
      activeProvider: saved.activeProvider,
      baseUrl: saved.baseUrl,
      hasKey: Boolean(saved.apiKey),
      maskedKey: maskKey(saved.apiKey),
    };

    return NextResponse.json({
      success: true,
      message: "AI configuration saved successfully",
      settings: sanitizedSettings,
    });
  } catch (error: any) {
    console.error("Settings API error:", error);
    return NextResponse.json({
      success: false,
      error: error.message || "Failed to process settings request",
    }, { status: 500 });
  }
}
