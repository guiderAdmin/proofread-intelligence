import { NextRequest } from "next/server";
import { postTagging } from "@features/book-tagging/server/handlers/auditHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(request: NextRequest) {
  return postTagging(request);
}
