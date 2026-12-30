import { NextRequest } from "next/server";
import {
  listAgentGraphRuns,
  runAgentGraphOrchestration,
} from "@features/agent-graph/server/handlers/agentGraphHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  return listAgentGraphRuns(request);
}

export async function POST(request: NextRequest) {
  return runAgentGraphOrchestration(request);
}
