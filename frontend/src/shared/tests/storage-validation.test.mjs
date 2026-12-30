import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import {
  downloadPdfObject, deleteUploadObject, MAX_PDF_BYTES, pdfObjectUrl, uploadPageImage, validatePdfParts, validateUploadKey,
} from "../server/storage.js";
import {
  HttpError, pdfContentDisposition, readJsonBody, validateBookId, validateCustomMarks, validatePageNumber,
} from "../server/validation.js";

async function setupLocalStorageFixture(t) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), "proofreader-storage-test-"));
  const assetsDir = path.join(folder, "proofreader_assets");
  await fs.mkdir(assetsDir, { recursive: true });

  const prevStorage = process.env.PROOFREADER_STORAGE_DIR;
  process.env.PROOFREADER_STORAGE_DIR = folder;

  t.after(async () => {
    if (prevStorage === undefined) delete process.env.PROOFREADER_STORAGE_DIR;
    else process.env.PROOFREADER_STORAGE_DIR = prevStorage;
    await fs.rm(folder, { recursive: true, force: true }).catch(() => {});
  });

  return { folder, assetsDir, destination: path.join(folder, "output.pdf") };
}

test("downloadPdfObject concatenates uploaded local PDF parts into destination", async (t) => {
  const { assetsDir, destination } = await setupLocalStorageFixture(t);
  const part0 = path.join(assetsDir, "pdf_test_doc.part0");
  const part1 = path.join(assetsDir, "pdf_test_doc.part1");

  await fs.writeFile(part0, Buffer.from("%PDF-header-part-"));
  await fs.writeFile(part1, Buffer.from("body-trailer"));

  await downloadPdfObject("proofreader_assets/pdf_test_doc", 2, destination);

  const result = await fs.readFile(destination, "utf8");
  assert.equal(result, "%PDF-header-part-body-trailer");
});

test("downloadPdfObject rejects files with invalid PDF magic bytes", async (t) => {
  const { assetsDir, destination } = await setupLocalStorageFixture(t);
  const single = path.join(assetsDir, "pdf_invalid_doc");
  await fs.writeFile(single, Buffer.from("NOT_A_PDF_DOCUMENT"));

  await assert.rejects(
    downloadPdfObject("proofreader_assets/pdf_invalid_doc", 1, destination),
    { status: 400 }
  );
});

test("uploadPageImage saves JPEG buffer to disk and returns local URL", async (t) => {
  const { folder } = await setupLocalStorageFixture(t);
  const jpegBuffer = Buffer.from("fake-jpeg-binary-data");

  const imageUrl = await uploadPageImage(jpegBuffer, "0123456789abcdef01234567", 1);
  assert.ok(imageUrl.includes("/api/local-image?id=0123456789abcdef01234567%2Fpage-1.jpg"));

  const savedPath = path.join(folder, "0123456789abcdef01234567", "page-1.jpg");
  const content = await fs.readFile(savedPath);
  assert.deepEqual(content, jpegBuffer);
});

test("deleteUploadObject deletes all parts of an uploaded PDF key", async (t) => {
  const { assetsDir } = await setupLocalStorageFixture(t);
  const part0 = path.join(assetsDir, "pdf_cleanup.part0");
  const part1 = path.join(assetsDir, "pdf_cleanup.part1");

  await fs.writeFile(part0, "part0");
  await fs.writeFile(part1, "part1");

  await deleteUploadObject("proofreader_assets/pdf_cleanup", 2);

  await assert.rejects(fs.access(part0));
  await assert.rejects(fs.access(part1));
});

test("route and upload inputs reject malformed ids, pages, keys and part counts", () => {
  assert.equal(validateBookId("0123456789abcdef01234567"), "0123456789abcdef01234567");
  assert.equal(validatePageNumber("4"), 4);
  for (const value of ["", "abc", null, "g".repeat(24)]) assert.throws(() => validateBookId(value), { status: 400 });
  for (const value of [0, -1, 1.2, NaN, Infinity, "abc"]) assert.throws(() => validatePageNumber(value), { status: 400 });
  for (const value of [0, -1, 1.5, Infinity, 65]) assert.throws(() => validatePdfParts(value), { status: 400 });
  for (const value of ["/etc/file", "proofreader_assets/pdf_../file", "proofreader_assets/pdf_x?foo=bar", "other/file", null]) {
    assert.throws(() => validateUploadKey(value), { status: 400 });
  }
  assert.throws(() => pdfObjectUrl("proofreader_assets/pdf_valid", 2, 2), { status: 400 });
  assert.ok(pdfObjectUrl("proofreader_assets/pdf_valid", 0, 1).includes("/api/local-storage/"));
});

test("custom mark normalization bounds coordinates, text and types", () => {
  const valid = validateCustomMarks([
    { id: "m1", page: 1, x: 10, y: 20, w: 30, h: 40, comment: "Correction", type: "square" },
  ]);
  assert.equal(valid.length, 1);
  assert.equal(valid[0].id, "m1");
  assert.equal(valid[0].type, "square");

  assert.throws(() => validateCustomMarks([{ id: "m2", page: 1, x: -5, y: 10, w: 10, h: 10, type: "square", comment: "" }], 10), { status: 400 });
  assert.throws(() => validateCustomMarks([{ id: "m3", page: 1, x: 10, y: 10, w: 95, h: 5, type: "square", comment: "" }], 10), { status: 400 });
  assert.throws(() => validateCustomMarks([{ id: "m4", page: 11, x: 10, y: 10, w: 10, h: 10, type: "square", comment: "" }], 10), { status: 400 });
});

test("content disposition header protects filenames and quotes properly", () => {
  assert.equal(pdfContentDisposition("sample.pdf"), "inline; filename=\"sample.pdf\"; filename*=UTF-8''sample.pdf");
  assert.ok(pdfContentDisposition("my report (1).pdf").includes("filename="));
});
