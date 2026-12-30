"use client";

import React, { useEffect, useLayoutEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import {
  ZoomIn,
  ZoomOut,
  Circle,
  Square,
  Globe,
  Trash2,
  Check,
  Search,
  RefreshCw,
  FileText,
  MousePointer,
  ChevronLeft,
  ChevronRight,
  CornerDownRight,
  Sparkles,
  X,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ListPlus,
  PanelLeft,
  AlertCircle
} from "lucide-react";
import { ProofreaderIssue, CustomMark, ProofreaderPageData } from "../../types/proofreader";
import IssueList from "./IssueList";
import LeaderLine from "./LeaderLine";
import { PageTagsBadgeBar } from "@features/book-tagging";

import { Document, Page, pdfjs } from "react-pdf";
// Configure PDFjs worker for client-side parsing
if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/pdf.worker.min.js";
}

interface ReviewStageProps {
  selectedFile: {
    name: string;
    subject: string;
    size: string;
    pages: number;
    eta: string;
    rawFile?: File;
  } | null;
  bookId?: string | null;
  issues: ProofreaderIssue[];
  setIssues: React.Dispatch<React.SetStateAction<ProofreaderIssue[]>>;
  customMarks: CustomMark[];
  setCustomMarks: React.Dispatch<React.SetStateAction<CustomMark[]>>;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  activeIssueId: number | null;
  setActiveIssueId: (id: number | null) => void;
  pages?: ProofreaderPageData[];
  onIssueStatus?: (issue: ProofreaderIssue, status: "open" | "accepted" | "dismissed") => Promise<void>;
  onNext: () => void;
  isRefiningIssues?: boolean;
  analysisWarnings?: string[];
  onTogglePreview?: () => void;
  isPreviewOpen?: boolean;
  onOpenBookTagging?: () => void;
}

export function ReviewStage({
  selectedFile,
  bookId,
  issues,
  setIssues,
  customMarks,
  setCustomMarks,
  currentPage,
  setCurrentPage,
  activeIssueId,
  setActiveIssueId,
  pages = [],
  onIssueStatus,
  onNext,
  isRefiningIssues = false,
  analysisWarnings = [],
  onTogglePreview,
  isPreviewOpen = false,
  onOpenBookTagging,
}: ReviewStageProps) {
  const [activeTool, setActiveTool] = useState<"circle" | "square" | "select">("select");
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [activeRightTab, setActiveRightTab] = useState<"automated" | "manual">("automated");
  const [showTagBoxes, setShowTagBoxes] = useState<boolean>(true);
  const [activeTagId, setActiveTagId] = useState<string | null>(null);

  // Wikipedia Search
  const [onlineSearchQuery, setOnlineSearchQuery] = useState("");
  const [onlineSearchResults, setOnlineSearchResults] = useState<Array<{ title: string; snippet: string; url: string }>>([]);
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);

  // Drawing selection coordinates
  const [drawingStart, setDrawingStart] = useState<{ x: number; y: number } | null>(null);
  const [drawingCurrent, setDrawingCurrent] = useState<{ x: number; y: number } | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  // Track actual PDF page dimensions for pixel-accurate overlay positioning.
  // The container height is computed dynamically so bbox percentages align
  // exactly with the rendered page content (instead of the old hardcoded 812px
  // which caused ±4 px drift on A4 pages).
  const [pageDims, setPageDims] = useState<{ w: number; h: number } | null>(null);
  const [numPages, setNumPages] = useState<number | null>(null);
  const totalPages = numPages || (pages.length > 0 ? pages.length : selectedFile?.pages || 1);
  const CANVAS_WIDTH = 580;
  const containerHeight = pageDims
    ? Math.round((pageDims.h / pageDims.w) * CANVAS_WIDTH)
    : 812;

  // Comment prompt input state
  const [pendingSelection, setPendingSelection] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [newCommentText, setNewCommentText] = useState("");
  // Viewport-absolute anchor for the comment popup (computed at mouseUp time)
  // so the portal can use fixed positioning that is never clipped by overflow.
  const popupAnchorRef = useRef<{ left: number; top: number; right: number; bottom: number } | null>(null);

  // Sidebar Ref system for LeaderLines
  const rootRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<number, HTMLElement | null>>({});
  const markCardRefs = useRef<Record<string, HTMLElement | null>>({});
  const [activeMarkId, setActiveMarkId] = useState<string | null>(null);
  const pendingDecisionsRef = useRef(new Set<number>());
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  // We need the root ref on the main container
  const mainContainerRef = useRef<HTMLDivElement>(null);

  const pageContainerRef = useRef<HTMLDivElement>(null);
  const activeIssue = issues.find((i) => i.id === activeIssueId);
  const currentPageData = pages.find((p) => (p.page_number ?? (p as any).pageNumber) === currentPage);
  const currentImageUrl = currentPageData?.image_url || (currentPageData as any)?.imageUrl;

  const isCurrentIssueOnPage = Boolean(
    activeIssue && (activeIssue.page ?? activeIssue.pageIndex) === currentPage
  );
  const isCurrentMarkOnPage = Boolean(
    customMarks.some((m) => m.id === activeMarkId && m.page === currentPage)
  );

  // Persistent double-buffered page image display:
  // Holds the previous page image in view until the incoming image is fully
  // loaded, preventing any white flash or blank frame during page switches.
  const [displayedImageUrl, setDisplayedImageUrl] = useState<string | null>(currentImageUrl);

  // Automatically keep active issue synchronized with currentPage so that issues
  // from a previous page do not stay selected when the user navigates between pages.
  useEffect(() => {
    if (!issues || issues.length === 0) return;
    const currentOnPage = activeIssue && (activeIssue.page ?? activeIssue.pageIndex) === currentPage;
    if (!currentOnPage) {
      const firstOnPage = issues.find(
        (i) => (i.page ?? i.pageIndex) === currentPage && !i.ignored
      );
      setActiveIssueId(firstOnPage ? firstOnPage.id : null);
    }
  }, [currentPage, issues]);

  // Eagerly pre-cache adjacent page images in memory (prev, current, next 2)
  useEffect(() => {
    if (!pages || pages.length === 0) return;
    const toPreload = [currentPage - 2, currentPage - 1, currentPage, currentPage + 1, currentPage + 2, currentPage + 3];
    toPreload.forEach((pNum) => {
      if (pNum < 1 || pNum > totalPages) return;
      const pData = pages.find((p) => (p.page_number ?? (p as any).pageNumber) === pNum);
      const url = pData?.image_url || (pData as any)?.imageUrl;
      if (url) {
        const img = new Image();
        img.src = url;
      }
    });
  }, [currentPage, pages, totalPages]);

  // Seamlessly swap to the incoming image once loaded. The incoming image's
  // dimensions are measured in the SAME layout effect as the swap so the canvas
  // container resizes in one commit instead of two — that two-step (swap the
  // picture, then resize the box) is what made page switches blink and look
  // like a UI fault. useLayoutEffect runs before paint, so a cached image swaps
  // instantly with no intermediate frame.
  useLayoutEffect(() => {
    if (!currentImageUrl || !currentPageData?.hasImage) {
      setDisplayedImageUrl(null);
      return;
    }
    // Keep the currently displayed image visible while the incoming one loads.
    const img = new Image();
    img.src = currentImageUrl;
    const apply = () => {
      if (img.naturalWidth && img.naturalHeight) {
        setPageDims((prev) =>
          prev && Math.abs(prev.w - img.naturalWidth) < 2 && Math.abs(prev.h - img.naturalHeight) < 2
            ? prev
            : { w: img.naturalWidth, h: img.naturalHeight }
        );
      }
      setDisplayedImageUrl(currentImageUrl);
    };
    if (img.complete && img.naturalWidth) {
      apply();
    } else {
      img.onload = apply;
      img.onerror = () => {
        setDisplayedImageUrl(null);
      };
    }
  }, [currentImageUrl, currentPageData?.hasImage]);


  const handleOnlineSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onlineSearchQuery.trim()) return;

    setIsSearchingOnline(true);
    try {
      const response = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(onlineSearchQuery)}&utf8=&format=json&origin=*`);
      const data = await response.json();
      
      if (data.query && data.query.search) {
        const results = data.query.search.slice(0, 5).map((item: any) => ({
          title: item.title,
          snippet: item.snippet.replace(/<\/?[^>]+(>|$)/g, "") + "...",
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`
        }));
        
        if (results.length === 0) {
          setOnlineSearchResults([{ title: "No results found", snippet: "Try adjusting your search query.", url: "#" }]);
        } else {
          setOnlineSearchResults(results);
        }
      }
    } catch (err: any) {
      console.warn("Search failed:", err.message);
      setOnlineSearchResults([{ title: "Search Error", snippet: "Failed to connect to the internet search API.", url: "#" }]);
    } finally {
      setIsSearchingOnline(false);
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pageContainerRef.current) return;

    const rect = pageContainerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    setDrawingStart({ x, y });
    setDrawingCurrent({ x, y });
    setIsDrawing(true);
    setPendingSelection(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing || !drawingStart || !pageContainerRef.current) return;

    const rect = pageContainerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    setDrawingCurrent({ x, y });
  };

  const handleMouseUp = () => {
    if (!isDrawing || !drawingStart || !drawingCurrent) return;
    setIsDrawing(false);

    const w = Math.abs(drawingStart.x - drawingCurrent.x);
    const h = Math.abs(drawingStart.y - drawingCurrent.y);

    if (w < 1.0 && h < 1.0) {
      setDrawingStart(null);
      setDrawingCurrent(null);
      return;
    }

    const x = Math.min(drawingStart.x, drawingCurrent.x);
    const y = Math.min(drawingStart.y, drawingCurrent.y);
    const finalW = Math.min(100 - x, Math.max(2, w));
    const finalH = Math.min(100 - y, Math.max(2, h));
    if (finalW <= 0 || finalH <= 0) return;

    // Compute the viewport-absolute bounding box of the drawn selection so
    // the popup portal can use fixed positioning (never clipped by overflow).
    if (pageContainerRef.current) {
      const rect = pageContainerRef.current.getBoundingClientRect();
      popupAnchorRef.current = {
        left:   rect.left   + (x / 100) * rect.width,
        top:    rect.top    + (y / 100) * rect.height,
        right:  rect.left   + ((x + finalW) / 100) * rect.width,
        bottom: rect.top    + ((y + finalH) / 100) * rect.height,
      };
    }

    setPendingSelection({ x, y, w: finalW, h: finalH });
    setDrawingStart(null);
    setDrawingCurrent(null);
  };

  const saveCustomMark = () => {
    if (!pendingSelection || !newCommentText.trim()) return;

    const newMark: CustomMark = {
      id: `mark-${
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
      }`,
      type: activeTool === "select" ? "highlight" : (activeTool as "circle" | "square"),
      x: pendingSelection.x,
      y: pendingSelection.y,
      w: pendingSelection.w,
      h: pendingSelection.h,
      comment: newCommentText,
      page: currentPage,
    };

    setCustomMarks((prev) => [...prev, newMark]);
    setPendingSelection(null);
    setNewCommentText("");
    setActiveTool("select");
    setActiveRightTab("manual");
  };

  const deleteMark = (id: string) => {
    setCustomMarks((prev) => prev.filter((m) => m.id !== id));
  };

  const handleStatus = async (issueId: number, status: "open" | "accepted" | "dismissed") => {
    const issue = issues.find((item) => item.id === issueId);
    if (!issue || pendingDecisionsRef.current.has(issueId)) return;
    pendingDecisionsRef.current.add(issueId);
    const matches = (item: ProofreaderIssue) => issue.backendUid
      ? item.backendUid === issue.backendUid
      : item.id === issueId && item.originalText === issue.originalText && item.page === issue.page;
    setIssues((prev) =>
      prev.map((item) => matches(item) ? { ...item, resolved: status === "accepted", ignored: status === "dismissed" } : item)
    );
    try {
      await onIssueStatus?.(issue, status);
      if (mountedRef.current && status !== "open") goToNextIssue(issueId);
    } catch (error: any) {
      if (mountedRef.current) {
        setIssues((prev) => prev.map((item) => matches(item) ? { ...item, resolved: issue.resolved, ignored: issue.ignored } : item));
        window.alert(error.message || "Could not save this review decision");
      }
    } finally {
      pendingDecisionsRef.current.delete(issueId);
    }
  };

  const goToNextIssue = (currentId: number) => {
    const currentIndex = issues.findIndex(i => i.id === currentId);
    for (let i = currentIndex + 1; i < issues.length; i++) {
      if (!issues[i].resolved && !issues[i].ignored) {
        const nextIssue = issues[i];
        setActiveIssueId(nextIssue.id);
        const nextPage = nextIssue.page ?? nextIssue.pageIndex;
        if (nextPage && nextPage !== currentPage) {
          setCurrentPage(nextPage);
          setTimeout(() => scrollToIssueBox(nextIssue.id), 400);
        } else {
          scrollToIssueBox(nextIssue.id);
        }
        return;
      }
    }
    setActiveIssueId(null);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.matches("input, textarea, select, [contenteditable='true']")) return;
      if (event.key === "ArrowLeft") setCurrentPage(Math.max(1, currentPage - 1));
      if (event.key === "ArrowRight") setCurrentPage(Math.min(totalPages, currentPage + 1));
      if ((event.key === "a" || event.key === "A") && activeIssueId) void handleStatus(activeIssueId, "accepted");
      if ((event.key === "x" || event.key === "X") && activeIssueId) void handleStatus(activeIssueId, "dismissed");
      if (event.key === "j" || event.key === "k") {
        const index = issues.findIndex((item) => item.id === activeIssueId);
        const nextIndex = event.key === "j" ? Math.min(issues.length - 1, index + 1) : Math.max(0, index - 1);
        const next = issues[nextIndex];
        if (next) {
          setActiveIssueId(next.id);
          const nextPage = next.page ?? next.pageIndex;
          if (nextPage) setCurrentPage(nextPage);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  // Handlers intentionally refresh with the current review state on each change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIssueId, currentPage, issues, totalPages]);

  // Keep the active issue's sidebar card and canvas box in view only when
  // the active issue is actually on the currently visible page.
  useEffect(() => {
    if (!activeIssueId || !isCurrentIssueOnPage) return undefined;
    let tries = 0;
    const timer = setInterval(() => {
      tries += 1;
      const card = document.getElementById(`sidebar-issue-${activeIssueId}`);
      const box = document.getElementById(`issue-box-${activeIssueId}`);
      if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
      if (box) {
        scrollToIssueBox(activeIssueId);
        clearInterval(timer);
      } else if (tries >= 10) {
        clearInterval(timer);
      }
    }, 150);
    return () => clearInterval(timer);
  // scrollToIssueBox is a stable-in-effect helper that only reads the DOM.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIssueId, currentPage, isCurrentIssueOnPage]);

  /** Scroll only the PDF canvas viewport to center the issue box — never scrolls the outer layout. */
  const scrollToIssueBox = (issueId: number) => {
    const el = document.getElementById(`issue-box-${issueId}`);
    if (!el) return;
    const scrollParent = el.closest('.overflow-auto') as HTMLElement | null;
    if (!scrollParent) return;
    const elRect = el.getBoundingClientRect();
    const parentRect = scrollParent.getBoundingClientRect();
    scrollParent.scrollTo({
      top: scrollParent.scrollTop + elRect.top - parentRect.top - parentRect.height / 2 + elRect.height / 2,
      behavior: 'smooth'
    });
  };

  const scrollToMarkBox = (markId: string) => {
    const el = document.getElementById(`mark-box-${markId}`);
    if (!el) return;
    const scrollParent = el.closest('.overflow-auto') as HTMLElement | null;
    if (!scrollParent) return;
    const elRect = el.getBoundingClientRect();
    const parentRect = scrollParent.getBoundingClientRect();
    scrollParent.scrollTo({
      top: scrollParent.scrollTop + elRect.top - parentRect.top - parentRect.height / 2 + elRect.height / 2,
      behavior: 'smooth'
    });
  };


  const [fileUrl, setFileUrl] = useState<string | null>(null);
  
  React.useEffect(() => {
    if (selectedFile?.rawFile) {
      const url = URL.createObjectURL(selectedFile.rawFile);
      setFileUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setFileUrl(null);
    }
  }, [selectedFile?.rawFile]);

  React.useEffect(() => {
    if (!selectedFile?.rawFile && bookId) {
      setFileUrl(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/books/${bookId}/file`);
    }
  }, [bookId]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  return (
    <div ref={mainContainerRef} className="flex h-full w-full relative z-10 font-sans bg-white flex-grow overflow-hidden min-h-0 rounded-2xl border border-slate-200/80 shadow-[0_4px_24px_rgba(0,0,0,0.04)]">
      
      {/* Leader Line for Active Issue or Mark */}
      {((activeIssueId && activeRightTab === "automated" && isCurrentIssueOnPage) ||
        (activeMarkId && activeRightTab === "manual" && isCurrentMarkOnPage)) ? (
        <LeaderLine
          rootRef={mainContainerRef}
          fromId={activeRightTab === "automated" ? `issue-box-${activeIssueId}` : `mark-box-${activeMarkId}`}
          toId={activeRightTab === "automated" ? `sidebar-issue-${activeIssueId}` : `sidebar-mark-${activeMarkId}`}
          color={activeRightTab === "automated" ? "#ef4444" : "#a855f7"} // Red for AI, Purple for Manual
        />
      ) : null}

      {/* Center PDF Canvas Viewport */}
      <div className="flex-1 bg-slate-100/40 flex flex-col overflow-hidden relative border-r border-slate-200/60 min-w-0">
        
        {/* PDF Toolbar — Seamless Top Strip */}
        <div className="bg-white border-b border-slate-200/80 px-3 flex justify-between items-center shrink-0 z-10 h-12 min-w-0 overflow-x-auto custom-scrollbar gap-2">
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            {/* Left Preview Drawer Toggle Button */}
            <button
              onClick={onTogglePreview}
              title={isPreviewOpen ? "Hide pages preview panel" : "Show pages preview panel"}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 text-[10px] font-bold border cursor-pointer shrink-0 ${
                isPreviewOpen
                  ? "bg-brand-50 border-brand-200 text-brand-700 shadow-2xs font-black ring-1 ring-brand-300"
                  : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-2xs"
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span>Pages</span>
            </button>

            <div className="h-4 w-px bg-slate-200 shrink-0" />

            <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider shrink-0 hidden 2xl:inline">Annotations:</span>
            <div className="flex bg-slate-100/80 p-0.5 rounded-lg border border-slate-200/70 gap-0.5 shrink-0">
              {[
                { id: "circle", label: "Circle", icon: Circle },
                { id: "square", label: "Square", icon: Square },
                { id: "select", label: "Highlight", icon: MousePointer }
              ].map(tool => (
                <button
                  key={tool.id}
                  onClick={() => setActiveTool(tool.id as any)}
                  className={`px-2 py-0.5 rounded-md transition-all flex items-center gap-1 text-[10px] font-bold shrink-0 ${
                    activeTool === tool.id 
                      ? "bg-white text-brand-600 shadow-xs ring-1 ring-slate-200/80 font-black" 
                      : "text-slate-500 hover:text-slate-800 hover:bg-white/60"
                  }`}
                >
                  <tool.icon className="h-3.5 w-3.5" />
                  <span>{tool.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Zoom Controls */}
            <div className="flex items-center bg-slate-100/80 border border-slate-200/70 rounded-lg p-0.5 shrink-0">
              <button onClick={() => setZoomLevel((z) => Math.max(50, z - 10))} className="p-1 hover:bg-white rounded-md transition-colors text-slate-500 hover:text-slate-800">
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="text-[10px] font-bold text-slate-700 font-mono px-1.5">{zoomLevel}%</span>
              <button onClick={() => setZoomLevel((z) => Math.min(150, z + 10))} className="p-1 hover:bg-white rounded-md transition-colors text-slate-500 hover:text-slate-800">
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Page Navigation */}
            <div className="flex items-center bg-slate-100/80 border border-slate-200/70 rounded-lg p-0.5 shrink-0">
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(currentPage - 1)}
                className="p-1 hover:bg-white rounded-md disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-slate-600"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-[10px] font-bold text-slate-700 font-mono px-1.5 min-w-[68px] text-center whitespace-nowrap">
                Page {currentPage} / {totalPages}
              </span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(currentPage + 1)}
                className="p-1 hover:bg-white rounded-md disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-slate-600"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Canvas Area */}
        <div className="flex-1 overflow-auto p-8 flex items-start justify-center min-h-0 relative">
          <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
          
          <div
            ref={pageContainerRef}
            data-page-container="true"
            data-page-number={currentPage}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            className="bg-white border border-slate-200 relative select-none shrink-0 shadow-md rounded overflow-hidden origin-top"
            style={{
              width: `${CANVAS_WIDTH}px`,
              height: `${containerHeight}px`,
              transform: `scale(${zoomLevel / 100})`,
              cursor: activeTool !== "select" ? "crosshair" : "default",
            }}
          >
            {fileUrl ? (
              <div className="absolute inset-0 z-0 flex items-center justify-center bg-white">
                <Document
                  file={fileUrl}
                  onLoadSuccess={onDocumentLoadSuccess}
                  onLoadError={(err) => {
                    console.warn("Failed to load PDF via react-pdf, falling back to image:", err);
                    setFileUrl(null);
                  }}
                  loading={null}
                >
                  <Page
                    pageNumber={currentPage}
                    width={CANVAS_WIDTH}
                    renderTextLayer={true}
                    renderAnnotationLayer={false}
                    loading={null}
                    onLoadSuccess={(page: any) => {
                      const vp = page.getViewport ? page.getViewport({ scale: 1 }) : null;
                      const w = vp?.width || page?.originalWidth || page?.width;
                      const h = vp?.height || page?.originalHeight || page?.height;
                      if (w && h && (!pageDims || Math.abs(pageDims.w - w) > 2 || Math.abs(pageDims.h - h) > 2)) {
                        setPageDims({ w, h });
                      }
                    }}
                  />
                </Document>
              </div>
            ) : (currentPageData?.hasImage && displayedImageUrl) ? (
              <div className="absolute inset-0 z-0 flex items-center justify-center bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={displayedImageUrl}
                  alt={`Page ${currentPage}`}
                  crossOrigin="anonymous"
                  className="w-full h-full object-contain pointer-events-none select-none"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth && img.naturalHeight && (!pageDims || Math.abs(pageDims.w - img.naturalWidth) > 2 || Math.abs(pageDims.h - img.naturalHeight) > 2)) {
                      setPageDims({ w: img.naturalWidth, h: img.naturalHeight });
                    }
                  }}
                  onError={() => setDisplayedImageUrl(null)}
                />
              </div>
            ) : (
              <div className="absolute inset-0 bg-white flex flex-col justify-start p-8 z-0">
                <div className="w-full h-full border-2 border-slate-100 rounded-xl p-8 flex flex-col gap-4">
                  <div className="h-4 bg-slate-200/80 rounded-full w-3/4 mb-4" />
                  <div className="h-3 bg-slate-100 rounded-full w-5/6" />
                  <div className="h-3 bg-slate-100 rounded-full w-full" />
                  <div className="h-3 bg-slate-100 rounded-full w-2/3" />
                  <div className="h-3 bg-slate-100 rounded-full w-1/3 mb-4" />
                  <div className="h-3 bg-slate-100 rounded-full w-3/4" />
                  <div className="h-3 bg-slate-100 rounded-full w-4/5" />
                  <div className="h-3 bg-slate-100 rounded-full w-1/2" />
                  <div className="h-3 bg-slate-100 rounded-full w-2/5" />
                </div>
              </div>
            )}



            {/* Render bounded NCF Activity Tag borders for current page (underneath issue boxes so issues stay 100% clickable) */}
            {showTagBoxes && Array.isArray(currentPageData?.pageTags) && currentPageData.pageTags
              .filter((tag: any) =>
                tag?.box &&
                Number.isFinite(tag.box.xmin) &&
                Number.isFinite(tag.box.ymin) &&
                Number.isFinite(tag.box.xmax) &&
                Number.isFinite(tag.box.ymax) &&
                tag.box.xmax > tag.box.xmin &&
                tag.box.ymax > tag.box.ymin
              )
              .map((tag: any, idx: number) => {
                const tagKey = String(tag.id || `tag-${idx}`);
                const isSelectedTag = activeTagId === tagKey;
                const badgeInsideTop = tag.box.ymin < 55;
                return (
                  <div
                    key={tagKey}
                    id={`tag-box-${tagKey}`}
                    style={{
                      left: `${tag.box.xmin / 10}%`,
                      top: `${tag.box.ymin / 10}%`,
                      width: `${(tag.box.xmax - tag.box.xmin) / 10}%`,
                      height: `${(tag.box.ymax - tag.box.ymin) / 10}%`,
                    }}
                    className={`absolute z-[8] pointer-events-none rounded-lg transition-all duration-150 ${
                      isSelectedTag
                        ? "border-2 border-brand-600 bg-brand-500/12 ring-2 ring-brand-400/40"
                        : "border-[1.5px] border-dashed border-brand-400/90 bg-brand-500/5"
                    }`}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onMouseUp={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveTagId((prev) => (prev === tagKey ? null : tagKey));
                      }}
                      title={`${tag.curricularGoalCode || "CG"} | ${tag.competencyCode} (${tag.skillName})`}
                      className={`pointer-events-auto absolute ${
                        badgeInsideTop ? "top-1 left-1" : "-top-5 left-0"
                      } px-1.5 py-0.5 rounded bg-brand-600 text-white text-[9.5px] font-mono font-bold shadow-xs whitespace-nowrap cursor-pointer hover:bg-brand-700`}
                    >
                      TAG · {tag.curricularGoalCode || "CG"} | {tag.competencyCode}
                    </button>
                  </div>
                );
              })}

            {/* Render ALL issue bbox overlays for current page */}
            {issues.filter(issue =>
              !issue.ignored &&
              (issue.page ?? issue.pageIndex) === currentPage &&
              issue.bbox &&
              Number.isFinite(issue.bbox.x) && Number.isFinite(issue.bbox.y) &&
              Number.isFinite(issue.bbox.w) && Number.isFinite(issue.bbox.h) &&
              issue.bbox.w > 0 && issue.bbox.h > 0 &&
              !(issue.bbox.w >= 75 && issue.bbox.h >= 75)
            ).map((issue) => {
              const isActive = issue.id === activeIssueId;
              const isResolved = issue.resolved;
              return (
                <div
                  id={`issue-box-${issue.id}`}
                  key={issue.id}
                  onMouseDown={(e) => e.stopPropagation()}
                  onMouseUp={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveRightTab("automated");
                    setActiveIssueId(issue.id);
                    setTimeout(() => scrollToIssueBox(issue.id), 50);
                  }}
                  className={`absolute z-10 cursor-pointer transition-all duration-200 ${
                    isResolved
                      ? "border-2 border-emerald-500 bg-emerald-50/20"
                      : isActive
                      ? "border-2 border-brand-500 bg-brand-50/20"
                      : "border border-red-400 bg-red-50/10 hover:border-red-500 hover:bg-red-50/25"
                  }`}
                  style={{
                    left: `${issue.bbox!.x}%`,
                    top: `${issue.bbox!.y}%`,
                    width: `${issue.bbox!.w}%`,
                    height: `${issue.bbox!.h}%`,
                  }}
                  title={`[${issue.id}] ${issue.category}: ${issue.originalText}`}
                >
                </div>
              );
            })}

            {/* Render temporary drawing rectangle */}
            {isDrawing && drawingStart && drawingCurrent && (
              <div
                className="absolute border border-dashed border-brand-500 bg-brand-50/20 z-20"
                style={{
                  left: `${Math.min(drawingStart.x, drawingCurrent.x)}%`,
                  top: `${Math.min(drawingStart.y, drawingCurrent.y)}%`,
                  width: `${Math.abs(drawingStart.x - drawingCurrent.x)}%`,
                  height: `${Math.abs(drawingStart.y - drawingCurrent.y)}%`,
                }}
              />
            )}

            {/* Render Saved Annotations */}
            {customMarks.filter((m) => m.page === currentPage).map((mark) => {
              const globalIndex = customMarks.findIndex(m => m.id === mark.id) + 1;
              return (
                <div
                  id={`mark-box-${mark.id}`}
                  key={mark.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveRightTab("manual");
                    setActiveMarkId(mark.id);
                    setTimeout(() => scrollToMarkBox(mark.id), 50);
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  onMouseUp={(e) => e.stopPropagation()}
                  className={`absolute ${
                    mark.type === "circle" 
                      ? "border-[2.5px] border-brand-500 bg-brand-500/10 rounded-full shadow-[0_0_15px_rgba(14,165,233,0.3)]" 
                      : mark.type === "highlight"
                      ? "bg-yellow-300/40 border-b-2 border-yellow-500 mix-blend-multiply shadow-[0_4px_15px_rgba(234,179,8,0.2)]"
                      : "border-[2.5px] border-purple-500 bg-purple-500/10 shadow-[0_0_15px_rgba(168,85,247,0.3)]"
                  } z-20 flex items-start justify-end group transition-all duration-300 cursor-pointer ${
                    activeMarkId === mark.id && activeRightTab === "manual" ? "ring-2 ring-purple-500 ring-offset-1" : ""
                  }`}
                  style={{
                    left: `${mark.x}%`,
                    top: `${mark.y}%`,
                    width: `${mark.w}%`,
                    height: `${mark.h}%`,
                  }}
                >
                  <div className={`absolute -top-3 -right-3 h-6 min-w-[24px] px-1.5 rounded-md border flex items-center justify-center text-[10px] font-black shadow-lg backdrop-blur-md transition-transform group-hover:scale-110 ${
                    mark.type === "circle" ? "bg-brand-600 text-white border-brand-500" : mark.type === "highlight" ? "bg-yellow-400 text-yellow-950 border-yellow-300" : "bg-purple-600 text-white border-purple-500"
                  }`}>
                    M{globalIndex}
                  </div>
                </div>
              );
            })}

            {/* Comment popup rendered via portal so it is NEVER clipped by
                the overflow-hidden page canvas container. Fixed positioning
                means it stays in the viewport at all times. */}
            {pendingSelection && popupAnchorRef.current && typeof window !== "undefined" &&
              createPortal(
                (() => {
                  const POPUP_W = 224; // w-56 = 14rem = 224px
                  const POPUP_H = 168; // approx height of the popup
                  const GAP = 8;
                  const vw = window.innerWidth;
                  const vh = window.innerHeight;
                  const anchor = popupAnchorRef.current!;

                  // Prefer below the selection; flip above if not enough space
                  let top = anchor.bottom + GAP;
                  if (top + POPUP_H > vh - GAP) top = anchor.top - POPUP_H - GAP;
                  // Ensure never above the viewport
                  top = Math.max(GAP, top);

                  // Prefer aligned to the left edge of the selection; flip if overflows right
                  let left = anchor.left;
                  if (left + POPUP_W > vw - GAP) left = anchor.right - POPUP_W;
                  // Ensure never off the left edge
                  left = Math.max(GAP, left);

                  return (
                    <div
                      className="fixed bg-white border border-slate-200 p-4 shadow-xl z-[9999] flex flex-col gap-2 rounded-lg border-t-2 border-t-brand-500 animate-in zoom-in-95 duration-200"
                      style={{ width: POPUP_W, top, left }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onMouseUp={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Add annotation note</span>
                      <textarea
                        autoFocus
                        value={newCommentText}
                        onChange={(e) => setNewCommentText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) saveCustomMark();
                          if (e.key === "Escape") { setPendingSelection(null); setNewCommentText(""); }
                        }}
                        placeholder="Enter comment… (Ctrl+Enter to save)"
                        className="w-full p-2 border border-slate-200 text-[10px] focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 resize-none h-16 rounded-md font-sans bg-slate-50/50"
                      />
                      <div className="flex gap-2 justify-end">
                        <button
                          onClick={() => { setPendingSelection(null); setNewCommentText(""); }}
                          className="px-2.5 py-1 text-[9px] border border-slate-200 rounded text-slate-500 hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={saveCustomMark}
                          className="px-2.5 py-1 text-[9px] bg-slate-900 hover:bg-slate-800 text-white font-bold rounded"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  );
                })()
              , document.body)
            }
          </div>
        </div>
      </div>

      {/* Right Column: AI Resolution Panel */}
      <div className="w-80 bg-white border-l border-slate-200/60 flex flex-col h-full shrink-0 shadow-[-4px_0_24px_rgba(0,0,0,0.02)] z-30">
        
        {/* Sidebar tabs */}
        {/* Sidebar Header Tabs — Matching Top Strip */}
        <div className="flex border-b border-slate-200/80 shrink-0 text-[10px] font-bold text-slate-400 h-12 items-stretch bg-white">
          <button
            onClick={() => setActiveRightTab("automated")}
            className={`flex-1 flex items-center justify-center border-b-2 transition-all uppercase tracking-wider ${
              activeRightTab === "automated" ? "border-b-brand-500 text-brand-700 bg-white font-black" : "border-b-transparent hover:bg-slate-50 text-slate-500"
            }`}
          >
            Automated Checks ({issues.filter(i => !i.resolved && !i.ignored).length})
          </button>
          <button
            onClick={() => setActiveRightTab("manual")}
            className={`flex-1 flex items-center justify-center border-b-2 transition-all uppercase tracking-wider ${
              activeRightTab === "manual" ? "border-b-brand-500 text-brand-700 bg-white font-black" : "border-b-transparent hover:bg-slate-50 text-slate-500"
            }`}
          >
            Manual Marks ({customMarks.length})
          </button>
        </div>

        {activeRightTab === "automated" && (
          <div className="flex-grow flex flex-col min-h-0">
            <PageTagsBadgeBar
              pageNumber={currentPage}
              pageTags={currentPageData?.pageTags || []}
              onOpenStudio={onOpenBookTagging}
              showTagBoxes={showTagBoxes}
              onToggleTagBoxes={() => setShowTagBoxes((v) => !v)}
              activeTagId={activeTagId}
              onSelectTag={(tag) => {
                const tagKey = String(tag.id || "");
                setActiveTagId((prev) => (prev === tagKey ? null : tagKey));
                if (tagKey) {
                  setTimeout(() => {
                    const el = document.getElementById(`tag-box-${tagKey}`);
                    const scrollParent = el?.closest(".overflow-auto") as HTMLElement | null;
                    if (el && scrollParent) {
                      const elRect = el.getBoundingClientRect();
                      const parentRect = scrollParent.getBoundingClientRect();
                      scrollParent.scrollTo({
                        top:
                          scrollParent.scrollTop +
                          elRect.top -
                          parentRect.top -
                          parentRect.height / 2 +
                          elRect.height / 2,
                        behavior: "smooth",
                      });
                    }
                  }, 50);
                }
              }}
            />
            {/* Automated Issues Queue */}
            <div className="flex-1 overflow-y-auto min-h-0 custom-scrollbar">
              <IssueList 
                issues={issues}
                selectedId={activeIssueId}
                onSelect={(id) => {
                  setActiveIssueId(id);
                  const issue = issues.find(i => i.id === id);
                  const issuePage = issue?.page ?? issue?.pageIndex;
                  if (issuePage && issuePage !== currentPage) {
                    setCurrentPage(issuePage);
                  }
                }}
                onStatus={(id, status) => {
                  void handleStatus(id, status);
                }}
                cardRefs={cardRefs}
              />
            </div>

          </div>
        )}

        {/* Tab 2: Manual Annotations list */}
        {activeRightTab === "manual" && (
          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0 custom-scrollbar">
            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block">Manual Annotations</span>
            <div className="space-y-2.5">
              {customMarks.map((mark, idx) => {
                const isActive = activeMarkId === mark.id;
                return (
                <div
                  key={mark.id}
                  id={`sidebar-mark-${mark.id}`}
                  ref={(el) => { markCardRefs.current[mark.id] = el; }}
                  onClick={() => {
                    setActiveMarkId(mark.id);
                    if (currentPage !== mark.page) setCurrentPage(mark.page);
                  }}
                  className={`relative p-4 bg-white border flex flex-col gap-2 rounded-xl shadow-sm cursor-pointer hover:shadow-md hover:shadow-orange-500/20 hover:border-brand-200 transition-all duration-300 overflow-hidden ${
                    isActive ? "border-purple-500 ring-1 ring-purple-500/30 shadow-md transform -translate-y-0.5" : "border-slate-200/80 transform hover:-translate-y-1"
                  }`}
                >
                  <div className={`absolute top-0 left-0 w-1 h-full ${
                    mark.type === "circle" ? "bg-brand-500" : mark.type === "highlight" ? "bg-yellow-400" : "bg-purple-500"
                  }`} />
                  
                  <div className="flex justify-between items-start pl-1">
                    <div className="flex items-center gap-2.5">
                      <div className={`h-6 w-6 rounded-md flex items-center justify-center text-[10px] font-black shadow-sm ${
                        mark.type === "circle" ? "bg-brand-50 text-brand-600 border border-brand-200" : mark.type === "highlight" ? "bg-yellow-50 text-yellow-700 border border-yellow-200" : "bg-purple-50 text-purple-600 border border-purple-200"
                      }`}>
                        M{idx + 1}
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] font-bold text-slate-800 uppercase tracking-wider">
                          {mark.type === "highlight" ? "Text Highlight" : `${mark.type} Mark`}
                        </span>
                        <span className="text-[9px] text-slate-400 font-medium tracking-wide">
                          Page {mark.page}
                        </span>
                      </div>
                    </div>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteMark(mark.id);
                      }} 
                      className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-1.5 rounded-md transition-all active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  
                  <div className="pl-1 pt-1.5">
                    <div className="bg-slate-50/80 border border-slate-100 p-2.5 rounded-lg">
                      <p className="text-[11px] text-slate-600 leading-relaxed font-medium break-all whitespace-pre-wrap">{mark.comment}</p>
                    </div>
                  </div>
                </div>
                );
              })}
              
              {customMarks.length === 0 && (
                <div className="text-center py-10 text-slate-400 border border-dashed border-slate-200 p-4 rounded-lg bg-slate-50/50">
                  <p className="text-[9px] italic">No manual markings drawn yet. Drag circle or square tools on canvas to annotate.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Action footer button */}
        <div className="p-4 border-t border-slate-200 shrink-0 bg-white z-10 flex flex-col gap-2">
          {activeIssue ? (
             <div className="flex items-center justify-between px-1">
               <button 
                 onClick={() => goToNextIssue(activeIssue.id)} 
                 className="text-[10px] font-bold text-slate-500 hover:text-slate-800 uppercase tracking-wider flex items-center gap-0.5 transition-colors"
               >
                 Skip Flag <ChevronRight className="h-3.5 w-3.5" />
               </button>
             </div>
          ) : (
             <button
               onClick={onNext}
               className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all shadow-sm uppercase tracking-wider text-xs active:scale-[0.98]"
             >
               <span>Finalize & Export</span>
               <ArrowRight className="h-4 w-4" />
             </button>
          )}
        </div>

      </div>
    </div>
  );
}
