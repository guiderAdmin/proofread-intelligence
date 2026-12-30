import { NextRequest, NextResponse } from "next/server";
import Book from "@features/proofreader/server/models/Book.js";
import Page from "@features/proofreader/server/models/Page.js";
import { connectDb } from "@shared/server/db.js";
import { assertSameOrigin, apiError, HttpError, readJsonBody } from "@shared/server/http.js";
import { bookPdfPath, deleteUploadObject, downloadPdfObject, validateUploadKey, validatePdfParts } from "@shared/server/storage.js";
import { getPageCount } from "@features/proofreader/server/services/pdf.js";
import { enqueueBook, removeBookFiles, serializeBook } from "@features/proofreader/server/services/queue.js";
import { DEFAULT_MODEL, hasAnyKey, resolveModel } from "@features/proofreader/server/services/gemini.js";
import { compileProjectInstructions } from "@/features/agentic-bot/server/instructions.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const LANGUAGES = new Set(["auto", "english", "hindi", "sanskrit", "hinglish", "mixed"]);
const BOOK_TYPES = new Set(["textbook", "workbook", "story", "general"]);

export async function POST(request: NextRequest) {
  let book: any = null;
  let objectKey = "";
  let totalParts = 1;
  try {
    assertSameOrigin(request);
    const body = await readJsonBody(request);
    objectKey = validateUploadKey(body.pdfFilename || body.objectKey || "");
    totalParts = validatePdfParts(body.totalParts ?? 1);
    await connectDb();

    // Always source active provider/model/key from MongoDB Settings (single source of truth across browsers & LAN)
    let systemSetting: any = null;
    try {
      const SystemSetting = (await import("@features/settings/server/SystemSetting.js")).default;
      systemSetting = await SystemSetting.findOne({ key: "ai_config" }).lean();
    } catch {}

    const storedKeys: any[] = Array.isArray(systemSetting?.keys) ? systemSetting.keys : [];
    const envGeminiExplicitlyDisabled = storedKeys.some(
      (k: any) => k.id === "env-gemini-key" && k.enabled === false
    );
    const enabledGeminiKey = storedKeys.find(
      (k: any) => k.enabled && (k.provider === "google" || k.provider === "gemini")
    );
    const enabledOpenAiKey = storedKeys.find(
      (k: any) =>
        k.enabled &&
        ["openai", "custom", "openrouter", "groq"].includes(String(k.provider || "").toLowerCase())
    );

    let provider = String(
      systemSetting?.activeProvider ||
        systemSetting?.provider ||
        body.aiProvider ||
        (enabledOpenAiKey && !enabledGeminiKey ? enabledOpenAiKey.provider : process.env.OPENAI_API_KEY ? "openai" : "gemini")
    ).toLowerCase();

    let activeModel = String(
      systemSetting?.activeModel ||
        systemSetting?.model ||
        body.model ||
        (provider === "openai" ? "gpt-4o" : DEFAULT_MODEL)
    ).trim();

    // If Settings points to Gemini but Gemini is disabled while an OpenAI/ChatGPT key is enabled, auto-switch to OpenAI
    const geminiUsable = Boolean(enabledGeminiKey || (!envGeminiExplicitlyDisabled && process.env.GEMINI_API_KEY));
    if ((provider === "google" || provider === "gemini") && !geminiUsable && enabledOpenAiKey) {
      provider = String(enabledOpenAiKey.provider || "openai").toLowerCase();
      activeModel =
        (Array.isArray(enabledOpenAiKey.selectedModels) && enabledOpenAiKey.selectedModels[0]) || "gpt-4o";
    }

    const isGoogle =
      (provider === "google" || provider === "gemini") &&
      !/^(gpt-|o1|o3|o4|chatgpt|deepseek|claude)/i.test(activeModel);

    let customApiKey = String(body.apiKey || "").trim();
    let customBaseUrl = String(body.baseUrl || "").trim();

    if (!customApiKey && storedKeys.length > 0) {
      const match =
        storedKeys.find(
          (k: any) => k.enabled && Array.isArray(k.selectedModels) && k.selectedModels.includes(activeModel)
        ) || (isGoogle ? enabledGeminiKey : enabledOpenAiKey);
      if (match?.key) {
        customApiKey = match.key;
        if (!customBaseUrl && match.baseUrl) customBaseUrl = match.baseUrl;
        if (!customBaseUrl && match.provider === "openrouter") customBaseUrl = "https://openrouter.ai/api/v1";
        if (!customBaseUrl && match.provider === "groq") customBaseUrl = "https://api.groq.com/openai/v1";
      }
    }

    if (!customApiKey && systemSetting?.apiKey) {
      const topKey = String(systemSetting.apiKey).trim();
      if (isGoogle && (!systemSetting.provider || systemSetting.provider === "gemini" || systemSetting.provider === "google")) {
        customApiKey = topKey;
      } else if (!isGoogle && (systemSetting.provider === "openai" || topKey.startsWith("sk-"))) {
        customApiKey = topKey;
      }
    }
    if (!customBaseUrl && systemSetting?.baseUrl) {
      customBaseUrl = String(systemSetting.baseUrl).trim();
    }

    const hasKey =
      Boolean(customApiKey) ||
      (isGoogle ? geminiUsable : Boolean(enabledOpenAiKey || process.env.OPENAI_API_KEY)) ||
      (!envGeminiExplicitlyDisabled && hasAnyKey());

    if (!hasKey) {
      throw new HttpError(
        503,
        `Please configure an API key for ${isGoogle ? "Google Gemini" : "OpenAI / ChatGPT"} in Workspace Settings or in your .env file`
      );
    }

    const originalName = String(body.originalName || objectKey.split("/").pop() || "document.pdf");
    const languageInput = String(body.language || "auto").toLowerCase();
    const bookTypeInput = String(body.bookType || "textbook").toLowerCase();

    const instructionBrief = compileProjectInstructions(body.proofreadingInstructions);
    book = await Book.create({
      title: (String(body.title || originalName.replace(/\.pdf$/i, "")).trim() || "Untitled proofread").slice(0, 180),
      originalName: originalName.slice(0, 220),
      classLevel: String(body.classLevel || "").trim().slice(0, 80),
      subject: String(body.subject || "").trim().slice(0, 100),
      filePath: "pending",
      pdfStorageKey: objectKey,
      cloudinaryPdfKey: objectKey, // legacy alias
      pdfParts: totalParts,
      language: LANGUAGES.has(languageInput) ? languageInput : (languageInput || "auto"),
      bookType: BOOK_TYPES.has(bookTypeInput) ? bookTypeInput : "textbook",
      model: activeModel,
      aiProvider: isGoogle ? "gemini" : provider,
      customApiKey: customApiKey || undefined,
      customBaseUrl: customBaseUrl || undefined,
      thinkingLevel: String(body.thinkingLevel || process.env.GEMINI_THINKING_LEVEL || "low"),
      proofreadingInstructions: instructionBrief.text,
      taggingConfig: {
        enabled: body.taggingConfig?.enabled !== false,
        stage: String(body.taggingConfig?.stage || "").trim().slice(0, 40),
        subject: String(body.taggingConfig?.subject || "").trim().slice(0, 100),
        granularity: body.taggingConfig?.granularity === "whole_page" ? "whole_page" : "block",
        targetSdgs: Array.isArray(body.taggingConfig?.targetSdgs)
          ? body.taggingConfig.targetSdgs.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 10)
          : [],
      },
      status: body.setupMode ? "setup" : "queued",
    });

    // Download to local storage under the book's session directory
    const destination = bookPdfPath(book._id, book.originalName);
    await downloadPdfObject(objectKey, totalParts, destination);
    book.filePath = destination;
    book.pageCount = await getPageCount(destination);
    if (!book.pageCount) throw new HttpError(400, "The PDF contains no readable pages");
    await book.save();
    if (!body.setupMode) {
      await enqueueBook(book);
    }
    // On persistent/local server deployments, the PDF is permanently assembled at destination.
    // Clean up the staging upload chunks from proofreader_assets immediately to prevent 2x disk usage.
    if (!process.env.VERCEL) {
      await deleteUploadObject(objectKey, totalParts).catch(() => {});
    }
    return NextResponse.json({ jobId: String(book._id), book: serializeBook(book) }, { status: 201 });
  } catch (error: any) {
    if (book?._id) {
      // insertMany can fail after inserting only some Page jobs. Remove those
      // jobs as well as the Book so they cannot be claimed as orphan work.
      await Book.updateOne({ _id: book._id }, { $set: { status: "paused" } }).catch(() => {});
      await Page.deleteMany({ bookId: book._id }).catch(() => {});
      await removeBookFiles(book._id).catch(() => {});
      await Book.deleteOne({ _id: book._id }).catch(() => {});
    } else if (objectKey) {
      await deleteUploadObject(objectKey, totalParts).catch(() => {});
    }
    return apiError(error, "Unable to start PDF analysis");
  }
}
