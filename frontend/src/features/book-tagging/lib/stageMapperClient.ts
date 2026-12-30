import type { ActivityAuditItem, ActivityBoundingBox, EducationalStage } from "../types";
import { findTextMatches, textContentWords, tokenizeForLocation } from "@shared/lib/text-geometry.js";

export const CLIENT_STAGE_OPTIONS: EducationalStage[] = [
  "Foundational",
  "Preparatory",
  "Middle",
];

export const CLIENT_STAGE_SUBJECT_MAP: Record<EducationalStage, string[]> = {
  Foundational: ["All Subjects (Integrated)"],
  Preparatory: [
    "English",
    "Hindi",
    "Mathematics",
    "Environmental Studies (EVS)",
    "Social Studies (SST)",
    "Science",
    "Art Education",
    "CT and AI",
  ],
  Middle: [
    "Science",
    "Mathematics",
    "English",
    "Hindi",
    "Social Studies (SST)",
    "Sanskrit",
    "Art Education",
    "CT and AI",
  ],
};

export function inferNcfFromClassAndSubject(classLevel = "", subject = ""): {
  applicable: boolean;
  stage: EducationalStage | "";
  subject: string;
} {
  const raw = classLevel.trim().toLowerCase();
  let stage: EducationalStage | "" = "";

  if (/^(nursery|lkg|ukg|kg|balvatika|pre[- ]?primary|class\s*[12]\b|grade\s*[12]\b)/i.test(raw)) {
    stage = "Foundational";
  } else if (/^(class\s*[345]\b|grade\s*[345]\b)/i.test(raw)) {
    stage = "Preparatory";
  } else if (/^(class\s*[678]\b|grade\s*[678]\b)/i.test(raw)) {
    stage = "Middle";
  }

  if (!stage) {
    return { applicable: false, stage: "", subject: "" };
  }

  const available = CLIENT_STAGE_SUBJECT_MAP[stage];
  if (stage === "Foundational") {
    return { applicable: true, stage, subject: available[0] };
  }

  const lower = subject.trim().toLowerCase();
  const exact = available.find((s) => s.toLowerCase() === lower);
  if (exact) return { applicable: true, stage, subject: exact };

  const matchers: Array<[RegExp, string]> = [
    [/\b(math|maths|mathematics)\b|गणित/i, "Mathematics"],
    [/\b(sci|science)\b|विज्ञान/i, "Science"],
    [/\b(eng|english)\b|अंग्रेजी/i, "English"],
    [/\b(hin|hindi)\b|हिंदी|हिन्दी/i, "Hindi"],
    [/\b(san|sanskrit)\b|संस्कृत/i, "Sanskrit"],
    [/\b(evs|environmental)\b|पर्यावरण/i, stage === "Preparatory" ? "Environmental Studies (EVS)" : "Science"],
    [/\b(sst|social\s*studies|social\s*science|history|geography|civics)\b|सामाजिक/i, "Social Studies (SST)"],
    [/\b(art|arts|drawing|craft)\b|कला/i, "Art Education"],
    [/\b(ct|ai|computer|coding|ict|computational|scratch)\b/i, "CT and AI"],
  ];

  for (const [re, target] of matchers) {
    if (re.test(lower) && available.includes(target)) {
      return { applicable: true, stage, subject: target };
    }
  }

  return { applicable: true, stage, subject: available[0] };
}

export async function extractDocumentClientSide(
  file: File,
  onProgress?: (pct: number) => void
): Promise<{ filename: string; pageCount: number; structuredMarkdown: string }> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith(".md") || lower.endsWith(".txt")) {
    onProgress?.(50);
    const text = await file.text();
    onProgress?.(100);
    const hasPageHeaders = /^##\s+Page\s+\d+/im.test(text);
    const pageCount = hasPageHeaders
      ? Math.max(1, (text.match(/^##\s+Page\s+\d+/gim) || []).length)
      : 1;
    const structuredMarkdown = hasPageHeaders ? text : `## Page 1\n${text}`;
    return { filename: file.name, pageCount, structuredMarkdown };
  }

  if (!lower.endsWith(".pdf")) {
    throw new Error("Please choose a PDF, Markdown (.md), or Text (.txt) file.");
  }

  onProgress?.(15);
  const { pdfjs } = await import("react-pdf");
  if (typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc =
      (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/pdf.worker.min.js";
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;

  const pageChunks: string[] = [];
  for (let i = 1; i <= totalPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine: string[] = [];
    let lastY: number | null = null;

    for (const rawItem of content.items as any[]) {
      if (!("str" in rawItem)) continue;
      const str = String(rawItem.str || "");
      const y = Array.isArray(rawItem.transform) ? Number(rawItem.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        const joined = currentLine.join(" ").replace(/\s+/g, " ").trim();
        if (joined) lines.push(joined);
        currentLine = [];
      }
      if (str.trim()) {
        currentLine.push(str);
      }
      if (y !== null) lastY = y;
      if (rawItem.hasEOL) {
        const joined = currentLine.join(" ").replace(/\s+/g, " ").trim();
        if (joined) lines.push(joined);
        currentLine = [];
        lastY = null;
      }
    }
    const leftover = currentLine.join(" ").replace(/\s+/g, " ").trim();
    if (leftover) lines.push(leftover);

    pageChunks.push(`## Page ${i}\n${lines.join("\n")}`);
    onProgress?.(15 + Math.round((i / totalPages) * 85));
  }

  return {
    filename: file.name,
    pageCount: totalPages,
    structuredMarkdown: pageChunks.join("\n\n"),
  };
}

export async function renderPdfPageImagesClientSide(
  pdfSource: string | { data: Uint8Array } | null,
  pageNumbers: number[],
  options?: { maxSide?: number; quality?: number }
): Promise<Array<{ pageNumber: number; base64: string; mimeType: "image/jpeg" }>> {
  if (typeof window === "undefined" || !pdfSource || !Array.isArray(pageNumbers) || pageNumbers.length === 0) {
    return [];
  }

  let pdf: any = null;
  try {
    const { pdfjs } = await import("react-pdf");
    pdfjs.GlobalWorkerOptions.workerSrc =
      (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/pdf.worker.min.js";

    const docInput =
      typeof pdfSource === "string"
        ? pdfSource
        : { data: new Uint8Array(pdfSource.data.slice(0)) };
    pdf = await pdfjs.getDocument(docInput).promise;

    const maxSide = Math.max(480, Math.min(1600, options?.maxSide ?? 1100));
    const quality = Math.max(0.4, Math.min(0.92, options?.quality ?? 0.72));
    const results: Array<{ pageNumber: number; base64: string; mimeType: "image/jpeg" }> = [];

    for (const rawNum of pageNumbers.slice(0, 5)) {
      const pageNumber = Number(rawNum);
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdf.numPages) continue;

      let page: any = null;
      const canvas = document.createElement("canvas");
      try {
        page = await pdf.getPage(pageNumber);
        const base = page.getViewport({ scale: 1 });
        const fitScale = Math.min(2, maxSide / Math.max(base.width, base.height, 1));
        const viewport = page.getViewport({ scale: fitScale });
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));

        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
        if (base64 && base64.length <= 1_450_000) {
          results.push({ pageNumber, base64, mimeType: "image/jpeg" });
        }
      } catch {
        // skip unreadable page
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page?.cleanup?.();
      }
    }

    return results;
  } catch {
    return [];
  } finally {
    await pdf?.destroy?.().catch(() => {});
  }
}

export async function computeFallbackActivityBoxes(
  pdfPage: any,
  pageActivities: ActivityAuditItem[]
): Promise<Record<string, ActivityBoundingBox>> {
  const boxes: Record<string, ActivityBoundingBox> = {};
  if (!pdfPage || typeof pdfPage.getTextContent !== "function" || !Array.isArray(pageActivities)) {
    return boxes;
  }
  const needingBox = pageActivities.filter((a) => !a.box);
  if (needingBox.length === 0) return boxes;

  try {
    const vp = pdfPage.getViewport({ scale: 1 });
    const tc = await pdfPage.getTextContent();
    const ctx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
    const measureText = (value: string, style: { fontFamily?: string }) => {
      if (!ctx) return NaN;
      ctx.font = `100px ${style?.fontFamily || "sans-serif"}`;
      return ctx.measureText(value).width;
    };

    const words = textContentWords(tc, vp, measureText);
    if (!words.length) return boxes;

    for (const act of needingBox) {
      const collected: Array<{ xmin: number; ymin: number; xmax: number; ymax: number }> = [];
      const fullText = String(act.rawTaskText || act.sourceExcerpt || "").trim();
      const tokens = tokenizeForLocation(fullText);

      if (act.sourceExcerpt) {
        const hits = findTextMatches(words, act.sourceExcerpt, { allowFuzzy: true });
        if (hits.length > 0) collected.push(hits[0].box);
      }

      let anchorY: number | null = collected[0]?.ymin ?? null;
      if (tokens.length >= 4) {
        const headHits = findTextMatches(words, tokens.slice(0, Math.min(5, tokens.length)).join(" "), {
          allowFuzzy: true,
        });
        if (headHits.length > 0) {
          collected.push(headHits[0].box);
          anchorY = headHits[0].box.ymin;
        }
        if (tokens.length >= 9) {
          const tailHits = findTextMatches(words, tokens.slice(-5).join(" "), { allowFuzzy: true });
          const tailHit =
            anchorY !== null
              ? tailHits.find((m) => Math.abs(m.box.ymin - anchorY!) <= 600)
              : tailHits[0];
          if (tailHit) collected.push(tailHit.box);
        }
      }

      const filtered =
        anchorY !== null ? collected.filter((b) => Math.abs(b.ymin - anchorY!) <= 600) : collected;
      if (filtered.length === 0) continue;

      const ymin = Math.round(Math.max(0, Math.min(...filtered.map((b) => b.ymin)) - 8));
      const xmin = Math.round(Math.max(0, Math.min(...filtered.map((b) => b.xmin)) - 12));
      const ymax = Math.round(Math.min(1000, Math.max(...filtered.map((b) => b.ymax)) + 10));
      const xmax = Math.round(Math.min(1000, Math.max(...filtered.map((b) => b.xmax)) + 12));

      if (ymax - ymin >= 6 && xmax - xmin >= 12 && !(xmax - xmin >= 920 && ymax - ymin >= 920)) {
        boxes[act.id] = { ymin, xmin, ymax, xmax };
      }
    }
  } catch {
    // Non-fatal fallback locator failure
  }

  return boxes;
}

const PDF_CACHE_PREFIX = "book_tagging_pdf_";

export async function cacheTaggingPdf(sessionId: string, buffer: ArrayBuffer): Promise<void> {
  if (typeof window === "undefined" || !sessionId) return;
  try {
    const { set } = await import("idb-keyval");
    await set(`${PDF_CACHE_PREFIX}${sessionId}`, buffer);
  } catch {
    // non-fatal cache error
  }
}

export async function getCachedTaggingPdf(sessionId: string): Promise<ArrayBuffer | null> {
  if (typeof window === "undefined" || !sessionId) return null;
  try {
    const { get } = await import("idb-keyval");
    const data = await get(`${PDF_CACHE_PREFIX}${sessionId}`);
    return data instanceof ArrayBuffer ? data : null;
  } catch {
    return null;
  }
}
