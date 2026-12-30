import type { ProofreaderIssue, CustomMark } from "../types/proofreader";

export interface CategoryMeta {
  key: string;
  label: string;
  code: string;
  accent: [number, number, number];
  accentHex: string;
  softBg: [number, number, number];
  softBgHex: string;
  pillTextHex: string;
}

export interface ExportAnnotation {
  index: number;
  badgeCode: string;
  pageNum: number;
  bbox: { x: number; y: number; w: number; h: number } | null;
  categoryKey: string;
  category: string;
  categoryMeta: CategoryMeta;
  severity: "critical" | "major" | "minor" | "manual";
  foundText: string;
  fixText: string;
  whyText: string;
  markType: "ai" | "circle" | "square" | "highlight";
  resolved: boolean;
}

export interface PageExportMetrics {
  origW: number;
  origH: number;
  outW: number;
  outH: number;
  extraBottomH: number;
  columnCount: number;
  cardCount: number;
  overflowCardCount: number;
  continuationPages: number;
  densityScale: number;
  straightConnectors: number;
  elbowConnectors: number;
  elbowLaneCount: number;
}

export interface BuildAnnotatedPdfOptions {
  sourcePdfBytes?: Uint8Array | ArrayBuffer | null;
  issues: ProofreaderIssue[];
  customMarks?: CustomMark[];
  totalPagesHint?: number;
  documentTitle?: string;
  classLevel?: string;
  subject?: string;
  language?: string;
}

const NON_ASCII_RE = /[^\x20-\x7E\r\n\t]/;

const CATEGORY_CATALOG: Record<string, CategoryMeta> = {
  spelling: {
    key: "spelling",
    label: "Spelling",
    code: "SP",
    accent: [0.82, 0.17, 0.2],
    accentHex: "#D12B33",
    softBg: [0.996, 0.955, 0.958],
    softBgHex: "#FEF4F5",
    pillTextHex: "#B91C1C",
  },
  grammar: {
    key: "grammar",
    label: "Grammar",
    code: "GR",
    accent: [0.85, 0.36, 0.16],
    accentHex: "#D85B2A",
    softBg: [1.0, 0.968, 0.945],
    softBgHex: "#FFF7F1",
    pillTextHex: "#C2410C",
  },
  punctuation: {
    key: "punctuation",
    label: "Punctuation",
    code: "PN",
    accent: [0.43, 0.25, 0.84],
    accentHex: "#6E40D6",
    softBg: [0.965, 0.95, 1.0],
    softBgHex: "#F6F2FF",
    pillTextHex: "#5B21B6",
  },
  wording: {
    key: "wording",
    label: "Wording & Flow",
    code: "WF",
    accent: [0.06, 0.46, 0.64],
    accentHex: "#0F75A3",
    softBg: [0.94, 0.978, 0.996],
    softBgHex: "#F0FAFE",
    pillTextHex: "#0369A1",
  },
  formatting: {
    key: "formatting",
    label: "Formatting & Layout",
    code: "FM",
    accent: [0.05, 0.55, 0.52],
    accentHex: "#0D8C85",
    softBg: [0.935, 0.988, 0.984],
    softBgHex: "#EFFDFB",
    pillTextHex: "#0F766E",
  },
  structure: {
    key: "structure",
    label: "Structure & Headings",
    code: "ST",
    accent: [0.24, 0.34, 0.65],
    accentHex: "#3D57A6",
    softBg: [0.948, 0.96, 0.992],
    softBgHex: "#F2F5FD",
    pillTextHex: "#31468A",
  },
  accuracy: {
    key: "accuracy",
    label: "Accuracy & Facts",
    code: "AC",
    accent: [0.76, 0.46, 0.04],
    accentHex: "#C2750A",
    softBg: [0.996, 0.978, 0.93],
    softBgHex: "#FEFAED",
    pillTextHex: "#9A5B06",
  },
  pedagogy: {
    key: "pedagogy",
    label: "Pedagogy & NCF",
    code: "PD",
    accent: [0.08, 0.53, 0.34],
    accentHex: "#148757",
    softBg: [0.938, 0.988, 0.962],
    softBgHex: "#EFFCF6",
    pillTextHex: "#116E47",
  },
  manual: {
    key: "manual",
    label: "Manual Note",
    code: "MN",
    accent: [0.15, 0.39, 0.92],
    accentHex: "#2563EB",
    softBg: [0.94, 0.968, 1.0],
    softBgHex: "#F0F7FF",
    pillTextHex: "#1D4ED8",
  },
  general: {
    key: "general",
    label: "Editorial Review",
    code: "ED",
    accent: [0.32, 0.38, 0.48],
    accentHex: "#52617A",
    softBg: [0.958, 0.966, 0.98],
    softBgHex: "#F4F6FA",
    pillTextHex: "#334155",
  },
};

export function resolveIssueCategory(issue: Partial<ProofreaderIssue>): CategoryMeta {
  const rawType = String(issue.type || "").toLowerCase().trim();
  const rawCat = String(issue.category || "").toLowerCase().trim();
  const combined = `${rawType} ${rawCat}`;

  if (rawType === "spelling" || combined.includes("spell")) return CATEGORY_CATALOG.spelling;
  if (rawType === "punctuation" || combined.includes("punct") || combined.includes("colon")) {
    return CATEGORY_CATALOG.punctuation;
  }
  if (rawType === "grammar" || rawCat === "grammar") return CATEGORY_CATALOG.grammar;
  if (rawType === "wording" || rawType === "flow" || combined.includes("wording")) {
    return CATEGORY_CATALOG.wording;
  }
  if (
    ["typography", "spacing", "alignment", "layout", "overflow", "image"].includes(rawType) ||
    combined.includes("format") ||
    combined.includes("layout") ||
    combined.includes("typograph")
  ) {
    return CATEGORY_CATALOG.formatting;
  }
  if (
    ["heading", "chapter_alignment", "unit_alignment", "page_number"].includes(rawType) ||
    combined.includes("struct") ||
    combined.includes("head")
  ) {
    return CATEGORY_CATALOG.structure;
  }
  if (
    ["factual", "number", "examples", "inconsistency"].includes(rawType) ||
    combined.includes("accurac") ||
    combined.includes("fact")
  ) {
    return CATEGORY_CATALOG.accuracy;
  }
  if (
    ["learning_outcomes", "ncf_tagging"].includes(rawType) ||
    combined.includes("pedagog") ||
    combined.includes("tag")
  ) {
    return CATEGORY_CATALOG.pedagogy;
  }
  return CATEGORY_CATALOG.general;
}

export function buildExportPdfFilename(rawName?: string | null): string {
  const cleaned = String(rawName || "Document")
    .replace(/^proofread[-_\s]*(annotated[-_\s]*)?/i, "")
    .replace(/\.pdf$/i, "")
    .replace(/[^a-zA-Z0-9\u0900-\u097F._\-\s]+/g, "")
    .trim()
    .replace(/\s+/g, "_");
  const base = cleaned || "Document";
  return `Proofread_${base}.pdf`;
}

function sanitizeAscii(str: string): string {
  if (!str) return "";
  return String(str)
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

function toWinAnsiSafe(str: string): string {
  return sanitizeAscii(str).replace(/[^\x20-\x7E]/g, "");
}

function hasNonAsciiText(ann: ExportAnnotation): boolean {
  const combined = `${ann.category} ${ann.foundText} ${ann.fixText} ${ann.whyText}`;
  return NON_ASCII_RE.test(sanitizeAscii(combined));
}

export function wrapTextByFontWidth(
  text: string,
  font: { widthOfTextAtSize: (t: string, size: number) => number },
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = toWinAnsiSafe(text);
  if (!clean) return [];
  const safeMax = Math.max(24, maxWidth);
  const words = clean.split(" ").filter(Boolean);
  const lines: string[] = [];
  let current = "";

  const pushOversizedWord = (word: string) => {
    let chunk = "";
    for (const ch of word) {
      const candidate = chunk + ch;
      if (chunk && font.widthOfTextAtSize(candidate, fontSize) > safeMax) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = candidate;
      }
    }
    if (chunk) current = chunk;
  };

  for (const word of words) {
    if (!current) {
      if (font.widthOfTextAtSize(word, fontSize) > safeMax) {
        pushOversizedWord(word);
      } else {
        current = word;
      }
      continue;
    }
    const next = `${current} ${word}`;
    if (font.widthOfTextAtSize(next, fontSize) <= safeMax) {
      current = next;
    } else {
      lines.push(current);
      current = "";
      if (font.widthOfTextAtSize(word, fontSize) > safeMax) {
        pushOversizedWord(word);
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface Palette {
  accent: [number, number, number];
  accentHex: string;
  softBg: [number, number, number];
  softBgHex: string;
  pillTextHex: string;
  statusLabel: string;
}

function getAnnotationPalette(ann: ExportAnnotation): Palette {
  if (ann.resolved) {
    return {
      accent: [0.09, 0.62, 0.29],
      accentHex: "#169E4A",
      softBg: [0.94, 0.99, 0.955],
      softBgHex: "#F0FDF4",
      pillTextHex: "#15803D",
      statusLabel: "RESOLVED",
    };
  }
  const meta = ann.categoryMeta;
  const statusLabel =
    ann.markType !== "ai"
      ? "MANUAL"
      : ann.severity === "critical"
        ? "CRITICAL"
        : ann.severity === "major"
          ? "MAJOR"
          : "MINOR";
  return {
    accent: meta.accent,
    accentHex: meta.accentHex,
    softBg: meta.softBg,
    softBgHex: meta.softBgHex,
    pillTextHex: meta.pillTextHex,
    statusLabel,
  };
}

/**
 * Computes proportional, fixed-width right-panel metrics for a given source page width.
 * Horizontal geometry (cardW, gutterW, padRight, panelW) depends ONLY on origW so every page
 * stays strictly inside the exact same fixed PDF size as Page 1 — NEVER widening horizontally.
 * Vertical typography scales compactly near normal PDF body text size and supports adaptive
 * density tightening (density <= 1.0) before spilling excess issues to fixed-size continuation sheets.
 */
function computePageScaleMetrics(
  origW: number,
  density = 1.0,
  fontBold?: { widthOfTextAtSize: (t: string, size: number) => number },
  customCardW?: number
) {
  // Reference standard A4 width = 595pt
  const s = Math.max(0.45, Math.min(1.25, origW / 595));
  const ds = s * Math.max(0.7, Math.min(1.0, density));

  // Fixed horizontal footprint (independent of density and issue count!)
  const cardW = customCardW ?? Math.round(origW * 0.45);
  // Dedicated gutter with guaranteed vertical lane corridor + clean arrowhead landing zone
  const gutterW = Math.max(18, Math.round(28 * s));
  const padRight = Math.max(10, Math.round(16 * s));
  const panelW = gutterW + cardW + padRight;
  const colGap = Math.max(8, Math.round(12 * s));
  const headerBarH = Math.max(16, Math.round(21 * s));

  // Sleek, compact card typography (~normal PDF body text, cleanly readable)
  const cardHeaderH = Math.max(11.5, Math.round(16.5 * ds * 10) / 10);
  const cardPadX = Math.max(5, Math.round(8 * s));
  const cardPadY = Math.max(3.2, Math.round(5.0 * ds * 10) / 10);
  const cardGap = Math.max(3.8, Math.round(5.8 * ds * 10) / 10);
  const cardAccentW = Math.max(2.2, Math.round(3.0 * s * 10) / 10);

  const fontTitle = Math.max(4.8, Math.round(7.4 * ds * 10) / 10);
  const fontBody = Math.max(4.6, Math.round(6.9 * ds * 10) / 10);
  const fontLabel = Math.max(4.4, Math.round(6.4 * ds * 10) / 10);
  const bodyLineH = Math.max(6.2, Math.round(9.2 * ds * 10) / 10);
  const fieldGap = Math.max(1.8, Math.round(2.8 * ds * 10) / 10);

  // Measure "Found:" dynamically so field labels NEVER touch value text at any PDF scale
  const measuredLabelW = fontBold
    ? Math.ceil(fontBold.widthOfTextAtSize("Found:", fontLabel) + Math.max(3.5, 4.8 * s))
    : Math.max(19, Math.round(27 * ds));
  const labelColW = Math.max(19, measuredLabelW);

  return {
    s,
    ds,
    density,
    cardW,
    gutterW,
    padRight,
    panelW,
    colGap,
    headerBarH,
    cardHeaderH,
    cardPadX,
    cardPadY,
    cardGap,
    cardAccentW,
    fontTitle,
    fontBody,
    fontLabel,
    bodyLineH,
    fieldGap,
    labelColW,
  };
}

async function renderUnicodeCardToPng(
  ann: ExportAnnotation,
  m: ReturnType<typeof computePageScaleMetrics>
): Promise<{ pngBytes: Uint8Array; heightPt: number } | null> {
  if (typeof document === "undefined") return null;
  const palette = getAnnotationPalette(ann);
  const scale = 3;
  const cardWidthPt = m.cardW;
  const padX = m.cardPadX;
  const accentW = m.cardAccentW;
  const headerH = m.cardHeaderH;
  const bodyFontSize = m.fontBody;
  const lineH = m.bodyLineH + 0.6;
  const labelColW = m.labelColW;
  const textMaxW = Math.max(40, cardWidthPt - accentW - padX * 2 - labelColW - 4);

  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) return null;

  const fontStack =
    '"Noto Sans Devanagari", "Kohinoor Devanagari", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif';

  const wrapCanvasText = (text: string, weight: string, size: number, maxW: number): string[] => {
    mctx.font = `${weight} ${size}px ${fontStack}`;
    const words = sanitizeAscii(text).split(" ").filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (mctx.measureText(next).width <= maxW || !cur) {
        cur = next;
      } else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  };

  const fields: Array<{ label: string; color: string; weight: string; lines: string[] }> = [];
  if (ann.foundText) {
    fields.push({
      label: "Found",
      color: "#991B1B",
      weight: "500",
      lines: wrapCanvasText(`"${ann.foundText}"`, "500", bodyFontSize, textMaxW),
    });
  }
  if (ann.fixText) {
    fields.push({
      label: "Fix",
      color: "#166534",
      weight: "700",
      lines: wrapCanvasText(ann.fixText, "700", bodyFontSize, textMaxW),
    });
  }
  if (ann.whyText) {
    fields.push({
      label: ann.markType === "ai" ? "Why" : "Note",
      color: "#334155",
      weight: "400",
      lines: wrapCanvasText(ann.whyText, "400", bodyFontSize, textMaxW),
    });
  }

  const bodyLinesH = fields.reduce(
    (sum, f, idx) => sum + Math.max(1, f.lines.length) * lineH + (idx < fields.length - 1 ? m.fieldGap : 0),
    0
  );
  const heightPt = Math.max(headerH + 20, headerH + m.cardPadY + bodyLinesH + m.cardPadY);

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(cardWidthPt * scale);
  canvas.height = Math.round(heightPt * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.scale(scale, scale);

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, cardWidthPt, heightPt);

  ctx.fillStyle = palette.softBgHex;
  ctx.fillRect(accentW, 0, cardWidthPt - accentW, headerH);

  ctx.fillStyle = palette.accentHex;
  ctx.fillRect(0, 0, accentW, heightPt);

  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 0.75;
  ctx.strokeRect(0.4, 0.4, cardWidthPt - 0.8, heightPt - 0.8);

  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(accentW, headerH);
  ctx.lineTo(cardWidthPt, headerH);
  ctx.stroke();

  const badgeFontSize = Math.max(4.4, 5.8 * m.ds);
  ctx.font = `700 ${badgeFontSize}px ${fontStack}`;
  const badgeW = Math.max(14 * m.s, ctx.measureText(ann.badgeCode).width + 6 * m.s);
  const badgeH = Math.max(7.6, Math.min(headerH - 3, 10.2 * m.ds));
  ctx.fillStyle = palette.accentHex;
  ctx.fillRect(accentW + padX - 1.5, (headerH - badgeH) / 2, badgeW, badgeH);
  ctx.fillStyle = "#FFFFFF";
  ctx.textBaseline = "middle";
  ctx.fillText(ann.badgeCode, accentW + padX + 1.5, headerH / 2 + 0.3);

  ctx.fillStyle = "#0F172A";
  ctx.font = `700 ${m.fontTitle}px ${fontStack}`;
  ctx.fillText(sanitizeAscii(ann.category), accentW + padX + badgeW + 4 * m.s, headerH / 2 + 0.3);

  ctx.font = `700 ${Math.max(4.2, 5.5 * m.ds)}px ${fontStack}`;
  const statusW = ctx.measureText(palette.statusLabel).width;
  ctx.fillStyle = palette.pillTextHex;
  ctx.fillText(palette.statusLabel, cardWidthPt - padX - statusW, headerH / 2 + 0.3);

  ctx.textBaseline = "top";
  let y = headerH + m.cardPadY;
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    ctx.fillStyle = "#64748B";
    ctx.font = `700 ${m.fontLabel}px ${fontStack}`;
    ctx.fillText(`${f.label}:`, accentW + padX, y + 0.4);

    ctx.fillStyle = f.color;
    ctx.font = `${f.weight} ${bodyFontSize}px ${fontStack}`;
    for (const line of f.lines) {
      ctx.fillText(line, accentW + padX + labelColW, y);
      y += lineH;
    }
    if (i < fields.length - 1) y += m.fieldGap;
  }

  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.split(",")[1] || "";
  const bin = atob(base64);
  const pngBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pngBytes[i] = bin.charCodeAt(i);
  return { pngBytes, heightPt };
}

function placeSingleColumnAligned<
  T extends { height: number; desiredAnchorY: number; anchorOffsetFromTop: number },
>(
  items: T[],
  topLimit: number,
  bottomLimit: number,
  cardGap: number
): Array<{ item: T; col: number; topY: number }> {
  if (items.length === 0) return [];
  const placements: Array<{ item: T; col: number; topY: number }> = [];
  let cursorTop = topLimit;

  for (const item of items) {
    const idealTop = item.desiredAnchorY + item.anchorOffsetFromTop;
    const clampedTop = Math.min(cursorTop, Math.max(bottomLimit + item.height, idealTop));
    placements.push({ item, col: 0, topY: clampedTop });
    cursorTop = clampedTop - item.height - cardGap;
  }

  const last = placements[placements.length - 1];
  if (last && last.topY - last.item.height < bottomLimit) {
    last.topY = bottomLimit + last.item.height;
    for (let i = placements.length - 2; i >= 0; i--) {
      const neededTop = placements[i + 1].topY + cardGap + placements[i].item.height;
      if (placements[i].topY < neededTop) {
        placements[i].topY = neededTop;
      }
    }
    const overflowTop = placements[0].topY - topLimit;
    if (overflowTop > 0) {
      for (const p of placements) p.topY -= overflowTop;
    }
  }

  return placements;
}

/**
 * Strictly single-column right-panel card layout inside the fixed PDF width.
 * Never creates a 2nd horizontal column on the annotated book page — any cards that
 * exceed vertical height are cleanly returned in `overflowItems` for fixed-size continuation sheets.
 */
export function layoutRightPanelCards<
  T extends { height: number; desiredAnchorY: number; anchorOffsetFromTop: number },
>(
  items: T[],
  topLimit: number,
  bottomLimit: number,
  cardGap = 6,
  overflowReserveH = 0
): {
  columnCount: number;
  placements: Array<{ item: T; col: number; topY: number }>;
  overflowItems: T[];
} {
  if (items.length === 0) return { columnCount: 1, placements: [], overflowItems: [] };

  const usableH = Math.max(60, topLimit - bottomLimit);
  const totalSingleColH = items.reduce(
    (sum, item, idx) => sum + item.height + (idx > 0 ? cardGap : 0),
    0
  );

  if (totalSingleColH <= usableH) {
    return {
      columnCount: 1,
      placements: placeSingleColumnAligned(items, topLimit, bottomLimit, cardGap),
      overflowItems: [],
    };
  }

  // Fit as many cards as cleanly fit vertically above the overflow callout footer; spill rest to continuation page(s)
  const effectiveBottom = bottomLimit + overflowReserveH;
  const maxFitH = Math.max(40, topLimit - effectiveBottom);
  let usedH = 0;
  let fitCount = 0;

  for (let i = 0; i < items.length; i++) {
    const needed = items[i].height + (fitCount > 0 ? cardGap : 0);
    if (fitCount > 0 && usedH + needed > maxFitH) break;
    usedH += needed;
    fitCount += 1;
  }

  const onPageItems = items.slice(0, fitCount);
  const overflowItems = items.slice(fitCount);

  return {
    columnCount: 1,
    placements: placeSingleColumnAligned(onPageItems, topLimit, effectiveBottom, cardGap),
    overflowItems,
  };
}

function buildRoundedRectSvgPath(w: number, h: number, r: number): string {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  const k = rad * 0.55228475;
  return [
    `M ${rad} 0`,
    `L ${w - rad} 0`,
    `C ${w - rad + k} 0 ${w} ${rad - k} ${w} ${rad}`,
    `L ${w} ${h - rad}`,
    `C ${w} ${h - rad + k} ${w - rad + k} ${h} ${w - rad} ${h}`,
    `L ${rad} ${h}`,
    `C ${rad - k} ${h} 0 ${h - rad + k} 0 ${h - rad}`,
    `L 0 ${rad}`,
    `C 0 ${rad - k} ${rad - k} 0 ${rad} 0`,
    "Z",
  ].join(" ");
}

function buildTopRoundedRectSvgPath(w: number, h: number, r: number): string {
  const rad = Math.max(0, Math.min(r, w / 2, h));
  const k = rad * 0.55228475;
  return [
    `M ${rad} 0`,
    `L ${w - rad} 0`,
    `C ${w - rad + k} 0 ${w} ${rad - k} ${w} ${rad}`,
    `L ${w} ${h}`,
    `L 0 ${h}`,
    `L 0 ${rad}`,
    `C 0 ${rad - k} ${rad - k} 0 ${rad} 0`,
    "Z",
  ].join(" ");
}

function formatEditorialTitle(raw: string): string {
  const cleaned = toWinAnsiSafe(raw.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ")).trim();
  if (!cleaned) return "Editorial Report";
  const hasUppercase = /[A-Z]/.test(cleaned);
  if (hasUppercase) return cleaned;
  const keepUpper = new Set(["pdf", "ncf", "cbse", "ncert", "gk", "ai", "ct", "sdg", "ev", "evs", "ii", "iii", "iv"]);
  return cleaned
    .split(/\s+/)
    .map((w) => {
      const lower = w.toLowerCase();
      if (keepUpper.has(lower)) return lower.toUpperCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

/**
 * Draws Page 1: Refined, Boutique Editorial Summary Cover Page
 * — Exact same dimensions as the annotated book pages
 * — Clean white masthead + soft alabaster card workspace (NO heavy black box)
 * — Rounded elevated cards with soft shadows, pill badges, pill progress bars, and right-aligned tabular metrics
 * — Keeps the exact clean essentials: Document Title & Context, Total Issues, Pages Overview, and Issues by Category.
 */
function drawExecutiveCoverPage({
  outDoc,
  rgb,
  fontBold,
  fontRegular,
  coverW,
  coverH,
  scale,
  documentTitle,
  classLevel,
  subject,
  language,
  totalSourcePages,
  allAnnotations,
}: {
  outDoc: any;
  rgb: any;
  fontBold: any;
  fontRegular: any;
  coverW: number;
  coverH: number;
  scale: number;
  documentTitle: string;
  classLevel?: string;
  subject?: string;
  language?: string;
  totalSourcePages: number;
  allAnnotations: ExportAnnotation[];
}) {
  const page = outDoc.addPage([coverW, coverH]);
  const s = scale;
  const ui = Math.max(0.76, s);

  const WHITE = rgb(1, 1, 1);
  const CANVAS_BG = rgb(0.974, 0.978, 0.986);
  const HEADER_ROW_BG = rgb(0.968, 0.974, 0.985);
  const CHIP_BG = rgb(0.945, 0.955, 0.972);
  const BORDER = rgb(0.878, 0.902, 0.935);
  const BORDER_SOFT = rgb(0.922, 0.938, 0.96);
  const SHADOW_INK = rgb(0.06, 0.09, 0.16);
  const TERRACOTTA = rgb(0.847, 0.357, 0.165);
  const TERRACOTTA_SOFT = rgb(0.996, 0.945, 0.918);
  const TERRACOTTA_BORDER = rgb(0.95, 0.78, 0.7);
  const INK_DARK = rgb(0.065, 0.095, 0.165);
  const INK_BODY = rgb(0.24, 0.295, 0.38);
  const INK_MUTED = rgb(0.43, 0.485, 0.57);
  const EMERALD = rgb(0.075, 0.59, 0.31);
  const EMERALD_SOFT = rgb(0.915, 0.978, 0.94);

  const drawRoundedRect = (
    x: number,
    bottomY: number,
    w: number,
    h: number,
    r: number,
    opts: Record<string, any>
  ) => {
    if (w <= 0 || h <= 0) return;
    page.drawSvgPath(buildRoundedRectSvgPath(w, h, r), {
      x,
      y: bottomY + h,
      ...opts,
    });
  };

  const drawElevatedCard = (x: number, bottomY: number, w: number, h: number, r: number) => {
    // 2-step subtle paper elevation shadow
    drawRoundedRect(x + 0.3, bottomY - Math.max(1.8, 2.6 * s), w - 0.6, h, r, {
      color: SHADOW_INK,
      opacity: 0.032,
    });
    drawRoundedRect(x + 0.15, bottomY - Math.max(0.8, 1.2 * s), w - 0.3, h, r, {
      color: SHADOW_INK,
      opacity: 0.042,
    });
    // Crisp pure-white rounded card surface
    drawRoundedRect(x, bottomY, w, h, r, {
      color: WHITE,
      borderColor: BORDER,
      borderWidth: 0.75,
    });
  };

  // Soft alabaster editorial canvas
  page.drawRectangle({ x: 0, y: 0, width: coverW, height: coverH, color: CANVAS_BG });

  const padX = Math.round(Math.max(28, coverW * 0.062));
  const contentW = coverW - padX * 2;
  const topStripeH = Math.max(3, 4 * s);

  // Compute masthead content height cleanly so white top header band frames it harmoniously
  const cleanTitle = formatEditorialTitle(documentTitle);
  const titleFontSize = Math.max(15.5, Math.round(23 * ui));
  const titleLines = wrapTextByFontWidth(cleanTitle, fontBold, titleFontSize, contentW).slice(0, 2);

  const cleanSubj = formatEditorialTitle(subject || "");
  const showSubject = Boolean(subject && cleanSubj) && cleanSubj.toLowerCase() !== cleanTitle.toLowerCase();
  const metaPills = [
    `${totalSourcePages} ${totalSourcePages === 1 ? "Page" : "Pages"}`,
    ...(classLevel ? [toWinAnsiSafe(classLevel)] : []),
    ...(showSubject ? [cleanSubj] : []),
    ...(language ? [toWinAnsiSafe(language.toUpperCase())] : []),
  ].filter(Boolean);

  const eyebrowPillH = Math.max(15, Math.round(18 * ui));
  const metaPillH = Math.max(14, Math.round(17 * ui));
  const titleBlockH = titleLines.length * Math.round(titleFontSize * 1.22);
  const mastheadTopPad = Math.round(20 * ui);
  const mastheadBottomPad = Math.round(16 * ui);
  const mastheadH =
    topStripeH +
    mastheadTopPad +
    eyebrowPillH +
    Math.round(12 * ui) +
    titleBlockH +
    Math.round(8 * ui) +
    metaPillH +
    mastheadBottomPad;

  // Pure white elevated masthead band (light & crisp — zero black box!)
  page.drawRectangle({ x: 0, y: coverH - mastheadH, width: coverW, height: mastheadH, color: WHITE });
  page.drawRectangle({ x: 0, y: coverH - topStripeH, width: coverW, height: topStripeH, color: TERRACOTTA });
  page.drawLine({
    start: { x: 0, y: coverH - mastheadH },
    end: { x: coverW, y: coverH - mastheadH },
    color: BORDER,
    thickness: 0.75,
  });

  // Top masthead row: Rounded "PROOFREADING REPORT" pill + right-aligned date pill
  const topRowBottomY = coverH - topStripeH - mastheadTopPad - eyebrowPillH;
  const eyebrowText = "PROOFREADING REPORT";
  const eyebrowFont = Math.max(6.4, 7.6 * ui);
  const dotR = Math.max(2.0, 2.4 * ui);
  const eyebrowTextW = fontBold.widthOfTextAtSize(eyebrowText, eyebrowFont);
  const eyebrowPillW = eyebrowTextW + dotR * 2 + Math.round(18 * ui);

  drawRoundedRect(padX, topRowBottomY, eyebrowPillW, eyebrowPillH, eyebrowPillH / 2, {
    color: TERRACOTTA_SOFT,
    borderColor: TERRACOTTA_BORDER,
    borderWidth: 0.65,
  });
  page.drawCircle({
    x: padX + Math.round(8 * ui) + dotR,
    y: topRowBottomY + eyebrowPillH / 2,
    size: dotR,
    color: TERRACOTTA,
  });
  page.drawText(eyebrowText, {
    x: padX + Math.round(12 * ui) + dotR * 2,
    y: topRowBottomY + (eyebrowPillH - eyebrowFont) / 2 + 0.5,
    size: eyebrowFont,
    font: fontBold,
    color: TERRACOTTA,
  });

  const dateLabel = new Date().toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const dateFont = Math.max(6.8, 8.0 * ui);
  const dateTextW = fontBold.widthOfTextAtSize(dateLabel, dateFont);
  const datePillW = dateTextW + Math.round(16 * ui);
  drawRoundedRect(coverW - padX - datePillW, topRowBottomY, datePillW, eyebrowPillH, eyebrowPillH / 2, {
    color: CHIP_BG,
    borderColor: BORDER_SOFT,
    borderWidth: 0.6,
  });
  page.drawText(dateLabel, {
    x: coverW - padX - datePillW + Math.round(8 * ui),
    y: topRowBottomY + (eyebrowPillH - dateFont) / 2 + 0.5,
    size: dateFont,
    font: fontBold,
    color: INK_MUTED,
  });

  // Display Title
  let titleY = topRowBottomY - Math.round(12 * ui) - titleFontSize + Math.round(3 * ui);
  for (const line of titleLines) {
    page.drawText(line, {
      x: padX,
      y: titleY,
      size: titleFontSize,
      font: fontBold,
      color: INK_DARK,
    });
    titleY -= Math.round(titleFontSize * 1.22);
  }

  // Context Metadata Micro-Pills
  const metaBottomY = coverH - mastheadH + mastheadBottomPad;
  const metaFont = Math.max(6.8, 8.0 * ui);
  let chipX = padX;
  for (const label of metaPills) {
    const tw = fontBold.widthOfTextAtSize(label, metaFont);
    const chipW = tw + Math.round(14 * ui);
    if (chipX + chipW > coverW - padX) break;
    drawRoundedRect(chipX, metaBottomY, chipW, metaPillH, metaPillH / 2, {
      color: CHIP_BG,
      borderColor: BORDER_SOFT,
      borderWidth: 0.6,
    });
    page.drawText(label, {
      x: chipX + Math.round(7 * ui),
      y: metaBottomY + (metaPillH - metaFont) / 2 + 0.4,
      size: metaFont,
      font: fontBold,
      color: INK_BODY,
    });
    chipX += chipW + Math.round(6 * ui);
  }

  // Compute summary numbers
  const totalIssues = allAnnotations.length;
  const pageIssueCounts = new Map<number, number>();
  for (const ann of allAnnotations) {
    pageIssueCounts.set(ann.pageNum, (pageIssueCounts.get(ann.pageNum) || 0) + 1);
  }
  const affectedPages = pageIssueCounts.size;
  const cleanPages = Math.max(0, totalSourcePages - affectedPages);

  const categoryCounts = new Map<string, { meta: CategoryMeta; count: number }>();
  for (const ann of allAnnotations) {
    const entry = categoryCounts.get(ann.categoryKey) || { meta: ann.categoryMeta, count: 0 };
    entry.count += 1;
    categoryCounts.set(ann.categoryKey, entry);
  }
  const sortedCategories = Array.from(categoryCounts.values()).sort((a, b) => b.count - a.count);

  // ── 2 Elevated Rounded Summary Cards (Total Issues + Pages Overview) ─────
  let cursorY = coverH - mastheadH - Math.round(20 * ui);
  const cardRadius = Math.max(6, Math.round(8.5 * ui));
  const cardGap = Math.round(14 * ui);
  const kpiW = (contentW - cardGap) / 2;
  const kpiH = Math.max(76, Math.round(98 * ui));
  const kpiPad = Math.max(12, Math.round(17 * ui));

  // Card 1: Total Issues
  const c1X = padX;
  const c1Y = cursorY - kpiH;
  drawElevatedCard(c1X, c1Y, kpiW, kpiH, cardRadius);

  // Subtle refined accent pill bar inside top-left of card
  const accentBarW = Math.round(26 * ui);
  const accentBarH = Math.max(2.6, 3.2 * ui);
  drawRoundedRect(c1X + kpiPad, c1Y + kpiH - Math.round(12 * ui), accentBarW, accentBarH, accentBarH / 2, {
    color: totalIssues > 0 ? TERRACOTTA : EMERALD,
  });

  const kpiLabelFont = Math.max(6.6, 7.6 * ui);
  page.drawText("TOTAL ISSUES", {
    x: c1X + kpiPad,
    y: c1Y + kpiH - Math.round(25 * ui),
    size: kpiLabelFont,
    font: fontBold,
    color: INK_MUTED,
  });

  const heroFont = Math.round(26 * ui);
  page.drawText(String(totalIssues), {
    x: c1X + kpiPad,
    y: c1Y + Math.round(kpiH * 0.37),
    size: heroFont,
    font: fontBold,
    color: INK_DARK,
  });

  const catChipText =
    totalIssues === 0
      ? "All Clear"
      : `${sortedCategories.length} ${sortedCategories.length === 1 ? "Category" : "Categories"}`;
  const catChipFont = Math.max(6.5, 7.6 * ui);
  const catChipH = Math.max(13, Math.round(16 * ui));
  const catChipW = fontBold.widthOfTextAtSize(catChipText, catChipFont) + Math.round(14 * ui);
  drawRoundedRect(c1X + kpiPad, c1Y + Math.round(kpiH * 0.11), catChipW, catChipH, catChipH / 2, {
    color: totalIssues === 0 ? EMERALD_SOFT : CHIP_BG,
  });
  page.drawText(catChipText, {
    x: c1X + kpiPad + Math.round(7 * ui),
    y: c1Y + Math.round(kpiH * 0.11) + (catChipH - catChipFont) / 2 + 0.4,
    size: catChipFont,
    font: fontBold,
    color: totalIssues === 0 ? EMERALD : INK_BODY,
  });

  // Card 2: Pages Overview
  const c2X = padX + kpiW + cardGap;
  const c2Y = cursorY - kpiH;
  drawElevatedCard(c2X, c2Y, kpiW, kpiH, cardRadius);

  drawRoundedRect(c2X + kpiPad, c2Y + kpiH - Math.round(12 * ui), accentBarW, accentBarH, accentBarH / 2, {
    color: EMERALD,
  });

  page.drawText("PAGES OVERVIEW", {
    x: c2X + kpiPad,
    y: c2Y + kpiH - Math.round(25 * ui),
    size: kpiLabelFont,
    font: fontBold,
    color: INK_MUTED,
  });

  const affText = `${affectedPages} Affected`;
  const sepText = "  /  ";
  const cleanText = `${cleanPages} Clean`;
  let statFontSize = Math.round(15.5 * ui);
  const statDotR = Math.max(2.2, 2.6 * ui);
  const statDotSpace = statDotR * 2 + Math.round(4 * ui);
  const maxStatW = Math.max(60, kpiW - kpiPad * 2 - statDotSpace * 2);
  while (
    statFontSize > 8.5 &&
    fontBold.widthOfTextAtSize(affText, statFontSize) +
      fontRegular.widthOfTextAtSize(sepText, statFontSize * 0.85) +
      fontBold.widthOfTextAtSize(cleanText, statFontSize) >
      maxStatW
  ) {
    statFontSize -= 0.5;
  }

  const statY = c2Y + Math.round(kpiH * 0.43);
  const statMidY = statY + statFontSize * 0.34;
  let sx = c2X + kpiPad;

  page.drawCircle({ x: sx + statDotR, y: statMidY, size: statDotR, color: TERRACOTTA });
  sx += statDotSpace;
  page.drawText(affText, { x: sx, y: statY, size: statFontSize, font: fontBold, color: INK_DARK });
  sx += fontBold.widthOfTextAtSize(affText, statFontSize);

  const sepSize = statFontSize * 0.85;
  page.drawText(sepText, { x: sx, y: statY + 0.5, size: sepSize, font: fontRegular, color: BORDER });
  sx += fontRegular.widthOfTextAtSize(sepText, sepSize);

  page.drawCircle({ x: sx + statDotR, y: statMidY, size: statDotR, color: EMERALD });
  sx += statDotSpace;
  page.drawText(cleanText, { x: sx, y: statY, size: statFontSize, font: fontBold, color: EMERALD });

  // Sleek pill-rounded proportion bar
  const barX = c2X + kpiPad;
  const barY = c2Y + Math.round(kpiH * 0.25);
  const barW = kpiW - kpiPad * 2;
  const barH = Math.max(5, Math.round(6.2 * ui));
  drawRoundedRect(barX, barY, barW, barH, barH / 2, { color: EMERALD_SOFT });
  if (affectedPages > 0 && totalSourcePages > 0) {
    const fillW = Math.max(barH, barW * (affectedPages / totalSourcePages));
    drawRoundedRect(barX, barY, Math.min(barW, fillW), barH, barH / 2, { color: TERRACOTTA });
  }

  const cleanPct = totalSourcePages > 0 ? Math.round((cleanPages / totalSourcePages) * 100) : 100;
  const capFont = Math.max(6.8, 8.0 * ui);
  page.drawText(`${cleanPct}% of pages are clean`, {
    x: c2X + kpiPad,
    y: c2Y + Math.round(kpiH * 0.09),
    size: capFont,
    font: fontRegular,
    color: INK_MUTED,
  });
  const ratioStr = `${affectedPages} / ${totalSourcePages} pgs`;
  const ratioW = fontBold.widthOfTextAtSize(ratioStr, capFont);
  page.drawText(ratioStr, {
    x: c2X + kpiW - kpiPad - ratioW,
    y: c2Y + Math.round(kpiH * 0.09),
    size: capFont,
    font: fontBold,
    color: INK_BODY,
  });

  cursorY -= kpiH + Math.round(24 * ui);

  // ── Elevated Rounded "Issues by Category" Breakdown Card ─────────────────
  const secFont = Math.max(7.6, 8.8 * ui);
  const secDotR = Math.max(2.2, 2.6 * ui);
  page.drawCircle({ x: padX + secDotR, y: cursorY + secFont * 0.36, size: secDotR, color: TERRACOTTA });
  page.drawText("ISSUES BY CATEGORY", {
    x: padX + secDotR * 2 + Math.round(6 * ui),
    y: cursorY,
    size: secFont,
    font: fontBold,
    color: INK_DARK,
  });
  const totalBadgeStr = `${totalIssues} ${totalIssues === 1 ? "issue" : "issues"} total`;
  const totalBadgeW = fontRegular.widthOfTextAtSize(totalBadgeStr, Math.max(7, 8.2 * ui));
  page.drawText(totalBadgeStr, {
    x: padX + contentW - totalBadgeW,
    y: cursorY,
    size: Math.max(7, 8.2 * ui),
    font: fontRegular,
    color: INK_MUTED,
  });

  cursorY -= Math.round(12 * ui);

  const displayedCats = sortedCategories.slice(0, 10);
  const footerLineY = Math.round(32 * ui);
  const availH = Math.max(68, cursorY - footerLineY - Math.round(16 * ui));
  const headerRowH = Math.max(20, Math.round(26 * ui));
  const rowH = Math.min(
    Math.round(36 * ui),
    Math.max(20, Math.floor((availH - headerRowH - 8) / Math.max(1, displayedCats.length)))
  );
  const tableH = Math.max(Math.round(58 * ui), headerRowH + displayedCats.length * rowH + Math.round(6 * ui));
  const tableY = cursorY - tableH;

  drawElevatedCard(padX, tableY, contentW, tableH, cardRadius);

  // Top-rounded subtle table header band
  page.drawSvgPath(buildTopRoundedRectSvgPath(contentW - 0.8, headerRowH - 0.4, Math.max(2, cardRadius - 0.4)), {
    x: padX + 0.4,
    y: cursorY - 0.4,
    color: HEADER_ROW_BG,
  });
  page.drawLine({
    start: { x: padX, y: cursorY - headerRowH },
    end: { x: padX + contentW, y: cursorY - headerRowH },
    color: BORDER_SOFT,
    thickness: 0.7,
  });

  // Properly right-aligned COUNT & SHARE columns (ZERO clipping at any PDF width!)
  const tablePadX = Math.round(15 * ui);
  const shareRightX = padX + contentW - tablePadX;
  const countRightX = shareRightX - Math.round(54 * ui);
  const barStartX = padX + Math.round(contentW * 0.42);
  const barMaxW = Math.max(46, countRightX - barStartX - Math.round(38 * ui));

  const thSize = Math.max(6.4, 7.4 * ui);
  const thY = cursorY - headerRowH + (headerRowH - thSize) / 2 + 0.5;
  page.drawText("CATEGORY", { x: padX + tablePadX, y: thY, size: thSize, font: fontBold, color: INK_MUTED });
  page.drawText("DISTRIBUTION", { x: barStartX, y: thY, size: thSize, font: fontBold, color: INK_MUTED });

  const countHdrW = fontBold.widthOfTextAtSize("COUNT", thSize);
  page.drawText("COUNT", { x: countRightX - countHdrW, y: thY, size: thSize, font: fontBold, color: INK_MUTED });

  const shareHdrW = fontBold.widthOfTextAtSize("SHARE", thSize);
  page.drawText("SHARE", { x: shareRightX - shareHdrW, y: thY, size: thSize, font: fontBold, color: INK_MUTED });

  if (displayedCats.length === 0) {
    page.drawText("No editorial issues recorded across this document.", {
      x: padX + tablePadX,
      y: cursorY - headerRowH - Math.round(22 * ui),
      size: Math.max(8, 9.4 * ui),
      font: fontRegular,
      color: EMERALD,
    });
  } else {
    displayedCats.forEach((entry, idx) => {
      const rowTop = cursorY - headerRowH - idx * rowH;
      const rowMid = rowTop - rowH / 2;
      const accent = rgb(entry.meta.accent[0], entry.meta.accent[1], entry.meta.accent[2]);
      const softBg = rgb(entry.meta.softBg[0], entry.meta.softBg[1], entry.meta.softBg[2]);
      const pct = totalIssues > 0 ? Math.round((entry.count / totalIssues) * 100) : 0;

      if (idx > 0) {
        page.drawLine({
          start: { x: padX + tablePadX, y: rowTop },
          end: { x: padX + contentW - tablePadX, y: rowTop },
          color: BORDER_SOFT,
          thickness: 0.55,
        });
      }

      // Sleek rounded color-tinted category code badge
      const codeFont = Math.max(6.2, 7.2 * ui);
      const codePillW = Math.max(18, Math.round(23 * ui));
      const codePillH = Math.max(12, Math.round(15 * ui));
      const codeX = padX + tablePadX;
      const codeBottomY = rowMid - codePillH / 2;
      drawRoundedRect(codeX, codeBottomY, codePillW, codePillH, Math.round(3.5 * ui), {
        color: softBg,
        borderColor: accent,
        borderWidth: 0.6,
        borderOpacity: 0.4,
      });
      const codeTextW = fontBold.widthOfTextAtSize(entry.meta.code, codeFont);
      page.drawText(entry.meta.code, {
        x: codeX + (codePillW - codeTextW) / 2,
        y: codeBottomY + (codePillH - codeFont) / 2 + 0.4,
        size: codeFont,
        font: fontBold,
        color: accent,
      });

      const cellFont = Math.max(7.6, 9.2 * ui);
      page.drawText(entry.meta.label, {
        x: codeX + codePillW + Math.round(8 * ui),
        y: rowMid - cellFont * 0.34,
        size: cellFont,
        font: fontBold,
        color: INK_DARK,
      });

      // Pill-rounded distribution track & fill
      const distH = Math.max(4.8, 6.2 * ui);
      const distY = rowMid - distH / 2;
      drawRoundedRect(barStartX, distY, barMaxW, distH, distH / 2, { color: CHIP_BG });
      const fillW = Math.max(distH, (entry.count / Math.max(1, totalIssues)) * barMaxW);
      drawRoundedRect(barStartX, distY, Math.min(barMaxW, fillW), distH, distH / 2, { color: accent });

      // Right-aligned bold COUNT
      const countStr = String(entry.count);
      const countW = fontBold.widthOfTextAtSize(countStr, cellFont);
      page.drawText(countStr, {
        x: countRightX - countW,
        y: rowMid - cellFont * 0.34,
        size: cellFont,
        font: fontBold,
        color: INK_DARK,
      });

      // Right-aligned sleek rounded SHARE percentage pill
      const pctStr = `${pct}%`;
      const pctFont = Math.max(6.8, 8.0 * ui);
      const pctTextW = fontBold.widthOfTextAtSize(pctStr, pctFont);
      const pctPillW = Math.max(Math.round(28 * ui), pctTextW + Math.round(10 * ui));
      const pctPillH = Math.max(12.5, Math.round(15.5 * ui));
      const pctPillX = shareRightX - pctPillW;
      const pctPillBottomY = rowMid - pctPillH / 2;
      drawRoundedRect(pctPillX, pctPillBottomY, pctPillW, pctPillH, pctPillH / 2, { color: CHIP_BG });
      page.drawText(pctStr, {
        x: pctPillX + (pctPillW - pctTextW) / 2,
        y: pctPillBottomY + (pctPillH - pctFont) / 2 + 0.4,
        size: pctFont,
        font: fontBold,
        color: INK_BODY,
      });
    });
  }

  // Refined Editorial Footer
  page.drawLine({
    start: { x: padX, y: footerLineY },
    end: { x: coverW - padX, y: footerLineY },
    color: BORDER,
    thickness: 0.65,
  });
  const footerFont = Math.max(6.6, 7.6 * ui);
  const footerTextY = Math.round(15 * ui);
  const markSize = Math.max(4.5, 5.5 * ui);
  drawRoundedRect(padX, footerTextY + 0.8, markSize, markSize, 1.4, { color: TERRACOTTA });

  const brandStr = "Proofreader Studio";
  page.drawText(brandStr, {
    x: padX + markSize + Math.round(6 * ui),
    y: footerTextY,
    size: footerFont,
    font: fontBold,
    color: INK_DARK,
  });
  const brandW = fontBold.widthOfTextAtSize(brandStr, footerFont);
  page.drawText("  |  Annotated Editorial Copy", {
    x: padX + markSize + Math.round(6 * ui) + brandW,
    y: footerTextY,
    size: footerFont,
    font: fontRegular,
    color: INK_MUTED,
  });

  const rightText = `${totalSourcePages} Annotated ${totalSourcePages === 1 ? "Page" : "Pages"} Following`;
  page.drawText(rightText, {
    x: coverW - padX - fontRegular.widthOfTextAtSize(rightText, footerFont),
    y: footerTextY,
    size: footerFont,
    font: fontRegular,
    color: INK_MUTED,
  });
}

/**
 * Assigns non-overlapping vertical X lanes inside [laneMinX, laneMaxX] for elbow connectors
 * using interval-graph coloring so vertical arrow segments never overlap each other
 * and never collide with arrowheads on the right.
 */
export function assignNonOverlappingElbowLanes(
  elbows: Array<{ id: number; yStart: number; yEnd: number }>,
  laneMinX: number,
  laneMaxX: number,
  padY = 3
): { laneCount: number; xById: Map<number, number> } {
  const xById = new Map<number, number>();
  if (elbows.length === 0) return { laneCount: 0, xById };

  // Sort shorter vertical spans first so they take inner lanes closer to cards while longer spans drop cleanly outside
  const sorted = elbows
    .map((e) => ({
      id: e.id,
      yMin: Math.min(e.yStart, e.yEnd),
      yMax: Math.max(e.yStart, e.yEnd),
      span: Math.abs(e.yEnd - e.yStart),
    }))
    .sort((a, b) => a.span - b.span || b.yMax - a.yMax);

  const lanes: Array<Array<{ yMin: number; yMax: number }>> = [];
  const laneIndexById = new Map<number, number>();

  for (const seg of sorted) {
    let assigned = -1;
    for (let l = 0; l < lanes.length; l++) {
      const collides = lanes[l].some(
        (other) => !(seg.yMax + padY < other.yMin || seg.yMin - padY > other.yMax)
      );
      if (!collides) {
        assigned = l;
        break;
      }
    }
    if (assigned === -1) {
      assigned = lanes.length;
      lanes.push([]);
    }
    lanes[assigned].push({ yMin: seg.yMin, yMax: seg.yMax });
    laneIndexById.set(seg.id, assigned);
  }

  const laneCount = lanes.length;
  const safeMin = Math.min(laneMinX, laneMaxX);
  const safeMax = Math.max(laneMinX, laneMaxX);

  for (const [id, l] of laneIndexById.entries()) {
    const x =
      laneCount === 1
        ? (safeMin + safeMax) / 2
        : safeMax - (l / (laneCount - 1)) * (safeMax - safeMin);
    xById.set(id, x);
  }

  return { laneCount, xById };
}

export async function buildAnnotatedPdf({
  sourcePdfBytes = null,
  issues,
  customMarks = [],
  totalPagesHint = 1,
  documentTitle = "Proofread Document",
  classLevel = "",
  subject = "",
  language = "",
}: BuildAnnotatedPdfOptions): Promise<{ pdfBytes: Uint8Array; pageMetrics: PageExportMetrics[] }> {
  const { PDFDocument, rgb, StandardFonts, LineCapStyle } = await import("pdf-lib");

  const byPage: Record<number, ExportAnnotation[]> = {};

  for (const issue of issues || []) {
    if (issue.ignored) continue;
    const pageNum = Math.max(1, Number(issue.page ?? issue.pageIndex ?? 1));
    if (!byPage[pageNum]) byPage[pageNum] = [];
    const rawSev = String(issue.severity || "").toLowerCase();
    const sev: "critical" | "major" | "minor" =
      rawSev === "critical" || rawSev === "high"
        ? "critical"
        : rawSev === "low" || rawSev === "minor"
          ? "minor"
          : "major";
    const catMeta = resolveIssueCategory(issue);
    byPage[pageNum].push({
      index: 0,
      badgeCode: "",
      pageNum,
      bbox: issue.bbox || null,
      categoryKey: catMeta.key,
      category: catMeta.label,
      categoryMeta: catMeta,
      severity: sev,
      foundText: String(issue.originalText || "").trim(),
      fixText: String(issue.suggestedText || "").trim(),
      whyText: String(issue.explanation || "").trim(),
      markType: "ai",
      resolved: Boolean(issue.resolved),
    });
  }

  for (const mark of customMarks || []) {
    const pageNum = Math.max(1, Number(mark.page || 1));
    if (!byPage[pageNum]) byPage[pageNum] = [];
    const catMeta = CATEGORY_CATALOG.manual;
    byPage[pageNum].push({
      index: 0,
      badgeCode: "",
      pageNum,
      bbox: { x: mark.x, y: mark.y, w: mark.w, h: mark.h },
      categoryKey: catMeta.key,
      category: mark.type === "highlight" ? "Highlight Note" : "Manual Note",
      categoryMeta: catMeta,
      severity: "manual",
      foundText: "",
      fixText: "",
      whyText: String(mark.comment || "").trim(),
      markType: mark.type,
      resolved: false,
    });
  }

  let srcDoc: Awaited<ReturnType<typeof PDFDocument.load>> | null = null;
  let srcPages: any[] = [];
  if (sourcePdfBytes) {
    srcDoc = await PDFDocument.load(sourcePdfBytes, { ignoreEncryption: true });
    srcPages = srcDoc.getPages();
  }

  const pageKeys = Object.keys(byPage).map(Number);
  const totalPages = Math.max(
    1,
    srcPages.length || 0,
    totalPagesHint || 0,
    pageKeys.length > 0 ? Math.max(...pageKeys) : 1
  );

  const globalCategorySeq: Record<string, number> = {};
  const allAnnotationsOrdered: ExportAnnotation[] = [];

  for (let p = 1; p <= totalPages; p++) {
    const list = byPage[p];
    if (!list || list.length === 0) continue;
    list.sort((a, b) => (a.bbox?.y ?? 100) - (b.bbox?.y ?? 100) || (a.bbox?.x ?? 0) - (b.bbox?.x ?? 0));
    list.forEach((ann, idx) => {
      ann.index = idx + 1;
      const codePrefix = ann.categoryMeta.code;
      globalCategorySeq[codePrefix] = (globalCategorySeq[codePrefix] || 0) + 1;
      ann.badgeCode = `${codePrefix}-${globalCategorySeq[codePrefix]}`;
      allAnnotationsOrdered.push(ann);
    });
  }

  const outDoc = await PDFDocument.create();
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);

  // Match Page 1 Cover dimensions EXACTLY to the exported book page size (zero mismatch!)
  let firstOrigW = 595;
  let firstOrigH = 842;
  if (srcPages[0]) {
    const crop0 = srcPages[0].getCropBox();
    firstOrigW = crop0.width || 595;
    firstOrigH = crop0.height || 842;
  }
  const firstMetrics = computePageScaleMetrics(firstOrigW, 1.0, fontBold);
  const coverW = firstOrigW + firstMetrics.panelW;
  const coverH = firstOrigH;

  drawExecutiveCoverPage({
    outDoc,
    rgb,
    fontBold,
    fontRegular,
    coverW,
    coverH,
    scale: firstMetrics.s,
    documentTitle,
    classLevel,
    subject,
    language,
    totalSourcePages: totalPages,
    allAnnotations: allAnnotationsOrdered,
  });

  const SLATE_BG = rgb(0.976, 0.982, 0.99);
  const DIVIDER_COLOR = rgb(0.8, 0.835, 0.882);
  const BORDER_LIGHT = rgb(0.875, 0.902, 0.937);
  const TERRACOTTA = rgb(0.847, 0.357, 0.165);
  const INK_DARK = rgb(0.06, 0.09, 0.16);
  const INK_BODY = rgb(0.2, 0.255, 0.333);
  const INK_MUTED = rgb(0.42, 0.475, 0.56);
  const INK_FOUND = rgb(0.6, 0.11, 0.11);
  const INK_FIX = rgb(0.086, 0.4, 0.2);

  type PageMetricsSet = ReturnType<typeof computePageScaleMetrics>;

  interface MeasuredCard {
    ann: ExportAnnotation;
    height: number;
    desiredAnchorY: number;
    anchorOffsetFromTop: number;
    bx: number;
    bw: number;
    bh: number;
    byFromBottom: number;
    bCenterY: number;
    bUnderlineY: number;
    unicodePng?: Uint8Array;
    vectorFields?: Array<{
      label: string;
      lines: string[];
      color: ReturnType<typeof rgb>;
      bold: boolean;
    }>;
  }

  const measureCards = async (
    anns: ExportAnnotation[],
    origW: number,
    origH: number,
    m: PageMetricsSet
  ): Promise<MeasuredCard[]> => {
    const result: MeasuredCard[] = [];
    for (const ann of anns) {
      const bx = ann.bbox ? (ann.bbox.x / 100) * origW : 0;
      const bw = ann.bbox ? (ann.bbox.w / 100) * origW : 0;
      const bh = ann.bbox ? (ann.bbox.h / 100) * origH : 0;
      const byFromBottom = ann.bbox
        ? (1 - (ann.bbox.y + ann.bbox.h) / 100) * origH
        : origH - m.headerBarH - 28 * m.s;
      const bCenterY = byFromBottom + bh / 2;
      const bUnderlineY = Math.max(2, byFromBottom + bh * 0.08);

      let unicodeRender: { pngBytes: Uint8Array; heightPt: number } | null = null;
      if (hasNonAsciiText(ann)) {
        unicodeRender = await renderUnicodeCardToPng(ann, m);
      }

      if (unicodeRender) {
        result.push({
          ann,
          height: unicodeRender.heightPt,
          desiredAnchorY: bCenterY,
          anchorOffsetFromTop: m.cardHeaderH / 2,
          bx,
          bw,
          bh,
          byFromBottom,
          bCenterY,
          bUnderlineY,
          unicodePng: unicodeRender.pngBytes,
        });
      } else {
        const textMaxW = Math.max(36, m.cardW - m.cardAccentW - m.cardPadX * 2 - m.labelColW - 2);
        const vectorFields: Array<{
          label: string;
          lines: string[];
          color: ReturnType<typeof rgb>;
          bold: boolean;
        }> = [];

        if (ann.foundText) {
          const lines = wrapTextByFontWidth(`"${ann.foundText}"`, fontRegular, m.fontBody, textMaxW);
          if (lines.length > 0) {
            vectorFields.push({ label: "Found:", lines, color: INK_FOUND, bold: false });
          }
        }
        if (ann.fixText) {
          const lines = wrapTextByFontWidth(ann.fixText, fontBold, m.fontBody, textMaxW);
          if (lines.length > 0) {
            vectorFields.push({ label: "Fix:", lines, color: INK_FIX, bold: true });
          }
        }
        if (ann.whyText) {
          const lines = wrapTextByFontWidth(ann.whyText, fontRegular, m.fontBody, textMaxW);
          if (lines.length > 0) {
            vectorFields.push({
              label: ann.markType === "ai" ? "Why:" : "Note:",
              lines,
              color: INK_BODY,
              bold: false,
            });
          }
        }

        const bodyH = vectorFields.reduce(
          (sum, f, idx) => sum + f.lines.length * m.bodyLineH + (idx < vectorFields.length - 1 ? m.fieldGap : 0),
          0
        );
        const minCardH = m.cardHeaderH + m.cardPadY * 2 + m.bodyLineH;
        const height = Math.max(minCardH, m.cardHeaderH + m.cardPadY + bodyH + m.cardPadY);

        result.push({
          ann,
          height,
          desiredAnchorY: bCenterY,
          anchorOffsetFromTop: m.cardHeaderH / 2,
          bx,
          bw,
          bh,
          byFromBottom,
          bCenterY,
          bUnderlineY,
          vectorFields,
        });
      }
    }
    return result;
  };

  const drawHighlightMark = (
    targetPage: any,
    card: MeasuredCard,
    origW: number,
    origH: number,
    m: PageMetricsSet,
    showOverflowRefBadge: boolean
  ) => {
    const { ann } = card;
    if (!ann.bbox) return;
    const palette = getAnnotationPalette(ann);
    const accentColor = rgb(palette.accent[0], palette.accent[1], palette.accent[2]);

    if (ann.markType === "circle") {
      targetPage.drawCircle({
        x: card.bx + card.bw / 2,
        y: card.bCenterY,
        size: Math.max(card.bw, card.bh) / 2,
        borderWidth: Math.max(0.95, 1.3 * m.s),
        borderColor: accentColor,
        opacity: 0.9,
      });
    } else if (ann.markType === "square") {
      targetPage.drawRectangle({
        x: card.bx,
        y: card.byFromBottom,
        width: card.bw,
        height: card.bh,
        borderWidth: Math.max(0.95, 1.3 * m.s),
        borderColor: accentColor,
        opacity: 0.9,
      });
    } else if (ann.markType === "highlight") {
      targetPage.drawRectangle({
        x: card.bx,
        y: card.byFromBottom,
        width: card.bw,
        height: card.bh,
        color: rgb(1, 0.92, 0.25),
        opacity: 0.35,
      });
    } else {
      targetPage.drawRectangle({
        x: Math.max(0, card.bx - 1),
        y: card.byFromBottom,
        width: Math.max(6, card.bw + 2),
        height: Math.max(6, card.bh),
        color: accentColor,
        opacity: 0.13,
      });
      targetPage.drawLine({
        start: { x: Math.max(0, card.bx - 1), y: card.bUnderlineY },
        end: { x: Math.min(origW - 2, card.bx + card.bw + 1), y: card.bUnderlineY },
        color: accentColor,
        thickness: Math.max(0.95, 1.3 * m.s),
        opacity: 0.92,
      });
    }

    // Only overflowed marks (whose explanation card lives on the continuation sheet) receive a tiny reference code
    if (showOverflowRefBadge) {
      const refText = toWinAnsiSafe(ann.badgeCode);
      const refSize = Math.max(4.4, 5.4 * m.s);
      const refW = fontBold.widthOfTextAtSize(refText, refSize) + 5 * m.s;
      const refH = Math.max(7.2, 8.8 * m.s);
      const refX = Math.min(origW - refW - 2, Math.max(2, card.bx + card.bw + 2));
      const refY = Math.min(origH - refH - 2, Math.max(2, card.bCenterY - refH / 2));
      targetPage.drawRectangle({
        x: refX,
        y: refY,
        width: refW,
        height: refH,
        color: accentColor,
      });
      targetPage.drawText(refText, {
        x: refX + (refW - fontBold.widthOfTextAtSize(refText, refSize)) / 2,
        y: refY + refH * 0.25,
        size: refSize,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    }
  };

  const drawEditorialCard = async (
    targetPage: any,
    card: MeasuredCard,
    cardX: number,
    cardTopY: number,
    m: PageMetricsSet
  ) => {
    const { ann } = card;
    const palette = getAnnotationPalette(ann);
    const accentColor = rgb(palette.accent[0], palette.accent[1], palette.accent[2]);
    const softBgColor = rgb(palette.softBg[0], palette.softBg[1], palette.softBg[2]);
    const cardBottomY = cardTopY - card.height;

    if (card.unicodePng) {
      const embeddedImg = await outDoc.embedPng(card.unicodePng);
      targetPage.drawImage(embeddedImg, {
        x: cardX,
        y: cardBottomY,
        width: m.cardW,
        height: card.height,
      });
      return;
    }

    targetPage.drawRectangle({
      x: cardX,
      y: cardBottomY,
      width: m.cardW,
      height: card.height,
      color: rgb(1, 1, 1),
      borderColor: BORDER_LIGHT,
      borderWidth: 0.7,
    });

    targetPage.drawRectangle({
      x: cardX + m.cardAccentW,
      y: cardTopY - m.cardHeaderH,
      width: m.cardW - m.cardAccentW - 0.5,
      height: m.cardHeaderH - 0.5,
      color: softBgColor,
    });
    targetPage.drawLine({
      start: { x: cardX + m.cardAccentW, y: cardTopY - m.cardHeaderH },
      end: { x: cardX + m.cardW, y: cardTopY - m.cardHeaderH },
      color: BORDER_LIGHT,
      thickness: 0.45,
    });

    targetPage.drawRectangle({
      x: cardX,
      y: cardBottomY,
      width: m.cardAccentW,
      height: card.height,
      color: accentColor,
    });

    const badgeText = toWinAnsiSafe(ann.badgeCode);
    const badgeFontSize = Math.max(4.4, 5.8 * m.ds);
    const badgeW = Math.max(14 * m.s, fontBold.widthOfTextAtSize(badgeText, badgeFontSize) + 6 * m.s);
    const badgeH = Math.max(7.6, Math.min(m.cardHeaderH - 3, 10.2 * m.ds));
    const badgeX = cardX + m.cardAccentW + m.cardPadX - 1.5;
    const badgeY = cardTopY - m.cardHeaderH + (m.cardHeaderH - badgeH) / 2;

    targetPage.drawRectangle({
      x: badgeX,
      y: badgeY,
      width: badgeW,
      height: badgeH,
      color: accentColor,
    });
    targetPage.drawText(badgeText, {
      x: badgeX + (badgeW - fontBold.widthOfTextAtSize(badgeText, badgeFontSize)) / 2,
      y: badgeY + badgeH * 0.26,
      size: badgeFontSize,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    const statusFontSize = Math.max(4.2, 5.5 * m.ds);
    const statusW = fontBold.widthOfTextAtSize(palette.statusLabel, statusFontSize);
    const statusX = cardX + m.cardW - m.cardPadX - statusW;
    targetPage.drawText(palette.statusLabel, {
      x: statusX,
      y: cardTopY - m.cardHeaderH + m.cardHeaderH * 0.34,
      size: statusFontSize,
      font: fontBold,
      color: accentColor,
    });

    const titleX = badgeX + badgeW + 4 * m.s;
    const maxTitleW = Math.max(20, statusX - titleX - 4);
    let catTitle = toWinAnsiSafe(ann.category) || "Editorial Review";
    while (catTitle.length > 4 && fontBold.widthOfTextAtSize(catTitle, m.fontTitle) > maxTitleW) {
      catTitle = `${catTitle.slice(0, -4)}...`;
    }
    targetPage.drawText(catTitle, {
      x: titleX,
      y: cardTopY - m.cardHeaderH + m.cardHeaderH * 0.32,
      size: m.fontTitle,
      font: fontBold,
      color: INK_DARK,
    });

    const fields = card.vectorFields || [];
    let cursorY = cardTopY - m.cardHeaderH - m.cardPadY - m.fontBody + 0.8;
    const labelX = cardX + m.cardAccentW + m.cardPadX;
    const valueX = labelX + m.labelColW;

    for (let fi = 0; fi < fields.length; fi++) {
      const field = fields[fi];
      targetPage.drawText(field.label, {
        x: labelX,
        y: cursorY,
        size: m.fontLabel,
        font: fontBold,
        color: INK_MUTED,
      });

      const textFont = field.bold ? fontBold : fontRegular;
      for (const line of field.lines) {
        targetPage.drawText(line, {
          x: valueX,
          y: cursorY,
          size: m.fontBody,
          font: textFont,
          color: field.color,
        });
        cursorY -= m.bodyLineH;
      }

      if (fi < fields.length - 1) cursorY -= m.fieldGap;
    }
  };

  const pageMetrics: PageExportMetrics[] = [];

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    let origW = 595;
    let origH = 842;
    let embeddedPage: any = null;

    if (srcDoc && srcPages[pageIdx]) {
      const srcPage = srcPages[pageIdx];
      const crop = srcPage.getCropBox();
      origW = crop.width;
      origH = crop.height;
      const hasContents = Boolean(srcPage.node?.Contents?.());
      if (hasContents) {
        try {
          const ep = await outDoc.embedPage(srcPage, {
            left: crop.x,
            bottom: crop.y,
            right: crop.x + crop.width,
            top: crop.y + crop.height,
          });
          if (ep) {
            embeddedPage = ep;
            origW = ep.width;
            origH = ep.height;
          }
        } catch (err) {
          console.warn(`Could not embed page ${pageIdx + 1}:`, err);
        }
      }
    }

    const pageNum = pageIdx + 1;
    const pageAnns = byPage[pageNum] || [];

    // Step 1: Fill the ENTIRE right-side height cleanly first (adaptive density before any bottom growth!)
    const baseMetrics = computePageScaleMetrics(origW, 1.0, fontBold);
    const topPad = Math.max(6, Math.round(8 * baseMetrics.s));
    const bottomLimit = Math.max(8, Math.round(10 * baseMetrics.s));
    const baseUsableH = Math.max(60, origH - baseMetrics.headerBarH - topPad - bottomLimit);

    let chosenMetrics = baseMetrics;
    let measuredCards = await measureCards(pageAnns, origW, origH, baseMetrics);
    let chosenDensity = 1.0;

    const totalStackHeight = (cards: MeasuredCard[], gap: number) =>
      cards.reduce((sum, c, idx) => sum + c.height + (idx > 0 ? gap : 0), 0);

    let stackH = totalStackHeight(measuredCards, baseMetrics.cardGap);
    if (stackH > baseUsableH) {
      let fitFound = false;
      for (const tryDensity of [0.9, 0.82]) {
        const tryM = computePageScaleMetrics(origW, tryDensity, fontBold);
        const tryCards = await measureCards(pageAnns, origW, origH, tryM);
        const tryH = totalStackHeight(tryCards, tryM.cardGap);
        if (tryH <= baseUsableH) {
          chosenMetrics = tryM;
          measuredCards = tryCards;
          chosenDensity = tryDensity;
          stackH = tryH;
          fitFound = true;
          break;
        }
      }
      if (!fitFound) {
        // Right sidebar is genuinely full — keep crisp 0.85 density and extend ONLY bottom height!
        chosenDensity = 0.85;
        chosenMetrics = computePageScaleMetrics(origW, chosenDensity, fontBold);
        measuredCards = await measureCards(pageAnns, origW, origH, chosenMetrics);
        stackH = totalStackHeight(measuredCards, chosenMetrics.cardGap);
      }
    }

    const m = chosenMetrics;
    // STRICTLY FIXED WIDTH (matches Page 1 Cover); ONLY extend bottom height when right sidebar is genuinely full!
    const extraBottomH = stackH > baseUsableH ? Math.ceil(stackH - baseUsableH + 4 * m.s) : 0;

    // Shift book-page highlight coordinates up by extraBottomH so book page stays 1:1 at the top
    if (extraBottomH > 0) {
      for (const card of measuredCards) {
        card.byFromBottom += extraBottomH;
        card.bCenterY += extraBottomH;
        card.bUnderlineY += extraBottomH;
        card.desiredAnchorY += extraBottomH;
      }
    }

    const panelW = m.panelW;
    const outW = origW + panelW;
    const outH = origH + extraBottomH;
    const topLimit = outH - m.headerBarH - topPad;

    const layout = layoutRightPanelCards(measuredCards, topLimit, bottomLimit, m.cardGap, 0);
    const newPage = outDoc.addPage([outW, outH]);

    let straightConnectors = 0;
    let elbowConnectors = 0;

    // 1. Right-side editorial background (full height including any bottom extension)
    newPage.drawRectangle({
      x: origW,
      y: 0,
      width: panelW,
      height: outH,
      color: SLATE_BG,
    });

    // Subtle light backdrop below book page ONLY when extraBottomH > 0
    if (extraBottomH > 0) {
      newPage.drawRectangle({
        x: 0,
        y: 0,
        width: origW,
        height: extraBottomH,
        color: rgb(0.958, 0.965, 0.976),
      });
    }

    // 2. Original book page embedded 1:1 at the TOP (ZERO top gap; bottom stays 0 unless overflow required)
    if (embeddedPage) {
      newPage.drawPage(embeddedPage, {
        x: 0,
        y: extraBottomH,
        width: origW,
        height: origH,
      });
    }

    // Clean thin bottom hairline under book page ONLY when bottom height was extended
    if (extraBottomH > 0) {
      newPage.drawLine({
        start: { x: 0, y: extraBottomH },
        end: { x: origW, y: extraBottomH },
        color: DIVIDER_COLOR,
        thickness: Math.max(0.65, 0.85 * m.s),
      });
    }

    // 3. Subtle divider line between original page and right panel
    newPage.drawLine({
      start: { x: origW, y: 0 },
      end: { x: origW, y: outH },
      color: DIVIDER_COLOR,
      thickness: Math.max(0.7, 0.95 * m.s),
    });

    // 4. Clean right-panel header strip (dynamically sized so left & right labels NEVER overlap)
    newPage.drawRectangle({
      x: origW + 0.5,
      y: outH - m.headerBarH,
      width: panelW - 0.5,
      height: m.headerBarH,
      color: rgb(1, 1, 1),
    });
    newPage.drawLine({
      start: { x: origW, y: outH - m.headerBarH },
      end: { x: outW, y: outH - m.headerBarH },
      color: BORDER_LIGHT,
      thickness: 0.6,
    });

    const leftHeaderStr = "CORRECTIONS";
    const summaryStr =
      pageAnns.length === 0
        ? `Page ${pageNum} of ${totalPages}  |  Clean`
        : `Page ${pageNum} of ${totalPages}  |  ${pageAnns.length} ${pageAnns.length === 1 ? "issue" : "issues"}`;

    let headerFontSize = Math.max(4.8, 6.8 * m.s);
    const maxHeaderInnerW = Math.max(40, panelW - m.gutterW - m.padRight);
    while (
      headerFontSize > 4.0 &&
      fontBold.widthOfTextAtSize(leftHeaderStr, headerFontSize) +
        fontBold.widthOfTextAtSize(summaryStr, headerFontSize) +
        8 >
        maxHeaderInnerW
    ) {
      headerFontSize -= 0.3;
    }

    const headerTextY = outH - m.headerBarH + (m.headerBarH - headerFontSize) / 2 + 0.5;
    newPage.drawText(leftHeaderStr, {
      x: origW + m.gutterW,
      y: headerTextY,
      size: headerFontSize,
      font: fontBold,
      color: INK_MUTED,
    });

    const summaryW = fontBold.widthOfTextAtSize(summaryStr, headerFontSize);
    newPage.drawText(summaryStr, {
      x: outW - m.padRight - summaryW,
      y: headerTextY,
      size: headerFontSize,
      font: fontBold,
      color: pageAnns.length > 0 ? TERRACOTTA : rgb(0.09, 0.62, 0.29),
    });

    if (layout.placements.length === 0) {
      newPage.drawText("No editorial corrections on this page.", {
        x: origW + m.gutterW,
        y: outH - m.headerBarH - Math.round(20 * m.s),
        size: Math.max(5.5, 7.4 * m.s),
        font: fontRegular,
        color: INK_MUTED,
      });
      pageMetrics.push({
        origW,
        origH,
        outW,
        outH,
        extraBottomH: 0,
        columnCount: 1,
        cardCount: 0,
        overflowCardCount: 0,
        continuationPages: 0,
        densityScale: chosenDensity,
        straightConnectors: 0,
        elbowConnectors: 0,
        elbowLaneCount: 0,
      });
      continue;
    }

    // 5. Plan ALL connectors first so overlapping elbow shafts get dedicated non-overlapping lanes
    //    strictly outside the arrowhead zone (eliminates crossing shafts & mis-shaped arrowheads!)
    const cardX = origW + m.gutterW;
    const lineEndX = cardX - 1;
    const arrowLen = Math.max(3.2, 4.2 * m.s);
    const arrowSpread = Math.max(2.1, 2.8 * m.s);
    const lineThickness = Math.max(0.9, 1.2 * m.s);
    const arrowThickness = Math.max(0.95, 1.25 * m.s);
    const lineOpacity = 0.88;

    const laneMinX = origW + Math.max(3.5, 4.5 * m.s);
    const laneMaxX = Math.max(laneMinX, lineEndX - arrowLen - Math.max(3.5, 4.5 * m.s));

    interface PlannedConnector {
      idx: number;
      isStraight: boolean;
      lineStartX: number;
      lineStartY: number;
      targetY: number;
      accentColor: ReturnType<typeof rgb>;
    }

    const plannedConnectors: PlannedConnector[] = [];
    const elbowInputs: Array<{ id: number; yStart: number; yEnd: number }> = [];

    for (let i = 0; i < layout.placements.length; i++) {
      const placement = layout.placements[i];
      const card = placement.item;
      const { ann } = card;
      const palette = getAnnotationPalette(ann);
      const accentColor = rgb(palette.accent[0], palette.accent[1], palette.accent[2]);
      const cardTopY = placement.topY;
      const cardBottomY = cardTopY - card.height;
      const cardAnchorY = cardTopY - card.anchorOffsetFromTop;

      // Draw clean highlight on book page (NO code pills on book page — every item has a real arrow!)
      drawHighlightMark(newPage, card, origW, outH, m, false);

      if (ann.bbox) {
        const lineStartX = Math.min(origW - 1, card.bx + card.bw + 1);
        const lineStartY = card.bCenterY;
        const cardEdgePad = Math.max(3.5, 5 * m.s);
        const landsDirectlyOnCard =
          lineStartY >= cardBottomY + cardEdgePad && lineStartY <= cardTopY - cardEdgePad;
        const targetY = landsDirectlyOnCard ? lineStartY : cardAnchorY;
        const isStraight = Math.abs(targetY - lineStartY) <= 1.5;

        plannedConnectors.push({
          idx: i,
          isStraight,
          lineStartX,
          lineStartY,
          targetY,
          accentColor,
        });
        if (!isStraight) {
          elbowInputs.push({ id: i, yStart: lineStartY, yEnd: targetY });
        }
      }
    }

    const { laneCount: elbowLaneCount, xById: elbowLaneX } = assignNonOverlappingElbowLanes(
      elbowInputs,
      laneMinX,
      laneMaxX,
      Math.max(2.5, 3.5 * m.s)
    );

    // Draw elbows first, then straight arrows on top — with Round line caps for crisp, perfectly shaped corners & arrowheads
    const drawOrder = [
      ...plannedConnectors.filter((c) => !c.isStraight),
      ...plannedConnectors.filter((c) => c.isStraight),
    ];

    for (const conn of drawOrder) {
      if (conn.isStraight) {
        straightConnectors += 1;
        const y = conn.targetY;
        newPage.drawLine({
          start: { x: conn.lineStartX, y },
          end: { x: lineEndX - 0.6, y },
          color: conn.accentColor,
          thickness: lineThickness,
          opacity: lineOpacity,
          lineCap: LineCapStyle.Round,
        });
      } else {
        elbowConnectors += 1;
        const channelX = elbowLaneX.get(conn.idx) ?? (laneMinX + laneMaxX) / 2;

        newPage.drawLine({
          start: { x: conn.lineStartX, y: conn.lineStartY },
          end: { x: channelX, y: conn.lineStartY },
          color: conn.accentColor,
          thickness: lineThickness,
          opacity: lineOpacity,
          lineCap: LineCapStyle.Round,
        });
        newPage.drawLine({
          start: { x: channelX, y: conn.lineStartY },
          end: { x: channelX, y: conn.targetY },
          color: conn.accentColor,
          thickness: lineThickness,
          opacity: lineOpacity,
          lineCap: LineCapStyle.Round,
        });
        newPage.drawLine({
          start: { x: channelX, y: conn.targetY },
          end: { x: lineEndX - 0.6, y: conn.targetY },
          color: conn.accentColor,
          thickness: lineThickness,
          opacity: lineOpacity,
          lineCap: LineCapStyle.Round,
        });
      }

      // Crisp symmetric chevron arrowhead (guaranteed >= 3.5pt clear of all vertical lanes!)
      newPage.drawLine({
        start: { x: lineEndX - arrowLen, y: conn.targetY + arrowSpread },
        end: { x: lineEndX, y: conn.targetY },
        color: conn.accentColor,
        thickness: arrowThickness,
        opacity: 0.95,
        lineCap: LineCapStyle.Round,
      });
      newPage.drawLine({
        start: { x: lineEndX - arrowLen, y: conn.targetY - arrowSpread },
        end: { x: lineEndX, y: conn.targetY },
        color: conn.accentColor,
        thickness: arrowThickness,
        opacity: 0.95,
        lineCap: LineCapStyle.Round,
      });
    }

    // 6. Draw all editorial cards cleanly inside the single fixed-width right column
    for (const placement of layout.placements) {
      await drawEditorialCard(newPage, placement.item, cardX, placement.topY, m);
    }

    pageMetrics.push({
      origW,
      origH,
      outW,
      outH,
      extraBottomH,
      columnCount: 1,
      cardCount: measuredCards.length,
      overflowCardCount: 0,
      continuationPages: 0,
      densityScale: chosenDensity,
      straightConnectors,
      elbowConnectors,
      elbowLaneCount,
    });
  }

  const pdfBytes = await outDoc.save();
  return { pdfBytes, pageMetrics };
}
