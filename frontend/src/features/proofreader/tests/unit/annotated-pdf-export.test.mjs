import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import ts from "typescript";
import { PDFDocument, StandardFonts } from "pdf-lib";

const source = await fs.readFile(new URL("../../lib/annotated-pdf-export.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const code = outputText.replace(
  'import("pdf-lib")',
  `import(${JSON.stringify(new URL("../../../../../node_modules/pdf-lib/dist/pdf-lib.esm.js", import.meta.url).href)})`
);
const {
  assignNonOverlappingElbowLanes,
  buildAnnotatedPdf,
  buildExportPdfFilename,
  layoutRightPanelCards,
  resolveIssueCategory,
  wrapTextByFontWidth,
} = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);

test("annotated PDF prepends executive cover page, keeps 1:1 book height, and draws straight arrows when space allows", async () => {
  const src = await PDFDocument.create();
  const page = src.addPage([612, 792]);
  const font = await src.embedFont(StandardFonts.Helvetica);
  page.drawText("First letter and last letter sound : b", { x: 60, y: 420, size: 14, font });
  const srcBytes = await src.save();

  const { pdfBytes, pageMetrics } = await buildAnnotatedPdf({
    sourcePdfBytes: srcBytes,
    documentTitle: "Chapter 3 Phonics",
    classLevel: "Class 1",
    subject: "English",
    language: "english",
    issues: [
      {
        id: 1,
        page: 1,
        category: "Grammar",
        type: "punctuation",
        severity: "critical",
        originalText: "First letter and last letter sound : b",
        suggestedText: "First letter and last letter sound: b",
        explanation: "There should not be a space before the colon in headings and labels.",
        bbox: { x: 10, y: 44, w: 40, h: 3 },
        resolved: false,
        ignored: false,
      },
    ],
    customMarks: [],
  });

  assert.equal(pageMetrics.length, 1);
  assert.equal(pageMetrics[0].origW, 612);
  assert.equal(pageMetrics[0].origH, 792);
  assert.equal(pageMetrics[0].outH, 792, "Book page height must remain 100% full original height");
  assert.ok(
    pageMetrics[0].outW >= 612 + 290 && pageMetrics[0].outW <= 612 * 1.62,
    "Right margin must be spacious yet proportional so the main page never shrinks"
  );
  assert.equal(pageMetrics[0].columnCount, 1);
  assert.equal(pageMetrics[0].straightConnectors, 1, "Unobstructed connector must be a straight arrow with zero tilt");
  assert.equal(pageMetrics[0].elbowConnectors, 0);

  const outDoc = await PDFDocument.load(pdfBytes);
  // Page 1 = Clean Minimalist Cover Page, Page 2 = Annotated Book Page 1
  assert.equal(outDoc.getPageCount(), 2);
  const coverSize = outDoc.getPage(0).getSize();
  const bookOutSize = outDoc.getPage(1).getSize();
  assert.equal(Math.round(coverSize.width), Math.round(bookOutSize.width), "Cover page width must match book page width");
  assert.equal(Math.round(coverSize.height), Math.round(bookOutSize.height), "Cover page height must match book page height");
  assert.equal(Math.round(bookOutSize.height), 792);
  assert.equal(Math.round(bookOutSize.width), Math.round(pageMetrics[0].outW));
});

test("small-point PDFs fit 7 compact notes in a single fixed column matching Page 1 dimensions", async () => {
  const src = await PDFDocument.create();
  const page = src.addPage([300, 420]);
  const font = await src.embedFont(StandardFonts.Helvetica);
  page.drawText("Offer Letter", { x: 40, y: 360, size: 12, font });
  const srcBytes = await src.save();

  const { pdfBytes, pageMetrics } = await buildAnnotatedPdf({
    sourcePdfBytes: srcBytes,
    documentTitle: "aman_offer_letter",
    subject: "aman_offer_letter",
    issues: [
      {
        id: 1,
        page: 1,
        category: "Grammar",
        type: "grammar",
        severity: "low",
        originalText: "your acceptance of this offer at your earliest convenience.",
        suggestedText: "your acceptance of this offer at your earliest convenience.",
        explanation: "The sentence is grammatically correct, but it could be rephrased for clarity.",
        bbox: { x: 30, y: 80, w: 50, h: 4 },
        resolved: false,
        ignored: false,
      },
    ],
    customMarks: [
      { id: "m1", page: 1, type: "highlight", x: 10, y: 12, w: 40, h: 5, comment: "Check header layout spacing and logo margins across all copies." },
      { id: "m2", page: 1, type: "highlight", x: 10, y: 24, w: 35, h: 4, comment: "ugg" },
      { id: "m3", page: 1, type: "highlight", x: 15, y: 42, w: 45, h: 4, comment: "Verify role description capitalization" },
      { id: "m4", page: 1, type: "highlight", x: 25, y: 50, w: 30, h: 4, comment: "Confirm onboarding timeline" },
      { id: "m5", page: 1, type: "circle", x: 5, y: 60, w: 20, h: 10, comment: "Check section title bold weight" },
      { id: "m6", page: 1, type: "highlight", x: 10, y: 88, w: 30, h: 5, comment: "Signature alignment note" },
    ],
  });

  assert.equal(pageMetrics[0].origW, 300);
  assert.equal(pageMetrics[0].outH, 420);
  assert.equal(pageMetrics[0].extraBottomH, 0, "No bottom extension when right sidebar has space");
  assert.equal(pageMetrics[0].columnCount, 1, "Must NEVER widen into 2 horizontal columns");
  assert.equal(pageMetrics[0].continuationPages, 0);
  assert.equal(pageMetrics[0].straightConnectors + pageMetrics[0].elbowConnectors, 7, "All 7 items must have arrows");
  assert.ok(pageMetrics[0].outW < 300 * 1.65, "Right margin must scale down proportionally on narrow PDFs");

  const outDoc = await PDFDocument.load(pdfBytes);
  assert.equal(outDoc.getPageCount(), 2);
  const coverSize = outDoc.getPage(0).getSize();
  const bookOutSize = outDoc.getPage(1).getSize();
  assert.equal(Math.round(coverSize.width), Math.round(bookOutSize.width));
  assert.equal(Math.round(coverSize.height), 420);
  assert.equal(Math.round(bookOutSize.height), 420);
});

test("dense pages keep fixed Page 1 width, extend ONLY bottom height when sidebar is full, and connect every arrow without overlapping lanes", async () => {
  const src = await PDFDocument.create();
  src.addPage([595, 842]);
  const srcBytes = await src.save();

  const denseIssues = Array.from({ length: 18 }, (_, i) => ({
    id: i + 1,
    page: 1,
    category: "Grammar",
    type: i % 3 === 0 ? "spelling" : i % 3 === 1 ? "punctuation" : "grammar",
    severity: i % 3 === 0 ? "critical" : i % 3 === 1 ? "major" : "minor",
    originalText: `Mistyped editorial phrase number ${i + 1} with extra detail`,
    suggestedText: `Corrected editorial phrase number ${i + 1} with exact wording`,
    explanation: `Detailed pedagogical explanation for correction #${i + 1} ensuring clean multi-line wrapping inside the editorial margin.`,
    bbox: { x: 10, y: 5 + i * 4.5, w: 35, h: 2.5 },
    resolved: false,
    ignored: false,
  }));

  const { pdfBytes, pageMetrics } = await buildAnnotatedPdf({
    sourcePdfBytes: srcBytes,
    documentTitle: "Science Ch 4",
    issues: denseIssues,
  });

  assert.equal(pageMetrics[0].columnCount, 1, "Width must NEVER expand into 2 columns");
  assert.equal(pageMetrics[0].continuationPages, 0, "Must NOT split into arrow-less continuation pages");
  assert.ok(pageMetrics[0].extraBottomH > 0, "Only bottom height should extend once full right sidebar is filled");
  assert.equal(pageMetrics[0].outH, 842 + pageMetrics[0].extraBottomH);
  assert.equal(
    pageMetrics[0].straightConnectors + pageMetrics[0].elbowConnectors,
    18,
    "Every single issue on the page must have a connected arrow"
  );

  const outDoc = await PDFDocument.load(pdfBytes);
  assert.equal(outDoc.getPageCount(), 2, "Cover + single annotated page with bottom overflow extension");

  const coverSize = outDoc.getPage(0).getSize();
  const bookSize = outDoc.getPage(1).getSize();
  assert.equal(Math.round(bookSize.width), Math.round(coverSize.width), "Book page width must stay strictly fixed to Page 1");
  assert.equal(Math.round(bookSize.height), Math.round(842 + pageMetrics[0].extraBottomH));

  // Verify interval-graph lane allocator separates overlapping elbow verticals strictly inside [laneMinX, laneMaxX]
  const lanes = assignNonOverlappingElbowLanes(
    [
      { id: 1, yStart: 400, yEnd: 300 },
      { id: 2, yStart: 380, yEnd: 250 },
      { id: 3, yStart: 360, yEnd: 200 },
      { id: 4, yStart: 150, yEnd: 100 }, // non-overlapping with 1..3, can reuse a lane!
    ],
    600,
    614,
    3
  );
  assert.equal(lanes.laneCount, 3);
  const x1 = lanes.xById.get(1);
  const x2 = lanes.xById.get(2);
  const x3 = lanes.xById.get(3);
  assert.notEqual(x1, x2);
  assert.notEqual(x2, x3);
  assert.notEqual(x1, x3);
  for (const x of lanes.xById.values()) {
    assert.ok(x >= 600 && x <= 614, "All vertical elbow lanes must stay strictly inside corridor clear of arrowheads");
  }
});

test("category resolver, Proofread filename formatter, card layout, and glyph-width wrapper work accurately", async () => {
  assert.equal(resolveIssueCategory({ type: "punctuation", category: "Grammar" }).code, "PN");
  assert.equal(resolveIssueCategory({ type: "punctuation", category: "Grammar" }).label, "Punctuation");
  assert.equal(resolveIssueCategory({ type: "spelling", category: "Grammar" }).code, "SP");
  assert.equal(resolveIssueCategory({ type: "heading", category: "Structure" }).code, "ST");

  assert.equal(buildExportPdfFilename("Chapter 3 Phonics.pdf"), "Proofread_Chapter_3_Phonics.pdf");
  assert.equal(buildExportPdfFilename("proofread-annotated-GK B (1).pdf"), "Proofread_GK_B_1.pdf");

  const items = [
    { height: 80, desiredAnchorY: 700, anchorOffsetFromTop: 11 },
    { height: 80, desiredAnchorY: 695, anchorOffsetFromTop: 11 },
    { height: 80, desiredAnchorY: 690, anchorOffsetFromTop: 11 },
  ];
  const { columnCount, placements } = layoutRightPanelCards(items, 800, 20, 10);
  assert.equal(columnCount, 1);
  // First card aligns straight to its anchor!
  assert.equal(placements[0].topY - items[0].anchorOffsetFromTop, 700);
  for (let i = 1; i < placements.length; i++) {
    const prevBottom = placements[i - 1].topY - placements[i - 1].item.height;
    assert.ok(prevBottom >= placements[i].topY + 9.9, "Cards must not overlap vertically");
  }

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const lines = wrapTextByFontWidth(
    "According to editorial guidelines there should not be a space before a colon in headings.",
    font,
    8.5,
    180
  );
  assert.ok(lines.length >= 2);
  for (const line of lines) {
    assert.ok(font.widthOfTextAtSize(line, 8.5) <= 181);
  }
});
