"use client";

import React from "react";
import Link from "next/link";
import {
  Settings, KeyRound, Tag, LayoutGrid,
  ChevronLeft, ChevronRight, X
} from "lucide-react";
import dynamic from "next/dynamic";
import { AnswerKeyDrawer } from "@features/answer-key";
import { ProofreaderIssue, ProofreaderPageData } from "@features/proofreader";

const PagesPreview = dynamic(
  () => import("@features/proofreader/components/preview/PagesPreview").then((mod) => mod.PagesPreview),
  { ssr: false }
);

interface AppSidebarProps {
  stage: string;
  setStage: (stage: any) => void;
  isSidebarExpanded: boolean;
  setIsSidebarExpanded: (v: boolean) => void;
  sidebarActiveTab: "proofreading" | "book-tagging" | "answer-key" | "settings";
  setSidebarActiveTab: (tab: "proofreading" | "book-tagging" | "answer-key" | "settings") => void;
  selectedFile: { name: string; subject: string; size: string; pages: number; eta: string; rawFile?: File } | null;
  bookId?: string | null;
  totalPages: number;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  isPreviewOpen: boolean;
  setIsPreviewOpen: (v: boolean) => void;
  issues: ProofreaderIssue[];
  pages?: ProofreaderPageData[];
}

export function AppSidebar({
  stage,
  setStage,
  isSidebarExpanded,
  setIsSidebarExpanded,
  sidebarActiveTab,
  setSidebarActiveTab,
  selectedFile,
  bookId,
  totalPages,
  currentPage,
  setCurrentPage,
  isPreviewOpen,
  setIsPreviewOpen,
  issues,
  pages = [],
}: AppSidebarProps) {
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    if (isPreviewOpen && stage === "review") {
      const el = document.getElementById(`preview-thumb-${currentPage}`);
      if (el && scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = Math.max(0, el.offsetTop - 120);
      }
    }
  }, [isPreviewOpen, stage, currentPage]);

  return (
    <>
      {/* 1. Leftmost Icon Rail (NO preview button here) */}
      <div className="w-16 bg-white border-r border-slate-200 flex flex-col justify-between items-center py-6 shadow-sm z-50 shrink-0 select-none">
        <div className="flex flex-col gap-4 items-center">
          {/* Proof Intelligence dock */}
          <div
            onClick={() => {
              setSidebarActiveTab("proofreading");
              setIsSidebarExpanded(false);
            }}
            id="proof-intelligence-dock"
            className="relative mb-1 flex h-12 w-12 min-w-[48px] min-h-[48px] aspect-square shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[#D85B2A] bg-gradient-to-br from-orange-50 to-white shadow-inner cursor-pointer hover:scale-105 transition-transform"
            title="Proofreading Studio"
            aria-label="Proofreading Studio"
            role="button"
            tabIndex={0}
          >
            <span className="h-7 w-7 min-w-[28px] min-h-[28px] aspect-square shrink-0 rounded-full border border-orange-100 bg-white/80 pointer-events-none" />
          </div>

          {/* Centralized Desktop Hub */}
          <Link
            href="/"
            title="Centralized Studio Desktop"
            className="w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer text-slate-400 hover:text-slate-800 hover:bg-slate-100 border border-transparent"
          >
            <LayoutGrid className="h-4 w-4" />
          </Link>

          {/* 1. Book Tagging Studio (Real Route — Independent Session) */}
          <Link
            href="/tagging"
            title="Book Tagging Studio (NCF / CG / SDG)"
            className="w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer text-slate-400 hover:text-brand-600 hover:bg-brand-50/50 border border-transparent"
          >
            <Tag className="h-4 w-4" />
          </Link>

          {/* 2. Answer Key Generator Drawer */}
          <button
            onClick={() => {
              if (sidebarActiveTab === "answer-key" && isSidebarExpanded) {
                setIsSidebarExpanded(false);
              } else {
                setSidebarActiveTab("answer-key");
                setIsSidebarExpanded(true);
              }
            }}
            title="Answer Key Generator"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              isSidebarExpanded && sidebarActiveTab === "answer-key"
                ? "bg-amber-50 border border-amber-200 text-amber-600 shadow-sm"
                : "text-slate-400 hover:text-slate-600 hover:bg-slate-50 border border-transparent"
            }`}
          >
            <KeyRound className="h-4 w-4" />
          </button>

          {/* 2. Settings Tab */}
          <button
            onClick={() => {
              setSidebarActiveTab("settings");
              setIsSidebarExpanded(false);
            }}
            title="Settings & System Health"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              !isSidebarExpanded && sidebarActiveTab === "settings"
                ? "bg-brand-50 border border-brand-100 text-brand-600 shadow-sm"
                : "text-slate-400 hover:text-slate-600 hover:bg-slate-50 border border-transparent"
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>

        {/* Chevron Toggle */}
        <button
          onClick={() => {
            if (!isSidebarExpanded) {
              setSidebarActiveTab("answer-key");
              setIsSidebarExpanded(true);
            } else {
              setIsSidebarExpanded(false);
            }
          }}
          title={isSidebarExpanded ? "Collapse Sidebar" : "Open Drawer"}
          className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center shadow-sm transition-all duration-200 cursor-pointer"
        >
          {isSidebarExpanded ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        </button>
      </div>

      {/* 2. Collapsible Drawer (Smooth move on the left, NOT above the canvas!) */}
      <div
        className={`h-full bg-white border-r border-slate-200 transition-all duration-300 ease-in-out flex flex-col overflow-hidden z-40 shrink-0 ${
          isSidebarExpanded && sidebarActiveTab === "answer-key"
            ? "w-96 opacity-100 shadow-sm"
            : isPreviewOpen && stage === "review"
            ? "w-72 opacity-100 shadow-sm"
            : "w-0 opacity-0 pointer-events-none"
        }`}
      >
        {isSidebarExpanded && sidebarActiveTab === "answer-key" ? (
          <div className="flex flex-col h-full w-96 shrink-0 overflow-hidden">
            <AnswerKeyDrawer
              currentPage={currentPage}
              setCurrentPage={setCurrentPage}
              totalPages={totalPages}
              bookTitle={selectedFile?.name || "Textbook"}
              onClose={() => setIsSidebarExpanded(false)}
            />
          </div>
        ) : stage === "review" ? (
          <div className="flex flex-col h-full w-72 shrink-0 overflow-hidden">
            {/* Header: PAGES PREVIEW with close button matching screenshot */}
            <div className="px-5 h-16 border-b border-slate-100 flex items-center justify-between shrink-0 bg-white">
              <h2 className="text-xs font-black text-slate-800 tracking-wider uppercase font-sans">
                PAGES PREVIEW
              </h2>
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="w-7 h-7 rounded-full bg-slate-100/70 hover:bg-slate-200 text-slate-500 hover:text-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                title="Close preview"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Scrollable Thumbnails List */}
            <div
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto p-4 custom-scrollbar"
            >
              <PagesPreview
                totalPages={totalPages}
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                issues={issues}
                stage={stage}
                setStage={setStage}
                selectedFile={selectedFile}
                bookId={bookId}
                pages={pages}
                isOpen={isPreviewOpen}
                scrollContainerRef={scrollContainerRef}
                onClose={() => setIsPreviewOpen(false)}
              />
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}
