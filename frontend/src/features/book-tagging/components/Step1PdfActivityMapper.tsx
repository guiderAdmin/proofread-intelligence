"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  BoxSelect,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
  MessageSquareText,
  Sparkles,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Document, Page, pdfjs } from "react-pdf";
import { textContentWords } from "@shared/lib/text-geometry.js";
import type {
  ActivityBoundingBox,
  ActivityLabelKind,
  ActivityLabelRuleRecord,
  ActivityMatchStrategy,
  ExtractedActivityBlock,
  PositionAnchor,
} from "../types";

if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc =
    (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/pdf.worker.min.js";
}

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

const FORMAT_OPTIONS = [
  "Fill-in-the-blanks",
  "MCQ / Tick the Correct",
  "True / False",
  "Match the Following",
  "Draw / Colour / Paste",
  "Hands-on Activity",
  "Observation / Experiment",
  "Discussion / Roleplay",
  "Short Q&A / Writing",
  "Table / Grid Worksheet",
  "Boilerplate / Noise",
];

interface DraftMappedBox {
  pageNumber: number;
  box: ActivityBoundingBox;
  extractedText: string;
  suggestedTitle: string;
}

export interface Step1PdfActivityMapperProps {
  pdfSource: string | { data: Uint8Array } | null;
  proofreaderBookId?: string | null;
  structuredMarkdown?: string;
  filename: string;
  totalPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  pageBlocks: ExtractedActivityBlock[];
  excludedBlockIds: Set<string>;
  selectedBlockId?: string | null;
  onSelectBlock?: (block: ExtractedActivityBlock) => void;
  onSaveSupervisedLabel: (payload: {
    title: string;
    sampleExcerpt?: string;
    rawText?: string;
    sampleBox?: ActivityBoundingBox;
    activityFormat?: string;
    labelKind: ActivityLabelKind;
    matchStrategy: ActivityMatchStrategy;
    themeKeywords?: string[];
    mappedBlock?: {
      id?: string;
      pageNumber: number;
      rawText: string;
      positionAnchor?: PositionAnchor;
      box?: ActivityBoundingBox;
    };
  }) => Promise<ActivityLabelRuleRecord | null>;
}

function inferPositionAnchor(box: ActivityBoundingBox): PositionAnchor {
  const height = box.ymax - box.ymin;
  if (height >= 720) return "full_sheet";
  if (box.ymin <= 260) return "top";
  if (box.ymin >= 620) return "end";
  return "middle";
}

function suggestTitleFromText(text: string): string {
  const firstLine = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 3);
  if (!firstLine) return "Mapped Activity Pattern";
  return firstLine.slice(0, 60);
}

/** Client-side live structural format analyzer so the reviewer sees what format traits are captured */
function detectClientFormatTraits(text: string): {
  suggestedFormat: string;
  traits: string[];
} {
  const traits: string[] = [];
  const lower = String(text || "").toLowerCase();
  const hasBlanks = /_{2,}|\.{4,}|\bblank(s)?\b|रिक्त\s*स्थान/i.test(text);
  const hasNumbered = /(?:^|\s)(?:\d{1,2}[.)]|q\s*\d{1,2}[.:)]|\([ivx]{1,4}\))\s+/im.test(text);
  const hasOptions = /(?:^|\s)(?:\([a-d]\)|[a-d]\)|☐|○|□|\[\s?\])\s+/im.test(text);
  const hasQuestions = /\?/.test(text);
  const hasTrueFalse = /\b(true\s*[/or]+\s*false|t\s*\/\s*f)\b/i.test(lower);
  const hasMatch = /\b(match\s+the\s+following|column\s+a|match\s+each)\b/i.test(lower);
  const isVisual = /\b(draw|colour|color|paste|stick|sketch|paint|trace)\b/i.test(lower);
  const isObserve = /\b(observe|experiment|measure|test|collect|record|compare)\b/i.test(lower);
  const isDiscuss = /\b(discuss|share|talk|roleplay|act\s+out|partner|group)\b/i.test(lower);

  if (hasBlanks) traits.push("Blanks (___)");
  if (hasNumbered) traits.push("Numbered Items");
  if (hasOptions) traits.push("Option Markers");
  if (hasQuestions) traits.push("Questions (?)");
  if (hasTrueFalse) traits.push("True / False");
  if (hasMatch) traits.push("Column Match");
  if (isVisual) traits.push("Visual / Draw");
  if (isObserve) traits.push("Observe / Lab");
  if (isDiscuss) traits.push("Discuss / Share");

  let suggestedFormat = "Hands-on Activity";
  if (hasBlanks) suggestedFormat = "Fill-in-the-blanks";
  else if (hasTrueFalse) suggestedFormat = "True / False";
  else if (hasMatch) suggestedFormat = "Match the Following";
  else if (hasOptions) suggestedFormat = "MCQ / Tick the Correct";
  else if (isVisual) suggestedFormat = "Draw / Colour / Paste";
  else if (isObserve) suggestedFormat = "Observation / Experiment";
  else if (isDiscuss) suggestedFormat = "Discussion / Roleplay";
  else if (hasNumbered && hasQuestions) suggestedFormat = "Short Q&A / Writing";

  return { suggestedFormat, traits };
}

function extractPageMarkdownFallback(markdown: string | undefined, pageNumber: number): string {
  if (!markdown) return "";
  const regex = new RegExp(`##\\s+Page\\s+${pageNumber}\\b[\\s\\S]*?(?=\\n##\\s+Page\\s+\\d+|$)`, "i");
  const match = markdown.match(regex);
  return match ? match[0].replace(/^##\s+Page\s+\d+[^\n]*\n?/, "").trim() : "";
}

export const Step1PdfActivityMapper: React.FC<Step1PdfActivityMapperProps> = ({
  pdfSource,
  proofreaderBookId,
  structuredMarkdown,
  filename,
  totalPages,
  currentPage,
  onPageChange,
  pageBlocks,
  excludedBlockIds,
  selectedBlockId,
  onSelectBlock,
  onSaveSupervisedLabel,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pdfNumPages, setPdfNumPages] = useState<number>(0);
  const [pageDims, setPageDims] = useState<{ w: number; h: number } | null>(null);
  const [drawMode, setDrawMode] = useState(true);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  const [draft, setDraft] = useState<DraftMappedBox | null>(null);
  const [labelKind, setLabelKind] = useState<ActivityLabelKind>("include_activity");
  const [matchStrategy, setMatchStrategy] = useState<ActivityMatchStrategy>("format");
  const [draftTitle, setDraftTitle] = useState("");
  const [draftFormat, setDraftFormat] = useState("Fill-in-the-blanks");
  const [draftExcerpt, setDraftExcerpt] = useState("");
  const [themeKeywordsText, setThemeKeywordsText] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const loadedPdfPageRef = useRef<{ pageNum: number; page: any; textContent?: any } | null>(null);

  const effectiveTotalPages = Math.max(1, totalPages || 1, pdfNumPages || 0);
  const baseWidth = 420;
  const pageWidth = Math.round(baseWidth * zoom);
  const pageHeight = useMemo(() => {
    if (!pageDims || !pageDims.w) return undefined;
    return Math.round((pageWidth * pageDims.h) / pageDims.w);
  }, [pageDims, pageWidth]);

  useEffect(() => {
    setDragStart(null);
    setDragCurrent(null);
  }, [currentPage]);

  const liveTraits = useMemo(
    () => detectClientFormatTraits(draftExcerpt || draft?.extractedText || ""),
    [draftExcerpt, draft?.extractedText]
  );

  const toNormalizedPoint = useCallback((clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const nx = Math.max(0, Math.min(1000, ((clientX - rect.left) / rect.width) * 1000));
    const ny = Math.max(0, Math.min(1000, ((clientY - rect.top) / rect.height) * 1000));
    return { x: Math.round(nx), y: Math.round(ny) };
  }, []);

  const extractTextInNormalizedBox = useCallback(
    async (pageNumber: number, box: ActivityBoundingBox): Promise<string> => {
      const { ymin, xmin, ymax, xmax } = box;
      const cached = loadedPdfPageRef.current;
      if (cached && cached.pageNum === pageNumber && cached.page?.getTextContent) {
        try {
          const tc = cached.textContent || (await cached.page.getTextContent());
          cached.textContent = tc;
          const vp = cached.page.getViewport({ scale: 1 });
          const words = textContentWords(tc, vp);
          const inside = (words || []).filter((w: any) => {
            const cx = Number(w.xmin ?? w.x ?? 0) + Number(w.xmax ? (w.xmax - w.xmin) / 2 : (w.width || 0) / 2);
            const cy = Number(w.ymin ?? w.y ?? 0) + Number(w.ymax ? (w.ymax - w.ymin) / 2 : (w.height || 0) / 2);
            return cx >= xmin - 12 && cx <= xmax + 12 && cy >= ymin - 12 && cy <= ymax + 12;
          });
          if (inside.length > 0) {
            return inside
              .sort((a: any, b: any) => {
                const ay = Number(a.ymin ?? a.y ?? 0);
                const by = Number(b.ymin ?? b.y ?? 0);
                if (Math.abs(ay - by) > 10) return ay - by;
                return Number(a.xmin ?? a.x ?? 0) - Number(b.xmin ?? b.x ?? 0);
              })
              .map((w: any) => String(w.text || w.str || "").trim())
              .filter(Boolean)
              .join(" ")
              .replace(/\s+/g, " ")
              .trim();
          }
        } catch {
          // fallback below
        }
      }

      const md = extractPageMarkdownFallback(structuredMarkdown, pageNumber);
      if (md) {
        const lines = md.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length > 0) {
          const startIdx = Math.max(0, Math.floor((ymin / 1000) * lines.length));
          const endIdx = Math.min(lines.length, Math.max(startIdx + 1, Math.ceil((ymax / 1000) * lines.length)));
          return lines.slice(startIdx, endIdx).join(" ").trim();
        }
      }
      return "";
    },
    [structuredMarkdown]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawMode || e.button !== 0) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (pt) setDragCurrent(pt);
  };

  const handlePointerUp = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart || !dragCurrent) {
      setDragStart(null);
      setDragCurrent(null);
      return;
    }
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const xmin = Math.min(dragStart.x, dragCurrent.x);
    const xmax = Math.max(dragStart.x, dragCurrent.x);
    const ymin = Math.min(dragStart.y, dragCurrent.y);
    const ymax = Math.max(dragStart.y, dragCurrent.y);
    setDragStart(null);
    setDragCurrent(null);

    if (xmax - xmin < 25 || ymax - ymin < 18) return;

    const box: ActivityBoundingBox = { ymin, xmin, ymax, xmax };
    const extracted = await extractTextInNormalizedBox(currentPage, box);
    const suggested = suggestTitleFromText(extracted);
    const detected = detectClientFormatTraits(extracted);
    setDraft({
      pageNumber: currentPage,
      box,
      extractedText: extracted,
      suggestedTitle: suggested,
    });
    setLabelKind("include_activity");
    setMatchStrategy(detected.traits.length > 0 ? "format" : "theme");
    setDraftTitle(detected.traits.length > 0 ? `${detected.suggestedFormat} Format` : suggested);
    setDraftFormat(detected.suggestedFormat);
    setDraftExcerpt(extracted);
    setThemeKeywordsText("");
  };

  const handleSaveDraft = async () => {
    if (!draft || isSaving) return;
    setIsSaving(true);
    try {
      const cleanExcerpt = draftExcerpt.trim() || draft.extractedText || draftTitle.trim();
      const parsedThemeKeywords = themeKeywordsText
        .split(/[,;\n]+/)
        .map((k) => k.trim())
        .filter((k) => k.length >= 2);
      const saved = await onSaveSupervisedLabel({
        title: draftTitle.trim() || draft.suggestedTitle || "Mapped Activity Pattern",
        sampleExcerpt: cleanExcerpt,
        rawText: cleanExcerpt,
        sampleBox: draft.box,
        activityFormat: labelKind === "exclude_noise" ? "Boilerplate / Noise" : draftFormat,
        labelKind,
        matchStrategy,
        themeKeywords: parsedThemeKeywords.length > 0 ? parsedThemeKeywords : undefined,
        mappedBlock:
          labelKind === "include_activity"
            ? {
                pageNumber: draft.pageNumber,
                rawText: cleanExcerpt,
                positionAnchor: inferPositionAnchor(draft.box),
                box: draft.box,
              }
            : undefined,
      });
      if (saved) {
        setDraft(null);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const activeDragBox: ActivityBoundingBox | null = useMemo(() => {
    if (!dragStart || !dragCurrent) return null;
    return {
      ymin: Math.min(dragStart.y, dragCurrent.y),
      xmin: Math.min(dragStart.x, dragCurrent.x),
      ymax: Math.max(dragStart.y, dragCurrent.y),
      xmax: Math.max(dragStart.x, dragCurrent.x),
    };
  }, [dragStart, dragCurrent]);

  const pageMarkdownText = useMemo(
    () => extractPageMarkdownFallback(structuredMarkdown, currentPage),
    [structuredMarkdown, currentPage]
  );

  const boundedBlocks = useMemo(
    () =>
      pageBlocks.filter(
        (b) =>
          b.box &&
          Number.isFinite(b.box.xmin) &&
          Number.isFinite(b.box.ymin) &&
          Number.isFinite(b.box.xmax) &&
          Number.isFinite(b.box.ymax)
      ),
    [pageBlocks]
  );

  const renderOverlayStage = () => (
    <div
      ref={stageRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => void handlePointerUp(e)}
      className={`absolute inset-0 z-20 ${
        drawMode ? "cursor-crosshair" : "pointer-events-none"
      }`}
    >
      {boundedBlocks.map((block, idx) => {
        const box = block.box!;
        const isExcluded = excludedBlockIds.has(block.id);
        const isSelected = selectedBlockId === block.id;
        const isMemory = Boolean(block.memoryMatch);
        const isSupervised =
          block.detectionSource === "reviewer_mapped" ||
          block.detectionSource === "supervised_label";

        const colorCls = isExcluded
          ? "border-slate-300 border-dashed bg-slate-200/20 opacity-55"
          : isMemory
            ? "border-emerald-500 bg-emerald-500/10"
            : isSupervised
              ? "border-indigo-500 bg-indigo-500/10"
              : "border-[#D85B2A] bg-[#D85B2A]/10";

        const badgeCls = isExcluded
          ? "bg-slate-600 text-white"
          : isMemory
            ? "bg-emerald-600 text-white"
            : isSupervised
              ? "bg-indigo-600 text-white"
              : "bg-[#D85B2A] text-white";

        const strategyTag =
          block.matchedByStrategy === "format"
            ? "Format Match"
            : block.matchedByStrategy === "theme"
              ? "Theme Match"
              : block.matchedByStrategy === "hybrid"
                ? "Format+Theme"
                : null;

        return (
          <div
            key={block.id}
            onPointerDown={(e) => {
              if (!drawMode) e.stopPropagation();
            }}
            onClick={(e) => {
              if (!drawMode) {
                e.stopPropagation();
                onSelectBlock?.(block);
              }
            }}
            style={{
              top: `${box.ymin / 10}%`,
              left: `${box.xmin / 10}%`,
              width: `${(box.xmax - box.xmin) / 10}%`,
              height: `${(box.ymax - box.ymin) / 10}%`,
            }}
            className={`absolute rounded-lg border-2 transition-all ${
              drawMode ? "pointer-events-none" : "pointer-events-auto cursor-pointer"
            } ${colorCls} ${isSelected ? "ring-2 ring-offset-1 ring-[#D85B2A]" : ""}`}
          >
            <span
              className={`absolute -top-3 left-1.5 px-2 py-0.5 rounded-full text-[9.5px] font-bold shadow-2xs whitespace-nowrap ${badgeCls}`}
            >
              #{idx + 1} ·{" "}
              {strategyTag
                ? `${strategyTag}: ${(block.matchedLabelTitle || block.activityFormat).slice(0, 18)}`
                : isSupervised
                  ? block.matchedLabelTitle || "Supervised Map"
                  : isMemory
                    ? block.memoryMatch?.competencyCode || "Memory Match"
                    : block.title.slice(0, 22)}
            </span>
          </div>
        );
      })}

      {draft && draft.pageNumber === currentPage && (
        <div
          style={{
            top: `${draft.box.ymin / 10}%`,
            left: `${draft.box.xmin / 10}%`,
            width: `${(draft.box.xmax - draft.box.xmin) / 10}%`,
            height: `${(draft.box.ymax - draft.box.ymin) / 10}%`,
          }}
          className={`absolute rounded-lg border-2 pointer-events-none ${
            labelKind === "exclude_noise"
              ? "border-amber-500 bg-amber-500/15"
              : "border-[#D85B2A] bg-[#D85B2A]/15"
          }`}
        >
          <span
            className={`absolute -top-3 left-1.5 px-2 py-0.5 rounded-full text-[9.5px] font-bold text-white shadow-2xs ${
              labelKind === "exclude_noise" ? "bg-amber-600" : "bg-[#D85B2A]"
            }`}
          >
            {labelKind === "exclude_noise"
              ? "Training: Skip Noise"
              : matchStrategy === "format"
                ? "Training: By Format (Structure)"
                : matchStrategy === "theme"
                  ? "Training: By Theme (Meaning)"
                  : "Training: Format + Theme"}
          </span>
        </div>
      )}

      {activeDragBox && (
        <div
          style={{
            top: `${activeDragBox.ymin / 10}%`,
            left: `${activeDragBox.xmin / 10}%`,
            width: `${(activeDragBox.xmax - activeDragBox.xmin) / 10}%`,
            height: `${(activeDragBox.ymax - activeDragBox.ymin) / 10}%`,
          }}
          className="absolute rounded-lg border-2 border-dashed border-[#D85B2A] bg-[#D85B2A]/15 pointer-events-none"
        />
      )}
    </div>
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden flex flex-col">
      {/* Top Toolbar */}
      <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 flex-wrap bg-white">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            aria-label="Previous PDF page"
            className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-800 whitespace-nowrap">
            Page {currentPage} / {effectiveTotalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= effectiveTotalPages}
            onClick={() => onPageChange(Math.min(effectiveTotalPages, currentPage + 1))}
            aria-label="Next PDF page"
            className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawMode((prev) => !prev)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              drawMode
                ? "bg-[#D85B2A] border-[#D85B2A] text-white shadow-2xs"
                : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <BoxSelect className="h-3.5 w-3.5" />
            <span>{drawMode ? "Draw Box: ON" : "Draw Box"}</span>
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="text-[11px] font-bold text-slate-500 w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Draw instruction helper banner */}
      <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-600">
        <span>
          {drawMode
            ? "Drag a box over any activity to teach its structural Format (word-independent) or Theme."
            : "Enable Draw Box to map a new activity region directly on this page."}
        </span>
        <span className="font-bold text-slate-700 shrink-0">
          {pageBlocks.length} {pageBlocks.length === 1 ? "block" : "blocks"} on Pg {currentPage}
        </span>
      </div>

      {/* PDF Canvas Viewport */}
      <div className="bg-slate-100/75 p-4 flex justify-center overflow-auto max-h-[520px] custom-scrollbar select-none">
        {pdfSource ? (
          <div
            className="relative shadow-sm rounded-xl overflow-visible bg-white border border-slate-200 shrink-0 h-fit"
            style={{
              width: `${pageWidth}px`,
              height: pageHeight ? `${pageHeight}px` : undefined,
            }}
          >
            <div className="rounded-xl overflow-hidden">
              <Document
                file={pdfSource}
                onLoadSuccess={({ numPages }) => {
                  if (numPages && numPages > 0) setPdfNumPages(numPages);
                }}
                loading={
                  <div className="w-[420px] h-[560px] flex items-center justify-center text-xs text-slate-400">
                    Loading {filename}…
                  </div>
                }
              >
                <Page
                  pageNumber={currentPage}
                  width={pageWidth}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  onLoadSuccess={(page: any) => {
                    const vp = page.getViewport ? page.getViewport({ scale: 1 }) : null;
                    const w = vp?.width || page?.originalWidth || page?.width;
                    const h = vp?.height || page?.originalHeight || page?.height;
                    if (w && h && (!pageDims || Math.abs(pageDims.w - w) > 2 || Math.abs(pageDims.h - h) > 2)) {
                      setPageDims({ w, h });
                    }
                    loadedPdfPageRef.current = { pageNum: currentPage, page };
                  }}
                />
              </Document>
            </div>
            {renderOverlayStage()}
          </div>
        ) : proofreaderBookId ? (
          <div
            className="relative shadow-sm rounded-xl overflow-visible bg-white border border-slate-200 shrink-0 h-fit"
            style={{
              width: `${pageWidth}px`,
              height: pageHeight ? `${pageHeight}px` : undefined,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${BASE}/api/books/${encodeURIComponent(proofreaderBookId)}/pages/${currentPage}/image`}
              alt={`Page ${currentPage}`}
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (
                  img.naturalWidth &&
                  img.naturalHeight &&
                  (!pageDims ||
                    Math.abs(pageDims.w - img.naturalWidth) > 2 ||
                    Math.abs(pageDims.h - img.naturalHeight) > 2)
                ) {
                  setPageDims({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              style={{ width: `${pageWidth}px` }}
              className="block max-w-none rounded-xl"
            />
            {renderOverlayStage()}
          </div>
        ) : (
          <div className="w-full bg-white rounded-xl border border-slate-200 p-4 space-y-2 h-fit select-text">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700 pb-2 border-b border-slate-100">
              <FileText className="h-4 w-4 text-[#D85B2A]" />
              <span>Page {currentPage} Text Preview</span>
            </div>
            {pageMarkdownText ? (
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                {pageMarkdownText}
              </p>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">
                No visual page preview available for Page {currentPage}.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Inline Supervised Label Confirmation Drawer */}
      {draft && (
        <div className="p-3.5 bg-slate-50 border-t border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
              <Sparkles className="h-3.5 w-3.5 text-[#D85B2A]" />
              <span>Label Mapped Region (Pg {draft.pageNumber})</span>
            </div>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="w-6 h-6 rounded-lg hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
              aria-label="Discard mapped box"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 1. Include vs Exclude */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setLabelKind("include_activity")}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                labelKind === "include_activity"
                  ? "bg-[#D85B2A] border-[#D85B2A] text-white"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              <span>Taggable Activity</span>
            </button>
            <button
              type="button"
              onClick={() => setLabelKind("exclude_noise")}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                labelKind === "exclude_noise"
                  ? "bg-slate-900 border-slate-900 text-white"
                  : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Ban className="h-3.5 w-3.5" />
              <span>Not an Activity / Noise</span>
            </button>
          </div>

          {/* 2. Match Strategy: Format (Structure) vs Theme (What it says) vs Hybrid */}
          {labelKind === "include_activity" && (
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                How to Match Next Uploads
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMatchStrategy("format")}
                  className={`px-2 py-1.5 rounded-xl border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                    matchStrategy === "format"
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Layers className="h-3 w-3 shrink-0" />
                  <span>By Format</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMatchStrategy("theme")}
                  className={`px-2 py-1.5 rounded-xl border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                    matchStrategy === "theme"
                      ? "bg-emerald-600 border-emerald-600 text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <MessageSquareText className="h-3 w-3 shrink-0" />
                  <span>By Theme Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMatchStrategy("hybrid")}
                  className={`px-2 py-1.5 rounded-xl border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                    matchStrategy === "hybrid"
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <span>Format + Theme</span>
                </button>
              </div>
              <p className="text-[10.5px] text-slate-500">
                {matchStrategy === "format"
                  ? "Ignores exact words — automatically bounds any future activity with this same layout/format."
                  : matchStrategy === "theme"
                    ? "Matches activities based on the topic/theme said inside the text, regardless of layout."
                    : "Requires both matching structural format AND theme keywords."}
              </p>
            </div>
          )}

          {/* Live Structural Format Fingerprint Chips */}
          {liveTraits.traits.length > 0 && labelKind === "include_activity" && (
            <div className="flex items-center gap-1 flex-wrap bg-white border border-slate-200 rounded-xl px-2.5 py-1.5">
              <span className="text-[10px] font-bold text-slate-400 mr-1">Detected Format:</span>
              {liveTraits.traits.map((trait) => (
                <span
                  key={trait}
                  className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold"
                >
                  {trait}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Label Name
              </label>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="e.g. Fill-in-the-blanks Format"
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Activity Format
              </label>
              <select
                value={draftFormat}
                onChange={(e) => setDraftFormat(e.target.value)}
                disabled={labelKind === "exclude_noise"}
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-60"
              >
                {FORMAT_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(matchStrategy === "theme" || matchStrategy === "hybrid") && labelKind === "include_activity" && (
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Theme Concept Cues (comma-separated, optional)
              </label>
              <input
                type="text"
                value={themeKeywordsText}
                onChange={(e) => setThemeKeywordsText(e.target.value)}
                placeholder="e.g. water conservation, clean habits, community helpers"
                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            </div>
          )}

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Captured Region Sample
            </label>
            <textarea
              rows={2}
              value={draftExcerpt}
              onChange={(e) => setDraftExcerpt(e.target.value)}
              placeholder="Sample text inside the drawn region..."
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700 leading-relaxed resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving || (!draftTitle.trim() && !draftExcerpt.trim())}
              onClick={() => void handleSaveDraft()}
              className="px-3.5 py-1.5 rounded-xl bg-[#D85B2A] hover:bg-[#c04c20] disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isSaving ? "Saving…" : "Save & Train Extractor"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
