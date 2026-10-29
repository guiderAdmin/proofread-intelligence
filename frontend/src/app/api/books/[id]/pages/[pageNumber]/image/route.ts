import { NextResponse } from "next/server";
import Page from "@/server/models/Page.js";
import { connectDb } from "@/server/db.js";
import { apiError, HttpError, validateBookId, validatePageNumber } from "@/server/http.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string; pageNumber: string } }) {
  try {
    validateBookId(params.id);
    const pageNumber = validatePageNumber(params.pageNumber);
    await connectDb();
    const page: any = await Page.findOne({ bookId: params.id, pageNumber }).lean();
    if (!page?.imagePath) throw new HttpError(404, "Page image is not ready");

    // External URL redirect (http:// or https://) — safe, no basePath stripping issue.
    if (page.imagePath.startsWith("http://") || page.imagePath.startsWith("https://")) {
      return NextResponse.redirect(page.imagePath, { status: 302 });
    }

    // Local image stored as a /api/local-image or /proofreader/api/local-image URL.
    // DO NOT use NextResponse.redirect here — Next.js strips basePath from request.url,
    // so any redirect loses the /proofreader prefix and returns a 404 in the browser.
    // Instead, resolve the storage key and serve the bytes inline from disk.
    const localImagePattern = /\/api\/local-image(\?|$)/;
    if (localImagePattern.test(page.imagePath)) {
      const { storageRoot } = await import("@/server/storage.js");
      const { existsSync, promises: fsp } = await import("fs");
      const path = await import("path");

      const qIdx = page.imagePath.indexOf("?");
      const searchStr = qIdx >= 0 ? page.imagePath.slice(qIdx) : "";
      const id = new URLSearchParams(searchStr).get("id");
      if (!id || id.includes("..")) throw new HttpError(404, "Page image is not ready");

      const pathMod = path.default || path;
      const rootDir = pathMod.resolve(storageRoot());
      const targetPath = pathMod.resolve(rootDir, id);
      if (!targetPath.startsWith(rootDir + pathMod.sep)) throw new HttpError(404, "Page image is not ready");
      if (!existsSync(targetPath)) throw new HttpError(404, "Page image is not ready");

      const buffer = await fsp.readFile(targetPath);
      return new Response(buffer, {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" },
      });
    }

    // Absolute filesystem path fallback (legacy records written directly as disk paths).
    const { existsSync, promises: fsp } = await import("fs");
    if (!existsSync(page.imagePath)) throw new HttpError(404, "Page image is not ready");
    const buffer = await fsp.readFile(page.imagePath);
    return new Response(buffer, {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600" },
    });
  } catch (error: any) {
    if (error?.status !== 404) {
      console.error("Image route error:", error);
    }
    return apiError(error, "Unable to read page image");
  }
}
