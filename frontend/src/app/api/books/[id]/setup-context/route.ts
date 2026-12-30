import { NextResponse } from "next/server";
import Book from "@features/proofreader/server/models/Book.js";
import ChapterContext from "@/features/chapter-context/server/ChapterContext.js";
import { enqueueBook } from "@features/proofreader/server/services/queue.js";
import { HttpError } from "@shared/server/http.js";
import { connectDb } from "@shared/server/db.js";

export async function POST(req: Request, context: any) {
  try {
    await connectDb();
    const { id } = await context.params;
    const body = await req.json();

    const book = await Book.findById(id);
    if (!book) throw new HttpError(404, "Book not found");
    if (book.status !== "setup") {
      throw new HttpError(400, "Book is already processing");
    }

    // body.contexts should be an array of { startPage, endPage, instruction }
    if (body.contexts && Array.isArray(body.contexts) && body.contexts.length > 0) {
      if (!book.structure) book.structure = {};
      if (!book.structure.chapters) book.structure.chapters = [];

      for (let i = 0; i < body.contexts.length; i++) {
        const ctx = body.contexts[i];
        if (ctx.startPage && ctx.endPage && ctx.instruction) {
          const chapterKey = `custom-chapter-${i}-${ctx.startPage}-${ctx.endPage}`;
          
          await ChapterContext.create({
            bookId: book._id,
            chapterKey,
            title: `Custom Range ${ctx.startPage}-${ctx.endPage}`,
            startPage: ctx.startPage,
            endPage: ctx.endPage,
            status: "ready",
            compactContext: ctx.instruction,
            customContextOverride: ctx.instruction,
            analysisVersion: "custom-v1",
            contentHash: "custom",
            sourceChars: 0,
            boundaryConfidence: 1,
            boundarySource: "user_provided"
          });
          
          book.structure.chapters.push({
            name: `Custom Range ${ctx.startPage}-${ctx.endPage}`,
            page: ctx.startPage,
            startPage: ctx.startPage,
            endPage: ctx.endPage,
            chapterKey,
            confidence: 1,
            source: "user_provided",
            pageNumbering: "pdf"
          });
        }
      }
    }

    book.status = "queued";
    await book.save();
    await enqueueBook(book);

    return NextResponse.json({ success: true, status: book.status });
  } catch (error: any) {
    console.error("Failed to setup context:", error);
    return NextResponse.json(
      { error: error.message || "Failed to setup context" },
      { status: error.status || 500 }
    );
  }
}
