"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Sparkles,
  Tag,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Document, Page, pdfjs } from "react-pdf";
import type { ActivityAuditItem, ActivityBoundingBox, AuditStatus } from "../types";
import { computeFallbackActivityBoxes } from "../lib/stageMapperClient";

if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc =
    (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/pdf.worker.min.js";
}

interface TaggingDocumentPreviewProps {
  pdfSource: string | { data: Uint8Array } | null;
  proofreaderBookId?: string | null;
  structuredMarkdown?: string;
  filename: string;
  totalPages: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  pageActivities: ActivityAuditItem[];
  selectedActivity: ActivityAuditItem | null;
  onSelectActivity: (activity: ActivityAuditItem) => void;
}

const BOX_STYLES: Record<
  AuditStatus,
  {
    border: string;
    activeBg: string;
    idleBg: string;
    pill: string;
    pillText: string;
    rightCode: string;
    ring: string;
    targetLabel: string;
  }
> = {
  Incorrect: {
    border: "border-[#D85B2A]",
    activeBg: "bg-[#D85B2A]/10",
    idleBg: "bg-[#D85B2A]/5 hover:bg-[#D85B2A]/10",
    pill: "bg-[#D85B2A] text-white border-[#D85B2A]",
    pillText: "Fix Tag Target",
    rightCode: "text-[#B44419]",
    ring: "ring-[#D85B2A]/40",
    targetLabel: "Fix Tag Target",
  },
  Correct: {
    border: "border-emerald-500",
    activeBg: "bg-emerald-500/10",
    idleBg: "bg-emerald-500/5 hover:bg-emerald-500/10",
    pill: "bg-emerald-600 text-white border-emerald-700",
    pillText: "Verified Tag",
    rightCode: "text-emerald-700",
    ring: "ring-emerald-400/45",
    targetLabel: "Verified Tag",
  },
  "Needs Review": {
    border: "border-amber-500",
    activeBg: "bg-amber-500/10",
    idleBg: "bg-amber-500/5 hover:bg-amber-500/10",
    pill: "bg-amber-600 text-white border-amber-700",
    pillText: "Review Tag",
    rightCode: "text-amber-800",
    ring: "ring-amber-400/45",
    targetLabel: "Review Tag",
  },
  Missing: {
    border: "border-indigo-400",
    activeBg: "bg-indigo-500/10",
    idleBg: "bg-indigo-500/5 hover:bg-indigo-500/10",
    pill: "bg-indigo-100 text-indigo-700 border-indigo-200",
    pillText: "Grounded Tag",
    rightCode: "text-indigo-700",
    ring: "ring-indigo-400/45",
    targetLabel: "Grounded Tag",
  },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractHighlightTokens(activity: ActivityAuditItem | null): Set<string> {
  if (!activity) return new Set();
  const source = `${activity.sourceExcerpt || ""} ${activity.activityName || ""}`;
  const words = source
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]{4,}/gu);
  return new Set(words || []);
}

function extractPageTextFromMarkdown(markdown: string | undefined, pageNumber: number): string {
  if (!markdown) return "";
  const matches = Array.from(markdown.matchAll(/^##\s+Page\s+(\d+)\s*$/gim));
  for (let i = 0; i < matches.length; i++) {
    if (Number(matches[i][1]) === pageNumber) {
      const start = (matches[i].index ?? 0) + matches[i][0].length;
      const end = matches[i + 1]?.index ?? markdown.length;
      return markdown.slice(start, end).trim();
    }
  }
  return "";
}

export const TaggingDocumentPreview: React.FC<TaggingDocumentPreviewProps> = ({
  pdfSource,
  proofreaderBookId,
  structuredMarkdown,
  filename,
  totalPages,
  currentPage,
  onPageChange,
  pageActivities,
  selectedActivity,
  onSelectActivity,
}) => {
  const [zoom, setZoom] = useState(1);
  const [numPages, setNumPages] = useState<number>(totalPages || 1);
  const [pdfFailed, setPdfFailed] = useState(false);
  const [pageDims, setPageDims] = useState<{ w: number; h: number } | null>(null);
  const [showBorders, setShowBorders] = useState(true);
  const [fallbackBoxes, setFallbackBoxes] = useState<Record<string, ActivityBoundingBox>>({});
  const loadedPdfPageRef = useRef<{ pageNum: number; page: any } | null>(null);

  const effectiveTotalPages = Math.max(1, numPages || totalPages || 1);
  const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
  const pageWidth = Math.round(500 * zoom);
  const pageHeight = pageDims ? Math.round((pageDims.h / pageDims.w) * pageWidth) : undefined;

  useEffect(() => {
    setFallbackBoxes({});
    loadedPdfPageRef.current = null;
  }, [currentPage, pdfSource]);

  const recomputeFallbackBoxes = useCallback(
    async (pdfPage: any, pageNum: number) => {
      if (!pdfPage || pageNum !== currentPage) return;
      const missing = pageActivities.filter((a) => !a.box);
      if (missing.length === 0) {
        setFallbackBoxes({});
        return;
      }
      const computed = await computeFallbackActivityBoxes(pdfPage, missing);
      setFallbackBoxes(computed);
    },
    [currentPage, pageActivities]
  );

  useEffect(() => {
    if (loadedPdfPageRef.current?.pageNum === currentPage) {
      void recomputeFallbackBoxes(loadedPdfPageRef.current.page, currentPage);
    }
  }, [currentPage, pageActivities, recomputeFallbackBoxes]);

  const resolveActivityBox = useCallback(
    (act: ActivityAuditItem | null): ActivityBoundingBox | undefined => {
      if (!act) return undefined;
      return act.box || fallbackBoxes[act.id];
    },
    [fallbackBoxes]
  );

  const activeIsOnThisPage =
    selectedActivity &&
    (selectedActivity.pageNum ||
      Number(String(selectedActivity.pageNumber || "").replace(/\D+/g, ""))) === currentPage;

  const selectedBox = activeIsOnThisPage ? resolveActivityBox(selectedActivity) : undefined;

  // Scroll the selected activity's bounding box smoothly inside the preview scroll container
  useEffect(() => {
    if (!activeIsOnThisPage || !selectedActivity?.id || !showBorders) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`tag-box-${selectedActivity.id}`);
      const scrollParent = el?.closest(".overflow-auto") as HTMLElement | null;
      if (!el || !scrollParent) return;
      const elRect = el.getBoundingClientRect();
      const parentRect = scrollParent.getBoundingClientRect();
      scrollParent.scrollTo({
        top: scrollParent.scrollTop + elRect.top - parentRect.top - parentRect.height / 2 + elRect.height / 2,
        behavior: "smooth",
      });
    }, 120);
    return () => clearTimeout(timer);
  }, [activeIsOnThisPage, currentPage, selectedActivity?.id, selectedBox, showBorders]);

  const highlightTokens = useMemo(
    () =>
      activeIsOnThisPage && !(showBorders && selectedBox)
        ? extractHighlightTokens(selectedActivity)
        : new Set<string>(),
    [activeIsOnThisPage, selectedActivity, showBorders, selectedBox]
  );

  const customTextRenderer = useCallback(
    ({ str }: { str: string }) => {
      const safe = escapeHtml(str);
      if (!highlightTokens.size || !str.trim()) return safe;
      const words = str
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}]{4,}/gu);
      const hasMatch = Boolean(words && words.some((w) => highlightTokens.has(w)));
      if (!hasMatch) return safe;
      return `<mark style="background: rgba(216, 91, 42, 0.24); color: transparent; border-radius: 3px;">${safe}</mark>`;
    },
    [highlightTokens]
  );

  const pageMarkdownText = useMemo(
    () => extractPageTextFromMarkdown(structuredMarkdown, currentPage),
    [structuredMarkdown, currentPage]
  );

  const renderOverlayBoxes = () => {
    if (!showBorders) return null;
    const boundedActivities = pageActivities
      .map((act, index) => ({ act, indexOnPage: index + 1, box: resolveActivityBox(act) }))
      .filter(
        (entry): entry is { act: ActivityAuditItem; indexOnPage: number; box: ActivityBoundingBox } =>
          Boolean(entry.box)
      );

    if (boundedActivities.length === 0) return null;

    return (
      <div className="absolute inset-0 z-20 pointer-events-none">
        {boundedActivities.map(({ act, indexOnPage, box }) => {
          const isSel = selectedActivity?.id === act.id;
          const style = BOX_STYLES[act.auditStatus] || BOX_STYLES.Missing;
          const badgeInsideTop = box.ymin < 60;
          const codeLabel =
            act.curricularGoalCode && act.competencyCode
              ? `${act.curricularGoalCode} | ${act.competencyCode}`
              : act.competencyCode || act.sdgGoals?.[0] || "NCF";

          return (
            <div
              key={act.id}
              id={`tag-box-${act.id}`}
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onSelectActivity(act);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectActivity(act);
                }
              }}
              style={{
                top: `${box.ymin / 10}%`,
                left: `${box.xmin / 10}%`,
                width: `${(box.xmax - box.xmin) / 10}%`,
                height: `${(box.ymax - box.ymin) / 10}%`,
              }}
              title={`#${indexOnPage} · ${codeLabel} (${act.skillName}) — ${act.activityName}`}
              className={`absolute pointer-events-auto rounded-xl transition-all duration-150 cursor-pointer group ${
                style.border
              } ${
                isSel
                  ? `border-2 border-solid ${style.activeBg} ring-2 ${style.ring} ring-offset-1 shadow-sm z-30`
                  : `border-[1.5px] border-solid ${style.idleBg} opacity-90 hover:opacity-100 z-20`
              }`}
            >
              {/* Top-left numbered label pill (#1 · Fix Tag Target / #1 · Whole Page CG / #2 · Grounded Tag) */}
              <div
                className={`absolute ${
                  badgeInsideTop ? "top-1.5 left-2" : "-top-3.5 left-2.5"
                } px-2.5 py-0.5 rounded-full border text-[10px] font-bold shadow-2xs whitespace-nowrap ${
                  style.pill
                }`}
              >
                #{indexOnPage} ·{" "}
                {act.activityFormat === "Whole Page" || act.id?.endsWith("-page")
                  ? act.auditStatus === "Incorrect"
                    ? "Fix Page CG"
                    : "Whole Page CG"
                  : style.targetLabel}
              </div>

              {/* Top-right compact NCF code pill matching mockup */}
              <div
                className={`absolute ${
                  badgeInsideTop ? "top-1.5 right-2" : "-top-3.5 right-2.5"
                } px-2 py-0.5 rounded-full bg-white/95 border border-slate-200 text-[10px] font-mono font-extrabold shadow-2xs whitespace-nowrap ${
                  style.rightCode
                }`}
              >
                {codeLabel}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden select-none">
      {/* Top Preview Controls Bar */}
      <div className="h-12 shrink-0 bg-white border-b border-slate-100 px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            aria-label="Previous page"
            className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <div className="px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 flex items-center gap-1">
            <span>Page</span>
            <input
              type="number"
              min={1}
              max={effectiveTotalPages}
              value={currentPage}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                if (Number.isInteger(v) && v >= 1 && v <= effectiveTotalPages) {
                  onPageChange(v);
                }
              }}
              aria-label="Page number"
              className="w-8 bg-transparent text-center font-extrabold text-slate-900 focus:outline-none"
            />
            <span className="text-slate-400 font-semibold">of {effectiveTotalPages}</span>
          </div>

          <button
            type="button"
            disabled={currentPage >= effectiveTotalPages}
            onClick={() => onPageChange(Math.min(effectiveTotalPages, currentPage + 1))}
            aria-label="Next page"
            className="w-7 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowBorders((v) => !v)}
            title="Toggle mapped block borders on page"
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
              showBorders
                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                : "bg-slate-50 text-slate-500 border-slate-200 hover:text-slate-700"
            }`}
          >
            {pageActivities.length} Mapped Blocks
          </button>

          <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-full px-1.5 py-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              className="p-0.5 rounded hover:bg-white text-slate-500 cursor-pointer"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <span className="text-[11px] font-mono font-bold text-slate-700 px-1">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              className="p-0.5 rounded hover:bg-white text-slate-500 cursor-pointer"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Scrollable Page Viewport */}
      <div className="flex-1 min-h-0 overflow-auto p-5 flex justify-center custom-scrollbar bg-slate-50/60">
        {pdfSource && !pdfFailed ? (
          <div
            className="relative shadow-sm rounded-2xl overflow-visible bg-white border border-slate-200 shrink-0 h-fit"
            style={{
              width: `${pageWidth}px`,
              height: pageHeight ? `${pageHeight}px` : undefined,
            }}
          >
            <div className="w-full h-full rounded-2xl overflow-hidden">
              <Document
                file={pdfSource}
                onLoadSuccess={({ numPages: n }) => {
                  setNumPages(n);
                  setPdfFailed(false);
                }}
                onLoadError={() => setPdfFailed(true)}
                loading={
                  <div className="w-[460px] h-[640px] flex items-center justify-center text-xs text-slate-400">
                    Loading {filename}…
                  </div>
                }
              >
                <Page
                  pageNumber={currentPage}
                  width={pageWidth}
                  renderTextLayer={true}
                  renderAnnotationLayer={false}
                  customTextRenderer={customTextRenderer}
                  onLoadSuccess={(page: any) => {
                    const vp = page.getViewport ? page.getViewport({ scale: 1 }) : null;
                    const w = vp?.width || page?.originalWidth || page?.width;
                    const h = vp?.height || page?.originalHeight || page?.height;
                    if (
                      w &&
                      h &&
                      (!pageDims || Math.abs(pageDims.w - w) > 2 || Math.abs(pageDims.h - h) > 2)
                    ) {
                      setPageDims({ w, h });
                    }
                    loadedPdfPageRef.current = { pageNum: currentPage, page };
                    void recomputeFallbackBoxes(page, currentPage);
                  }}
                />
              </Document>
            </div>
            {renderOverlayBoxes()}
          </div>
        ) : proofreaderBookId ? (
          <div
            className="relative shadow-sm rounded-2xl overflow-visible bg-white border border-slate-200 shrink-0 h-fit"
            style={{
              width: `${pageWidth}px`,
              height: pageHeight ? `${pageHeight}px` : undefined,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${BASE}/api/books/${encodeURIComponent(proofreaderBookId)}/pages/${currentPage}/image`}
              alt={`Page ${currentPage}`}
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
              className="block max-w-none rounded-2xl"
            />
            {renderOverlayBoxes()}
          </div>
        ) : (
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 space-y-3 h-fit select-text">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 text-xs font-bold text-slate-700">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#D85B2A]" />
                <span>Page {currentPage} Extracted Text</span>
              </div>
              {activeIsOnThisPage && selectedActivity && (
                <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Sparkles className="h-3 w-3" />
                  {selectedActivity.curricularGoalCode} | {selectedActivity.competencyCode}
                </span>
              )}
            </div>
            {pageMarkdownText ? (
              <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap font-sans">
                {pageMarkdownText}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">
                No extracted text or PDF preview available for Page {currentPage}.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom Quick-Jump Bar when multiple blocks exist on page */}
      {pageActivities.length > 0 && (
        <div className="shrink-0 bg-white border-t border-slate-100 px-3.5 py-2 flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1 flex items-center gap-1">
            <Tag className="h-3 w-3 text-[#D85B2A]" />
            Blocks:
          </span>
          {pageActivities.map((act, idx) => {
            const isSel = selectedActivity?.id === act.id;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => onSelectActivity(act)}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-mono font-bold border shrink-0 transition-colors cursor-pointer ${
                  isSel
                    ? "bg-[#D85B2A] text-white border-[#D85B2A]"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-300"
                }`}
              >
                #{idx + 1} · {act.curricularGoalCode} | {act.competencyCode}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
