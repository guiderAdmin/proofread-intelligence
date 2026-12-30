import { NextRequest } from "next/server";
import {
  deleteMemoryRule,
  updateMemoryRule,
} from "@features/book-tagging/server/handlers/memoryHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: { id: string } }) {
  return updateMemoryRule(request, context.params.id);
}

export async function DELETE(request: NextRequest, context: { params: { id: string } }) {
  return deleteMemoryRule(request, context.params.id);
}
