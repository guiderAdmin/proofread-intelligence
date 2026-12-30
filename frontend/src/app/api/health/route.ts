import { NextResponse } from "next/server";
import { connectDb, mongoReady } from "@shared/server/db.js";
import { apiError } from "@shared/server/http.js";
import { currentProvider, hasAnyKey, resolveModel } from "@features/proofreader/server/services/gemini.js";
import { getQueueState, recoverStalePages } from "@features/proofreader/server/services/queue.js";
import { getStorageQuotaInfo } from "@shared/server/storage.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDb();
    await recoverStalePages();
    let configuredModel = "";
    let configuredProvider = "";
    try {
      const SystemSetting = (await import("@features/settings/server/SystemSetting.js")).default;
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
    return apiError(error, "Proofreader backend is not ready");
  }
}
