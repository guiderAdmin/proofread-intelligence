import { NextResponse } from "next/server";
import { connectDb, mongoReady } from "@/server/db.js";
import { apiError } from "@/server/http.js";
import { currentProvider, hasAnyKey, resolveModel } from "@/server/services/gemini.js";
import { getQueueState, recoverStalePages } from "@/server/services/queue.js";
import { getStorageQuotaInfo } from "@/server/storage.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDb();
    await recoverStalePages();
    let configuredModel = "";
    let configuredProvider = "";
    try {
      const SystemSetting = (await import("@/server/models/SystemSetting.js")).default;
      const setting: any = await SystemSetting.findOne({ key: "ai_config" }).lean();
      configuredModel = setting?.activeModel || setting?.model || "";
      configuredProvider = setting?.activeProvider || setting?.provider || "";
    } catch {}

    const provider = configuredProvider || currentProvider();
    const model = resolveModel(configuredModel);

    return NextResponse.json({
      ok: true,
      mongo: mongoReady(),
      ready: mongoReady() && hasAnyKey(),
      provider,
      model,
      queue: getQueueState(),
      storage: await getStorageQuotaInfo(),
    });
  } catch (error) {
    return apiError(error, "ProofDesk backend is not ready");
  }
}
