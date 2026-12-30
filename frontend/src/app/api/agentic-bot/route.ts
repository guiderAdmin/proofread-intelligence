import { getAgentState, postAgentMessage } from "@/features/agentic-bot/server/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export const GET = getAgentState;
export const POST = postAgentMessage;
