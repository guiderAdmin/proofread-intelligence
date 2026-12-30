"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { ProofreaderIssue, CustomMark, ProofreaderPageData } from "@features/proofreader";

export interface SelectedFileInfo {
  name: string;
  subject: string;
  size: string;
  pages: number;
  eta: string;
  rawFile?: File;
}

export interface SavedBookInfo {
  id: string;
  title: string;
  originalName?: string;
  pageCount: number;
  status: "setup" | "queued" | "context_approval" | "processing" | "paused" | "done" | "error";
  progress?: { done?: number; failed?: number };
  stats?: { issues?: number };
  createdAt?: string;
}

export interface WorkspaceContextType {
  activeJobId: string | null;
  setActiveJobId: (id: string | null) => void;
  selectedFile: SelectedFileInfo | null;
  setSelectedFile: React.Dispatch<React.SetStateAction<SelectedFileInfo | null>>;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  totalPages: number;
  setTotalPages: (pages: number) => void;
  stage: "upload" | "context_setup" | "analysis" | "dashboard" | "review" | "export";
  setStage: (stage: "upload" | "context_setup" | "analysis" | "dashboard" | "review" | "export") => void;
  issues: ProofreaderIssue[];
  setIssues: React.Dispatch<React.SetStateAction<ProofreaderIssue[]>>;
  customMarks: CustomMark[];
  setCustomMarks: React.Dispatch<React.SetStateAction<CustomMark[]>>;
  activeIssueId: number | null;
  setActiveIssueId: (id: number | null) => void;
  analysisStatus: "idle" | "setup" | "queued" | "context_approval" | "processing" | "paused" | "done" | "error";
  setAnalysisStatus: (status: any) => void;
  progress: number;
  setProgress: (val: number) => void;
  completedPages: number;
  setCompletedPages: (val: number) => void;
  indexedPages: number;
  setIndexedPages: (val: number) => void;
  savedBooks: SavedBookInfo[];
  setSavedBooks: React.Dispatch<React.SetStateAction<SavedBookInfo[]>>;
  refreshSavedBooks: () => Promise<void>;
  globalError: string | null;
  setGlobalError: (err: string | null) => void;
  resolvedCount: number;
  totalCount: number;
}

const WorkspaceContext = createContext<WorkspaceContextType | null>(null);

function readStorage(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  try {
    if (typeof window === "undefined") return;
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {}
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [activeJobId, setActiveJobIdState] = useState<string | null>(() => readStorage("pf_jobId"));
  const [stage, setStageState] = useState<"upload" | "context_setup" | "analysis" | "dashboard" | "review" | "export">(() => {
    const saved = readStorage("pf_stage");
    return ["upload", "context_setup", "analysis", "dashboard", "review", "export"].includes(saved || "")
      ? (saved as any)
      : "upload";
  });
  const [currentPage, setCurrentPageState] = useState<number>(() => {
    const saved = readStorage("pf_page");
    return saved ? Number(saved) || 1 : 1;
  });
  const [totalPages, setTotalPages] = useState<number>(0);
  const [completedPages, setCompletedPages] = useState<number>(0);
  const [indexedPages, setIndexedPages] = useState<number>(0);
  const [progress, setProgress] = useState<number>(0);
  const [analysisStatus, setAnalysisStatus] = useState<any>("idle");
  const [issues, setIssues] = useState<ProofreaderIssue[]>([]);
  const [customMarks, setCustomMarks] = useState<CustomMark[]>([]);
  const [activeIssueId, setActiveIssueId] = useState<number | null>(() => {
    const saved = readStorage("pf_issueId");
    return saved ? Number(saved) : null;
  });
  const [selectedFile, setSelectedFile] = useState<SelectedFileInfo | null>(() => {
    const raw = readStorage("pf_file");
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  });
  const [savedBooks, setSavedBooks] = useState<SavedBookInfo[]>([]);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const setActiveJobId = useCallback((id: string | null) => {
    setActiveJobIdState(id);
    writeStorage("pf_jobId", id);
  }, []);

  const setStage = useCallback((s: any) => {
    setStageState(s);
    writeStorage("pf_stage", s);
  }, []);

  const setCurrentPage = useCallback((p: number) => {
    setCurrentPageState(p);
    writeStorage("pf_page", String(p));
  }, []);

  useEffect(() => {
    if (selectedFile) {
      writeStorage("pf_file", JSON.stringify({
        name: selectedFile.name,
        subject: selectedFile.subject,
        size: selectedFile.size,
        pages: selectedFile.pages,
        eta: selectedFile.eta,
      }));
    } else {
      writeStorage("pf_file", null);
    }
  }, [selectedFile]);

  useEffect(() => {
    writeStorage("pf_issueId", activeIssueId !== null ? String(activeIssueId) : null);
  }, [activeIssueId]);

  const refreshSavedBooks = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/books`, { cache: "no-store" });
      if (res.ok) {
        const payload = await res.json();
        setSavedBooks(Array.isArray(payload?.books) ? payload.books : []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    void refreshSavedBooks();
  }, [refreshSavedBooks]);

  // If there's an activeJobId on mount but no totalPages, restore job snapshot
  useEffect(() => {
    if (!activeJobId || totalPages > 0) return;
    let active = true;
    fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/job?id=${encodeURIComponent(activeJobId)}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!active || !data?.book) return;
        const b = data.book;
        setTotalPages(b.pageCount || 0);
        setAnalysisStatus(b.status || "idle");
        if (!selectedFile) {
          setSelectedFile({
            name: b.originalName || b.title || "Document.pdf",
            subject: b.title || "Textbook",
            size: "Saved",
            pages: b.pageCount || 0,
            eta: "Ready",
          });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [activeJobId, totalPages, selectedFile]);

  const resolvedCount = issues.filter((i) => i.resolved || i.ignored).length + customMarks.length;
  const totalCount = issues.length + customMarks.length;

  return (
    <WorkspaceContext.Provider
      value={{
        activeJobId,
        setActiveJobId,
        selectedFile,
        setSelectedFile,
        currentPage,
        setCurrentPage,
        totalPages,
        setTotalPages,
        stage,
        setStage,
        issues,
        setIssues,
        customMarks,
        setCustomMarks,
        activeIssueId,
        setActiveIssueId,
        analysisStatus,
        setAnalysisStatus,
        progress,
        setProgress,
        completedPages,
        setCompletedPages,
        indexedPages,
        setIndexedPages,
        savedBooks,
        setSavedBooks,
        refreshSavedBooks,
        globalError,
        setGlobalError,
        resolvedCount,
        totalCount,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return ctx;
}
