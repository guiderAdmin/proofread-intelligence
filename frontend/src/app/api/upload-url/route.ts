import { randomUUID, createHash } from "crypto";
import { NextResponse } from "next/server";
import { assertSameOrigin, apiError, HttpError, readJsonBody } from "@shared/server/http.js";
import { safePdfName, MAX_PDF_BYTES, MAX_PDF_PARTS, assertStorageQuotaAvailable } from "@shared/server/storage.js";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { filename, contentType, fileSize, partIndex, baseId } = await readJsonBody(request);
    if (typeof filename !== "string" || !filename.toLowerCase().endsWith(".pdf")) {
      throw new HttpError(400, "A PDF filename is required");
    }
    if (contentType && contentType !== "application/pdf") {
      throw new HttpError(400, "Only PDF uploads are allowed");
    }
    if (!Number.isSafeInteger(fileSize) || fileSize <= 0) {
      throw new HttpError(400, "A positive PDF upload size is required");
    }
    if (fileSize > MAX_PDF_BYTES) {
      throw new HttpError(413, "PDF exceeds the 250 MB limit");
    }
    if (partIndex === undefined || partIndex === 0) {
      await assertStorageQuotaAvailable(fileSize);
    }
    if (baseId !== undefined && (typeof baseId !== "string" || !/^[A-Za-z\d_-]{1,80}$/.test(baseId))) {
      throw new HttpError(400, "Invalid upload identity");
    }
    if (partIndex !== undefined && (!Number.isSafeInteger(partIndex) || partIndex < 0 || partIndex >= MAX_PDF_PARTS)) {
      throw new HttpError(400, "Invalid upload part index");
    }

    const uuid = baseId || randomUUID();
    let publicId = `proofreader_assets/pdf_${uuid}_${safePdfName(filename).replace(/\.pdf$/i, '')}`;
    if (partIndex !== undefined) {
      publicId += `.part${partIndex}`;
    }
    const timestamp = Math.round(new Date().getTime() / 1000);
    
    // Never derive this from request.url: Next.js strips basePath from it, which
    // produced "/api/upload-local" (404) behind /proofreader in production.
    const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
    const uploadUrl = `${basePath}/api/upload-local`;

    return NextResponse.json({ 
      uploadUrl,
      signature: "local", 
      timestamp,
      apiKey: "local",
      publicId,
      objectKey: publicId
    });
  } catch (error) {
    return apiError(error, "Unable to prepare the PDF upload");
  }
}
