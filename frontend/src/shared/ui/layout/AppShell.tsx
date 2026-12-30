"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Settings,
  KeyRound,
  Tag,
  ArrowLeft,
  AlertCircle,
  ChevronRight,
  LayoutGrid,
} from "lucide-react";
import { useWorkspace } from "@shared/context/WorkspaceContext";
import { AgenticBot } from "@/features/agentic-bot";

interface AppShellProps {
  children: React.ReactNode;
  currentTab?: "desktop" | "proofreading" | "book-tagging" | "answer-key" | "settings";
  activeTab?: "desktop" | "proofreading" | "book-tagging" | "answer-key" | "settings";
  pageTitle?: string;
  showBackButton?: boolean;
  hideFooter?: boolean;
  hideBreadcrumb?: boolean;
}

export function AppShell({
  children,
  currentTab: propCurrentTab,
  activeTab: propActiveTab,
  pageTitle,
  showBackButton = false,
  hideFooter = false,
  hideBreadcrumb = false,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    activeJobId,
    selectedFile,
    currentPage,
    setCurrentPage,
    totalPages,
    issues,
    customMarks,
    resolvedCount,
    totalCount,
    setStage,
    analysisStatus,
    setActiveJobId,
    setSelectedFile,
    setIssues,
    setCustomMarks,
  } = useWorkspace();

  const [showTerminateConfirm, setShowTerminateConfirm] = useState(false);

  const currentTab = propCurrentTab || propActiveTab || (
    pathname === "/"
      ? "desktop"
      : pathname === "/settings"
      ? "settings"
      : pathname === "/tagging"
      ? "book-tagging"
      : pathname === "/answer-key"
      ? "answer-key"
      : "proofreading"
  );

  const handleEndSession = () => {
    setActiveJobId(null);
    setSelectedFile(null);
    setIssues([]);
    setCustomMarks([]);
    setStage("upload");
    setShowTerminateConfirm(false);
    router.push("/proofreader");
  };

  return (
    <div className="flex h-screen w-full bg-[#F8FAFC] text-slate-900 overflow-hidden font-sans selection:bg-brand-500/20 selection:text-brand-700">
      {/* ── 1. Left Icon Rail (Persistent Navigation) ────────────────────────── */}
      <aside className="w-16 bg-white border-r border-slate-200 flex flex-col justify-between items-center py-6 shadow-sm z-50 shrink-0">
        <div className="flex flex-col gap-4 items-center">
          {/* Proof Intelligence / Proofreader Studio */}
          <Link
            href="/proofreader"
            id="proof-intelligence-dock"
            className={`relative mb-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-dashed bg-gradient-to-br from-orange-50 to-white shadow-inner cursor-pointer hover:scale-105 transition-transform ${
              currentTab === "proofreading" ? "border-[#D85B2A]" : "border-orange-200"
            }`}
            title="Proofreading Studio"
            aria-label="Proofreading Studio"
          >
            <span className="h-7 w-7 rounded-full border border-orange-100 bg-white/80" />
          </Link>

          {/* Centralized Desktop Hub */}
          <Link
            href="/"
            title="Centralized Studio Desktop"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              currentTab === "desktop"
                ? "bg-slate-900 border border-slate-900 text-white shadow-xs"
                : "text-slate-400 hover:text-slate-800 hover:bg-slate-100 border border-transparent"
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
          </Link>

          {/* Book Tagging Studio */}
          <Link
            href="/tagging"
            title="Book Tagging (NCF / CG / SDG)"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              currentTab === "book-tagging"
                ? "bg-brand-50 border border-brand-200 text-brand-600 shadow-xs"
                : "text-slate-400 hover:text-brand-600 hover:bg-brand-50/50 border border-transparent"
            }`}
          >
            <Tag className="h-4 w-4" />
          </Link>

          {/* Answer Key Generator */}
          <Link
            href="/answer-key"
            title="Answer Key Generator"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              currentTab === "answer-key"
                ? "bg-amber-50 border border-amber-200 text-amber-600 shadow-xs"
                : "text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent"
            }`}
          >
            <KeyRound className="h-4 w-4" />
          </Link>

          {/* System Settings */}
          <Link
            href="/settings"
            title="Settings & System Health"
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
              currentTab === "settings"
                ? "bg-slate-50 border border-slate-200 text-slate-700 shadow-xs"
                : "text-slate-400 hover:text-slate-700 hover:bg-slate-50 border border-transparent"
            }`}
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>

        {/* Bottom Logo Tag */}
        <div className="text-[10px] font-black tracking-widest text-slate-300 uppercase rotate-180 [writing-mode:vertical-lr]">
          PROOFREADER
        </div>
      </aside>

      {/* ── 2. SAGE Agentic Bot (Docked & Persistent) ────────────────────────── */}
      <AgenticBot
        key={activeJobId || "no-project"}
        bookId={activeJobId}
        pageNumber={currentPage}
        stage={"review"}
        projectTitle={selectedFile?.name}
        sidebarIssueMap={issues
          .map((issue, index) => ({ number: index + 1, uid: issue.backendUid!, page: issue.page! }))
          .filter((issue) => issue.uid && issue.page)}
        activeIssueUid={undefined}
        onNavigatePage={(page) => {
          setCurrentPage(page);
          router.push("/proofreader");
        }}
      />

      {/* ── 3. Main Application Stage Shell ─────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 relative bg-[#F8FAFC] overflow-hidden">
        {/* Background glow graphics */}
        <div className="absolute top-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-brand-500/5 blur-[120px] pointer-events-none" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] rounded-full bg-blue-500/5 blur-[120px] pointer-events-none" />

        {/* Breadcrumb Navigation Strip for Non-Root Pages */}
        {!hideBreadcrumb && (pageTitle || showBackButton || pathname !== "/") && (
          <div className="shrink-0 bg-white/80 backdrop-blur-sm border-b border-slate-200/80 px-6 py-2.5 z-20 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
              <Link href="/" className="hover:text-slate-900 transition-colors">
                Desktop
              </Link>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-900 font-bold">{pageTitle || "Page"}</span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1 shadow-2xs"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Desktop</span>
              </Link>
            </div>
          </div>
        )}

        {/* Dynamic Page Content */}
        <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden">
          {children}
        </div>

        {/* ── 4. Persistent Bottom Status Bar (hidden when a feature renders its own dedicated session bar) ── */}
        {!hideFooter && (
        <footer className="shrink-0 bg-white/90 backdrop-blur-md px-6 py-2 h-11 border-t border-slate-200/80 flex justify-between items-center shadow-xs z-30 w-full">
          <div className="flex items-center gap-3">
            {selectedFile ? (
              <>
                <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold tracking-wider shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>SESSION ACTIVE</span>
                </div>
                <div className="w-1 h-1 rounded-full bg-slate-300" />
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/60 px-2.5 py-0.5 rounded-md text-slate-700 font-bold text-xs font-mono">
                  <FileText className="h-3.5 w-3.5 text-slate-400" />
                  <span className="truncate max-w-sm">{selectedFile.name}</span>
                </div>
              </>
            ) : (
              <div className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-500 border border-slate-200/80 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold tracking-wider shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span>NO ACTIVE SESSION</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/80 px-3 py-0.5 rounded-lg shadow-2xs">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">Reviewed:</span>
              <span className="text-slate-900 font-mono font-bold text-xs">{resolvedCount} / {totalCount}</span>
              {totalCount > 0 && (
                <div className="w-12 h-1.5 bg-slate-200 rounded-full overflow-hidden ml-1">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${(resolvedCount / totalCount) * 100}%` }}
                  />
                </div>
              )}
            </div>

            <button
              onClick={() => setShowTerminateConfirm(true)}
              disabled={!selectedFile}
              className={`px-3 py-0.5 rounded-lg transition-all font-bold text-xs shadow-2xs ${
                selectedFile
                  ? "bg-red-50 hover:bg-red-100 text-red-700 border border-red-200/80 active:scale-[0.98]"
                  : "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
              }`}
            >
              End Session
            </button>
          </div>
        </footer>
        )}
      </div>

      {/* Terminate Session Modal */}
      {showTerminateConfirm && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 border border-slate-200 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">End Session?</h3>
            <p className="text-slate-500 text-xs mb-6 leading-relaxed font-medium">
              This closes the active workspace view. Your findings and review decisions remain safely saved in Recent Proofreads.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowTerminateConfirm(false)}
                className="flex-1 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleEndSession}
                className="flex-1 px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm shadow-red-500/20"
              >
                End Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
