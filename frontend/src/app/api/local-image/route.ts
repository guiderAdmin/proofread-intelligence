import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { storageRoot } from "@shared/server/storage.js";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    if (!id || id.includes("..")) return new NextResponse("Not found", { status: 404 });
    const rootDir = path.resolve(storageRoot());
    let targetPath = path.resolve(rootDir, id);
    if (!targetPath.startsWith(rootDir) || !(await fs.stat(targetPath).then(() => true).catch(() => false))) {
      const candidates = [
        path.resolve(process.cwd(), "frontend", ".data", "uploads", id),
        path.resolve(process.cwd(), ".data", "uploads", id),
        path.resolve(process.cwd(), "..", "frontend", ".data", "uploads", id),
      ];
      let found = false;
      for (const c of candidates) {
        if (await fs.stat(c).then(() => true).catch(() => false)) {
          targetPath = c;
          found = true;
          break;
        }
      }
      if (!found) return new NextResponse("Not found", { status: 404 });
    }
    const buffer = await fs.readFile(targetPath);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=86400, immutable"
      },
    });
  } catch (error) {
    return new NextResponse("Not found", { status: 404 });
  }
}
