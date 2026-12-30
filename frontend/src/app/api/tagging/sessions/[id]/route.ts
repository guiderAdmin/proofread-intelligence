import { NextRequest } from "next/server";
import {
  deleteTaggingSession,
  getTaggingSession,
  updateTaggingSession,
} from "@features/book-tagging/server/handlers/sessionsHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: { id: string } }) {
  return getTaggingSession(request, context.params.id);
}

export async function PUT(request: NextRequest, context: { params: { id: string } }) {
  return updateTaggingSession(request, context.params.id);
}

export async function DELETE(request: NextRequest, context: { params: { id: string } }) {
  return deleteTaggingSession(request, context.params.id);
}
