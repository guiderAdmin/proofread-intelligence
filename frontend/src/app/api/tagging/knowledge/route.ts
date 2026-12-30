import { NextRequest } from "next/server";
import { getKnowledgeHandler } from "@features/book-tagging/server/handlers/knowledgeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return getKnowledgeHandler(request);
}
