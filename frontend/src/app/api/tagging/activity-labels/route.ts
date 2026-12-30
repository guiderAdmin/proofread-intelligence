import { NextRequest } from "next/server";
import {
  createActivityLabel,
  listActivityLabels,
} from "@features/book-tagging/server/handlers/activityLabelsHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return listActivityLabels(request);
}

export async function POST(request: NextRequest) {
  return createActivityLabel(request);
}
