import { NextRequest, NextResponse } from "next/server";
import { connectDb } from "@shared/server/db.js";
import { apiError, HttpError } from "@shared/server/http.js";
import ChapterContext from "@/features/chapter-context/server/ChapterContext.js";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await connectDb();
    const { searchParams } = new URL(req.url);
    const bookId = searchParams.get("bookId");

    if (!bookId) {
      return NextResponse.json({
        service: "chapter-context",
        status: "active",
        version: "chapter-context-v2",
      });
    }

    const context = await ChapterContext.findOne({ bookId }).lean();
    return NextResponse.json({ ok: true, context });
  } catch (err: any) {
    return apiError(err, "Failed to retrieve chapter context");
  }
}

