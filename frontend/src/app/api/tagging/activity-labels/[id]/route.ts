import { NextRequest } from "next/server";
import {
  deleteActivityLabel,
  updateActivityLabel,
} from "@features/book-tagging/server/handlers/activityLabelsHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, context: { params: { id: string } }) {
  return updateActivityLabel(request, context.params.id);
}

export async function DELETE(request: NextRequest, context: { params: { id: string } }) {
  return deleteActivityLabel(request, context.params.id);
}
