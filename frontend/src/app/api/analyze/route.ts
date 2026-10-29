import { NextRequest, NextResponse } from "next/server";
import Book from "@/server/models/Book.js";
import Page from "@/server/models/Page.js";
import { connectDb } from "@/server/db.js";
import { assertSameOrigin, apiError, HttpError, readJsonBody } from "@/server/http.js";
import { bookPdfPath, deleteUploadObject, downloadPdfObject, validateUploadKey, validatePdfParts } from "@/server/storage.js";
import { getPageCount } from "@/server/services/pdf.js";
import { enqueueBook, removeBookFiles, serializeBook } from "@/server/services/queue.js";
import { DEFAULT_MODEL, hasAnyKey, resolveModel } from "@/server/services/gemini.js";
import { compileProjectInstructions } from "../../../../feature/agentic-bot/server/instructions.js";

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

    // Check saved system setting for default provider/model/key
    let systemSetting: any = null;
    try {
      const SystemSetting = (await import("@/server/models/SystemSetting.js")).default;
      systemSetting = await SystemSetting.findOne({ key: "ai_config" }).lean();
    } catch {}

    const provider = String(
      body.aiProvider || systemSetting?.activeProvider || systemSetting?.provider || (process.env.OPENAI_API_KEY ? "openai" : "gemini")
    ).toLowerCase();

    const activeModel = String(
      body.model || systemSetting?.activeModel || systemSetting?.model || (provider === "openai" ? "gpt-4o" : DEFAULT_MODEL)
    ).trim();

    let customApiKey = String(body.apiKey || systemSetting?.apiKey || "").trim();
    let customBaseUrl = String(body.baseUrl || systemSetting?.baseUrl || "").trim();

    const isGoogle = provider === "google" || provider === "gemini" || /gemini|gemma/i.test(activeModel);

    if (!customApiKey && systemSetting?.keys?.length) {
      const match = systemSetting.keys.find(
        (k: any) =>
          k.enabled &&
          ((Array.isArray(k.selectedModels) && k.selectedModels.includes(activeModel)) ||
            (isGoogle ? (k.provider === "google" || k.provider === "gemini") : (k.provider !== "google" && k.provider !== "gemini")))
      );
      if (match?.key) {
        customApiKey = match.key;
        if (!customBaseUrl && match.baseUrl) customBaseUrl = match.baseUrl;
      }
    }

    const hasKey = hasAnyKey() || Boolean(customApiKey) || (isGoogle
      ? Boolean(process.env.GEMINI_API_KEY || systemSetting?.keys?.some((k: any) => k.enabled && (k.provider === "google" || k.provider === "gemini")))
      : Boolean(process.env.OPENAI_API_KEY || systemSetting?.keys?.some((k: any) => k.enabled && k.provider !== "google" && k.provider !== "gemini")));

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
