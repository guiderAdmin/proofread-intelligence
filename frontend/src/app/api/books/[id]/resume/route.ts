import { NextResponse } from "next/server";
import { connectDb } from "@shared/server/db.js";
import { assertSameOrigin, apiError, HttpError, validateBookId } from "@shared/server/http.js";
import { resumeBook, serializeBook } from "@features/proofreader/server/services/queue.js";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  try {
    assertSameOrigin(request);
    validateBookId(params.id);
    await connectDb();
    const book = await resumeBook(params.id);
    if (!book) throw new HttpError(404, "Proofread not found");
    return NextResponse.json({ book: serializeBook(book) });
  } catch (error) {
    return apiError(error, "Unable to resume analysis");
  }
}
