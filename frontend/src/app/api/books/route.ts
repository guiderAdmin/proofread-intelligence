import { NextResponse } from "next/server";
import Book from "@features/proofreader/server/models/Book.js";
import { connectDb } from "@shared/server/db.js";
import { apiError } from "@shared/server/http.js";
import { serializeBook } from "@features/proofreader/server/services/queue.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDb();
    const books = await Book.find().sort({ createdAt: -1 }).limit(500).lean();
    return NextResponse.json(books.map((book: any) => serializeBook(book)));
  } catch (error) {
    return apiError(error, "Unable to load proofreads");
  }
}
