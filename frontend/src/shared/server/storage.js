import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import os from "os";
import crypto from "crypto";
import { HttpError } from "./validation.js";
// Fully local storage provider
export const MAX_PDF_BYTES = 250 * 1024 * 1024;
export const MAX_PDF_PARTS = 64;
const downloadsInFlight = new Map();

export function validateUploadKey(objectKey) {
  if (typeof objectKey !== "string" || objectKey.length > 300 ||
      !/^proofreader_assets\/pdf_[A-Za-z0-9._-]+$/.test(objectKey) || objectKey.includes("..")) {
    throw new HttpError(400, "Invalid uploaded PDF key");
  }
  return objectKey;
}

export function validatePdfParts(value = 1) {
  const parts = Number(value);
  if (!Number.isSafeInteger(parts) || parts < 1 || parts > MAX_PDF_PARTS) {
    throw new HttpError(400, `PDF must have between 1 and ${MAX_PDF_PARTS} upload parts`);
  }
  return parts;
}

export function pdfObjectUrl(objectKey, partIndex = 0, pdfParts = 1) {
  validateUploadKey(objectKey);
  const parts = validatePdfParts(pdfParts);
  if (!Number.isSafeInteger(partIndex) || partIndex < 0 || partIndex >= parts) {
    throw new HttpError(400, "Invalid PDF upload part index");
  }
  const partKey = parts > 1 ? `${objectKey}.part${partIndex}` : objectKey;
  return `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/local-storage/${encodeURIComponent(partKey)}`;
}

/**
 * Root directory for local temporary files during processing.
 * On Vercel only /tmp is writable; on a persistent server we use .data/uploads.
 */
export function storageRoot() {
  const custom = process.env.PROOFREADER_STORAGE_DIR || process.env.PROOFDESK_STORAGE_DIR;
  let root;
  if (custom) {
    if (path.isAbsolute(custom)) {
      root = custom;
    } else {
      const cwdTarget = path.resolve(process.cwd(), custom);
      const frontendTarget = path.resolve(process.cwd(), "frontend", custom);
      const parentFrontendTarget = path.resolve(process.cwd(), "..", "frontend", custom);
      if (fs.existsSync(frontendTarget)) {
        root = frontendTarget;
      } else if (fs.existsSync(cwdTarget)) {
        root = cwdTarget;
      } else if (fs.existsSync(parentFrontendTarget)) {
        root = parentFrontendTarget;
      } else {
        root = cwdTarget;
      }
    }
  } else {
    // VERCEL env var is automatically set to "1" in all Vercel deployments.
    if (process.env.VERCEL) {
      root = os.tmpdir();
    } else if (fs.existsSync(path.resolve(process.cwd(), "frontend/.data/uploads"))) {
      root = path.resolve(process.cwd(), "frontend/.data/uploads");
    } else if (fs.existsSync(path.resolve(process.cwd(), ".data/uploads"))) {
      root = path.resolve(process.cwd(), ".data/uploads");
    } else {
      root = path.resolve(process.cwd(), ".data", "uploads");
    }
  }
  process.env.UPLOADS_DIR = root;
  try {
    if (!fs.existsSync(root)) fs.mkdirSync(root, { recursive: true });
  } catch {}
  maybeScheduleStagingCleanup();
  return root;
}

export function safePdfName(name = "document.pdf") {
  const base = path.basename(String(name)).replace(/[^a-zA-Z0-9._-]/g, "_").slice(-140) || "document.pdf";
  return base.toLowerCase().endsWith(".pdf") ? base : `${base}.pdf`;
}

export function bookPdfPath(bookId, originalName) {
  const safeName = safePdfName(originalName);
  const primary = path.join(storageRoot(), String(bookId), safeName);
  if (fs.existsSync(primary)) return primary;

  // Defensive fallback lookup across common locations
  const fallbacks = [
    path.resolve(process.cwd(), "frontend", ".data", "uploads", String(bookId), safeName),
    path.resolve(process.cwd(), ".data", "uploads", String(bookId), safeName),
    path.resolve(process.cwd(), "..", "frontend", ".data", "uploads", String(bookId), safeName),
    path.resolve(process.cwd(), "..", ".data", "uploads", String(bookId), safeName),
  ];
  for (const candidate of fallbacks) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return primary;
}

/**
 * Returns a writable temp path for the PDF during a single processing invocation.
 * Uses /tmp so it works on both Vercel and persistent servers.
 */
export function tempPdfPath(bookId) {
  const p1 = path.join(os.tmpdir(), `proofreader_${bookId}.pdf`);
  if (fs.existsSync(p1)) return p1;
  const p2 = path.join(os.tmpdir(), `proofdesk_${bookId}.pdf`);
  if (fs.existsSync(p2)) return p2;
  return p1;
}

/**
 * Reassemble uploaded PDF parts to local destination file for processing.
 * objectKey = "proofreader_assets/pdf_UUID_name"
 */
export async function downloadPdfObject(objectKey, pdfParts, destination) {
  validateUploadKey(objectKey);
  const parts = validatePdfParts(pdfParts ?? 1);
  const cacheKey = `${path.resolve(destination)}:${objectKey}:${parts}`;
  if (downloadsInFlight.has(cacheKey)) return downloadsInFlight.get(cacheKey);
  const pending = downloadPdfToFile(objectKey, parts, destination);
  downloadsInFlight.set(cacheKey, pending);
  try {
    await pending;
  } finally {
    downloadsInFlight.delete(cacheKey);
  }
}

async function downloadPdfToFile(objectKey, parts, destination) {
  await fsp.mkdir(path.dirname(destination), { recursive: true });
  const staging = `${destination}.${crypto.randomUUID()}.download`;
  let handle;
  try {
    handle = await fsp.open(staging, "wx+", 0o600);
    const storageDir = storageRoot();
    for (let i = 0; i < parts; i += 1) {
      const partKey = parts > 1 ? `${objectKey}.part${i}` : objectKey;
      const partPath = path.join(storageDir, partKey);
      const buffer = await fsp.readFile(partPath);
      await handle.write(buffer, 0, buffer.length, null);
    }
    const magic = Buffer.alloc(5);
    await handle.read(magic, 0, 5, 0);
    if (magic.toString("ascii") !== "%PDF-") throw new HttpError(400, "Uploaded file is not a valid PDF");
    await handle.close();
    handle = null;
    await fsp.rename(staging, destination);
  } finally {
    await handle?.close().catch(() => {});
    await fsp.unlink(staging).catch(() => {});
  }
}

/**
 * Upload a rendered JPEG page image buffer locally.
 * Returns the public url for permanent storage in MongoDB.
 */
export async function uploadPageImage(jpegBuffer, bookId, pageNumber) {
  const publicId = `page-${pageNumber}.jpg`;
  const storageDir = storageRoot();
  const targetPath = path.join(storageDir, String(bookId), publicId);
  await fsp.mkdir(path.dirname(targetPath), { recursive: true });
  await fsp.writeFile(targetPath, jpegBuffer);
  return `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/local-image?id=${encodeURIComponent(String(bookId) + "/" + publicId)}`;
}

export async function deletePageImage(bookId, pageNumber, signal) {
  const publicId = `page-${pageNumber}.jpg`;
  const targetPath = path.join(storageRoot(), String(bookId), publicId);
  await fsp.unlink(targetPath).catch(() => {});
}

export async function deleteAllPageImages(bookId, pageCount) {
  if (!Number.isSafeInteger(pageCount) || pageCount <= 0) return;
  for (let i = 1; i <= pageCount; i += 1) {
    await deletePageImage(bookId, i);
  }
  // Recursively clean up the directory
  const dirPath = path.join(storageRoot(), String(bookId));
  await fsp.rm(dirPath, { recursive: true, force: true }).catch(() => {});
}

/**
 * Permanently and safely deletes all stored assets for a book:
 * - Its local directory in storageRoot containing PDF, page images, and chapter memory JSONs
 * - Any stray legacy PDF file outside storageRoot (e.g. /tmp)
 * - Temporary processing PDF file
 */
export async function deleteBookStorage(bookId, filePath) {
  const safeId = String(bookId).replace(/[^a-f0-9]/gi, "");
  if (!safeId || safeId.length !== 24) return;

  const storageDir = storageRoot();
  const bookDir = path.resolve(storageDir, safeId);

  // Security guard: ensure bookDir is strictly within storageDir
  if (bookDir.startsWith(path.resolve(storageDir))) {
    await fsp.rm(bookDir, { recursive: true, force: true }).catch(() => {});
  }

  // If filePath was stored elsewhere (e.g. legacy /tmp path), delete that specific file too
  if (filePath && typeof filePath === "string" && filePath !== "pending") {
    const resolvedPath = path.resolve(filePath);
    if (resolvedPath !== path.resolve("/") && resolvedPath.endsWith(".pdf")) {
      await fsp.unlink(resolvedPath).catch(() => {});
    }
  }

  // Clean up any temp PDF in os.tmpdir
  const tmpPdf = tempPdfPath(safeId);
  await fsp.unlink(tmpPdf).catch(() => {});
}

export async function deleteUploadObject(objectKey, pdfParts) {
  let parts;
  try {
    validateUploadKey(objectKey);
    parts = validatePdfParts(pdfParts ?? 1);
  } catch {
    return;
  }
  const storageDir = storageRoot();
  for (let i = 0; i < parts; i++) {
    const partKey = parts > 1 ? `${objectKey}.part${i}` : objectKey;
    const targetPath = path.join(storageDir, partKey);
    await fsp.unlink(targetPath).catch(() => {});
  }
}

let lastCleanup = 0;
function maybeScheduleStagingCleanup() {
  const now = Date.now();
  if (now - lastCleanup > 3600 * 1000) {
    lastCleanup = now;
    setTimeout(() => { void cleanStagedUploads(); }, 2000);
  }
}

/**
 * Clean up staging upload chunks in proofreader_assets that are older than maxAgeMs
 * (default: 2 hours). This prevents stranded partial/abandoned uploads from leaking storage.
 */
export async function cleanStagedUploads(maxAgeMs = 2 * 60 * 60 * 1000) {
  try {
    const assetsDir = path.join(storageRoot(), "proofreader_assets");
    const entries = await fsp.readdir(assetsDir, { withFileTypes: true }).catch(() => []);
    const now = Date.now();
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const filePath = path.join(assetsDir, entry.name);
      const stat = await fsp.stat(filePath).catch(() => null);
      if (stat && now - stat.mtimeMs > maxAgeMs) {
        await fsp.unlink(filePath).catch(() => {});
      }
    }
  } catch {}
}

/**
 * Remove half-written `<book>/<file>.pdf.<uuid>.download` staging files left by
 * a crash or power loss. Files younger than 10 minutes may belong to a live
 * download in another container and are left alone.
 */
export async function cleanOrphanStagingFiles(minAgeMs = 10 * 60 * 1000) {
  try {
    const root = storageRoot();
    const now = Date.now();
    const dirs = [root];
    for (const entry of await fsp.readdir(root, { withFileTypes: true }).catch(() => [])) {
      if (entry.isDirectory()) dirs.push(path.join(root, entry.name));
    }
    for (const dir of dirs) {
      for (const entry of await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        if (!entry.isFile() || !entry.name.endsWith(".download")) continue;
        const filePath = path.join(dir, entry.name);
        const stat = await fsp.stat(filePath).catch(() => null);
        if (stat && now - stat.mtimeMs > minAgeMs) await fsp.unlink(filePath).catch(() => {});
      }
    }
    await cleanStagedUploads();
  } catch {}
}

let cachedUsageBytes = 0;
let lastUsageCheck = 0;

export async function getDirectorySize(dirPath) {
  let total = 0;
  try {
    const entries = await fsp.readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += await getDirectorySize(fullPath);
      } else if (entry.isFile()) {
        const stat = await fsp.stat(fullPath).catch(() => null);
        if (stat) total += stat.size;
      }
    }
  } catch {}
  return total;
}

/**
 * Returns current storage usage and bounded quota (default: 40 GB, bounded between 10 GB and 200 GB).
 */
export async function getStorageQuotaInfo() {
  const maxGb = Math.max(10, Math.min(200, Number(process.env.MAX_STORAGE_GB || 40)));
  const maxBytes = maxGb * 1024 * 1024 * 1024;
  const now = Date.now();
  if (now - lastUsageCheck > 30000) {
    cachedUsageBytes = await getDirectorySize(storageRoot());
    lastUsageCheck = now;
  }
  const usedGb = (cachedUsageBytes / (1024 * 1024 * 1024)).toFixed(2);
  const percentUsed = Math.min(100, Math.round((cachedUsageBytes / maxBytes) * 100));
  return {
    maxGb,
    maxBytes,
    usedBytes: cachedUsageBytes,
    usedGb: Number(usedGb),
    percentUsed,
    isFull: cachedUsageBytes >= maxBytes,
    isWarning: percentUsed >= 85,
  };
}

/**
 * Ensures sufficient bounded storage is available before accepting new files.
 */
export async function assertStorageQuotaAvailable(incomingBytes = 0) {
  const quota = await getStorageQuotaInfo();
  if (quota.usedBytes + incomingBytes >= quota.maxBytes) {
    throw new HttpError(
      507,
      `Storage limit reached (${quota.usedGb} GB / ${quota.maxGb} GB). Out of storage space: please delete older completed documents from the dashboard before uploading new files.`
    );
  }
  return quota;
}

