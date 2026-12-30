import { NextRequest } from "next/server";
import {
  createOrLearnMemoryRule,
  listMemoryRules,
} from "@features/book-tagging/server/handlers/memoryHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return listMemoryRules(request);
}

export async function POST(request: NextRequest) {
  return createOrLearnMemoryRule(request);
}
