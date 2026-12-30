"use client";

import React from "react";
import { FileText, AlertCircle, ChevronLeft } from "lucide-react";
import { ProofreaderIssue, ProofreaderPageData } from "../../types/proofreader";
import { Document, Page, pdfjs } from "react-pdf";

// Configure PDFjs worker safely at module level if on browser
if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = (process.env.NEXT_PUBLIC_BASE_PATH || "") + "/pdf.worker.min.js";
}

// Virtualized lazy loader: renders only near the viewport and unmounts offscreen canvases
// to prevent browser memory exhaustion on 100+ page PDFs.
function LazyPageWrapper({ children }: { children: React.ReactNode }) {
  const [isVisible, setIsVisible] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        // Mount when near viewport; unmount when scrolled away to free canvas GPU memory
        setIsVisible(entry.isIntersecting);
      },
      { rootMargin: "250px 0px" } // 250px buffer above & below viewport
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="w-full h-full flex items-center justify-center relative">
      {isVisible ? children : (
        <div className="w-full h-full bg-slate-50 flex flex-col items-center justify-center p-2">
          <div className="w-3/4 h-2 bg-slate-200 rounded mb-1.5" />
          <div className="w-1/2 h-1.5 bg-slate-200 rounded mb-1" />
          <div className="w-2/3 h-1.5 bg-slate-200 rounded" />
        </div>
      )}
    </div>
  );
}

interface PagesPreviewProps {
  totalPages: number;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  issues: ProofreaderIssue[];
  stage: string;
  setStage: (stage: any) => void;
  selectedFile: any;
  bookId?: string | null;
  pages?: ProofreaderPageData[];
  isOpen?: boolean;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
  onClose?: () => void;
}

export function PagesPreview({
  totalPages,
  currentPage,
  setCurrentPage,
  issues,
  stage,
  setStage,
  selectedFile,
  bookId,
  pages = [],
  isOpen,
  scrollContainerRef,
  onClose,
}: PagesPreviewProps) {
  const [fileUrl, setFileUrl] = React.useState<string | null>(null);
  const [detectedPages, setDetectedPages] = React.useState<number | null>(null);
  const isInitialScrollRef = React.useRef(true);
  const prevIsOpenRef = React.useRef(isOpen);

  React.useEffect(() => {
    if (selectedFile?.rawFile) {
      const url = URL.createObjectURL(selectedFile.rawFile);
      setFileUrl(url);
      setDetectedPages(null); // Reset when file changes
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setFileUrl(null);
      setDetectedPages(null);
    }
  }, [selectedFile?.rawFile]);

  React.useEffect(() => {
    if (!selectedFile?.rawFile && bookId) {
      setFileUrl(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/books/${bookId}/file`);
      setDetectedPages(null);
    }
  }, [bookId]);

  // Premium scroll behavior:
  // When opening the drawer, instantly center the active page (zero flash of page 1, zero whiz down).
  // When already open and navigating, gently smooth-scroll into view.
  React.useLayoutEffect(() => {
    const justOpened = Boolean(isOpen && !prevIsOpenRef.current);
    prevIsOpenRef.current = isOpen;

    if (isOpen === false) return;

    const el = document.getElementById(`preview-thumb-${currentPage}`);
    if (el) {
      if (isInitialScrollRef.current || justOpened) {
        if (scrollContainerRef?.current) {
          scrollContainerRef.current.scrollTop = Math.max(0, el.offsetTop - 120);
        } else {
          el.scrollIntoView({ behavior: "instant" as ScrollBehavior, block: "center" });
        }
        isInitialScrollRef.current = false;
      } else {
        el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }
  }, [currentPage, isOpen, detectedPages, scrollContainerRef]);

  const handleDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setDetectedPages(numPages);
  };

  if (!selectedFile) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
        <div className="w-12 h-16 rounded-md border-2 border-dashed border-slate-200 flex items-center justify-center">
          <FileText className="h-6 w-6 text-slate-300" />
        </div>
        <div className="text-center">
          <p className="text-[11px] font-semibold text-slate-500 leading-relaxed">No active document</p>
          <p className="text-[10px] text-slate-400 mt-0.5">Upload a PDF to view pages.</p>
        </div>
      </div>
    );
  }

  // Dynamically resolve pageCount based on loaded PDF pages, DB totalPages, or default to 1 skeleton while loading
  const pageCount = detectedPages || totalPages || (pages.length > 0 ? pages.length : 1);

  const renderPageButtons = () => {
    return Array.from({ length: pageCount }, (_, i) => i + 1).map((pageNo) => {
      const isActivePage = currentPage === pageNo && stage === "review";
      const pageIssues = issues.filter((i) => (i.page ?? i.pageIndex) === pageNo && !i.resolved && !i.ignored);
      const pData = pages.find((p) => (p.page_number ?? (p as any).pageNumber) === pageNo);
      const pageImageUrl = pData?.hasImage ? (pData?.image_url || (pData as any)?.imageUrl) : null;

      return (
        <button
          key={pageNo}
          id={`preview-thumb-${pageNo}`}
          onClick={() => {
            setCurrentPage(pageNo);
            setStage("review");
          }}
          className={`relative w-full flex flex-col items-center group transition-all duration-150 cursor-pointer ${
            isActivePage ? "scale-[1.02]" : "hover:scale-[1.01]"
          }`}
        >
          {/* Page thumbnail — A4 aspect ratio (roughly 1 / 1.414) */}
          <div
            className={`w-full rounded-2xl overflow-hidden bg-white transition-all duration-150 relative flex items-center justify-center p-1.5 ${
              isActivePage
                ? "border-2 border-orange-500 shadow-sm ring-2 ring-orange-500/10"
                : "border border-slate-200/90 hover:border-slate-300 shadow-2xs"
            }`}
            style={{ aspectRatio: "1 / 1.414" }}
          >
            {fileUrl ? (
              <div className="w-full h-full flex items-center justify-center overflow-hidden bg-white pointer-events-none rounded-xl">
                <LazyPageWrapper>
                  <Page
                    pageNumber={pageNo}
                    width={220}
                    renderTextLayer={false}
                    renderAnnotationLayer={false}
                    loading={
                      <div className="w-full h-full bg-slate-50 p-3 flex flex-col gap-1.5 animate-pulse">
                        <div className="h-2 rounded-full w-3/4 bg-slate-200" />
                        {Array.from({ length: 6 }).map((_, li) => (
                          <div
                            key={li}
                            className="h-1.5 rounded-full bg-slate-100"
                            style={{ width: `${60 + Math.sin(li * 1.7) * 30}%` }}
                          />
                        ))}
                      </div>
                    }
                  />
                </LazyPageWrapper>
              </div>
            ) : pageImageUrl ? (
              <LazyPageWrapper>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pageImageUrl}
                  alt={`Page ${pageNo}`}
                  loading="lazy"
                  crossOrigin="anonymous"
                  className="w-full h-full object-contain pointer-events-none select-none rounded-xl bg-white"
                />
              </LazyPageWrapper>
            ) : (
              <div className="w-full h-full bg-white p-3 flex flex-col gap-1.5 rounded-xl">
                <div className={`h-2 rounded-full w-3/4 ${isActivePage ? "bg-orange-200" : "bg-slate-200"}`} />
                {Array.from({ length: 8 }).map((_, li) => (
                  <div
                    key={li}
                    className={`h-1.5 rounded-full ${isActivePage ? "bg-orange-100" : "bg-slate-100"}`}
                    style={{ width: `${60 + Math.sin(li * 1.7) * 30}%` }}
                  />
                ))}
              </div>
            )}

            {/* Red Alert Badge with Issue Count on bottom-right matching screenshot */}
            {pageIssues.length > 0 && (
              <div
                className="absolute bottom-2.5 right-2.5 flex items-center gap-1 bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-sm z-30 animate-in fade-in"
                title={`${pageIssues.length} open alert${pageIssues.length > 1 ? "s" : ""} on page ${pageNo}`}
              >
                <AlertCircle className="h-3 w-3 stroke-[2.5]" />
                <span>{pageIssues.length}</span>
              </div>
            )}
          </div>

          {/* Centered Page label below thumbnail matching screenshot */}
          <div className="mt-2 text-center w-full">
            <span
              className={`text-xs font-bold tracking-tight transition-colors ${
                isActivePage ? "text-orange-600 font-extrabold" : "text-slate-400 group-hover:text-slate-600"
              }`}
            >
              Page {pageNo}
            </span>
          </div>
        </button>
      );
    });
  };

  return (
    <div className="flex flex-col gap-3 pb-4">
      {fileUrl ? (
        <Document file={fileUrl} onLoadSuccess={handleDocumentLoadSuccess} loading={<div className="text-[10px] text-slate-400 text-center py-4">Loading preview...</div>}>
          {renderPageButtons()}
        </Document>
      ) : (
        renderPageButtons()
      )}
    </div>
  );
}
