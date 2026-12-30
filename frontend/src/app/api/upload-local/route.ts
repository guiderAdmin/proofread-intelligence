import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { assertSameOrigin, apiError, HttpError } from "@shared/server/http.js";
import { storageRoot, validateUploadKey } from "@shared/server/storage.js";

export const runtime = "nodejs";

// The browser sends 10 MB chunks; allow headroom for multipart overhead.
const MAX_CHUNK_BYTES = 12 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const formData = await request.formData();
    const file = formData.get("file");
    const publicId = validateUploadKey(formData.get("public_id"));
    if (!(file instanceof Blob) || file.size === 0) throw new HttpError(400, "Missing upload chunk");
    if (file.size > MAX_CHUNK_BYTES) throw new HttpError(413, "Upload chunk is too large");

    const storageDir = path.resolve(storageRoot());
    const targetPath = path.resolve(storageDir, publicId);
    if (!targetPath.startsWith(storageDir + path.sep)) throw new HttpError(400, "Invalid upload path");

    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    // Write to a temp name then rename so a crash never leaves a truncated part.
    const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tempPath, Buffer.from(await file.arrayBuffer()));
    await fs.rename(tempPath, targetPath);

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiError(error, "Unable to store the PDF upload");
  }
}
