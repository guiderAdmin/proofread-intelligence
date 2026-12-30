import { NextRequest } from "next/server";
import {
  createTaggingSession,
  listTaggingSessions,
} from "@features/book-tagging/server/handlers/sessionsHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return listTaggingSessions();
}

export async function POST(request: NextRequest) {
  return createTaggingSession(request);
}
