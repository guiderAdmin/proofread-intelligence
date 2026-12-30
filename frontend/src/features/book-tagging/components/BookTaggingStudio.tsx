"use client";

import React, { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  FileUp,
  FolderOpen,
  Info,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  CLIENT_STAGE_OPTIONS,
  CLIENT_STAGE_SUBJECT_MAP,
  inferNcfFromClassAndSubject,
} from "../lib/stageMapperClient";
import { useBookTagging, type ProofreaderBookOption } from "../hooks/useBookTagging";
import { ActivityAuditCard } from "./ActivityAuditCard";
import { TaggingLeaderLine } from "./TaggingLeaderLine";
import { TaggingWorkspaceChrome } from "./TaggingWorkspaceChrome";
import { ExtractActivitiesStage } from "./ExtractActivitiesStage";
import { AgentTracePanel } from "./AgentTracePanel";
import { CoverageGapsStage } from "./CoverageGapsStage";
import { ExportStage } from "./ExportStage";
import { TaggingAuditorDrawer } from "./modals/TaggingAuditorDrawer";
import { TagMemoryManagerModal } from "./modals/TagMemoryManagerModal";
import type {
  ActivityAuditItem,
  AuditStatus,
  EducationalStage,
  ExtractedActivityBlock,
  TaggingGranularity,
  TaggingWorkflowStep,
} from "../types";

const TaggingDocumentPreview = dynamic(
  () => import("./TaggingDocumentPreview").then((mod) => mod.TaggingDocumentPreview),
  { ssr: false }
);

interface BookTaggingStudioProps {
  activeProofreaderBookId?: string | null;
  activeProofreaderBookTitle?: string | null;
  activeProofreaderPage?: number;
  embeddedInAppShell?: boolean;
  onBack?: () => void;
}

export const BookTaggingStudio: React.FC<BookTaggingStudioProps> = ({
  activeProofreaderBookId = null,
  activeProofreaderPage = 1,
  embeddedInAppShell = false,
  onBack,
}) => {
  const {
    stage,
    setStage,
    subject,
    setSubject,
    language,
    setLanguage,
    taggingGranularity,
    setTaggingGranularity,
    supervisedOnly,
    setSupervisedOnly,
    targetSdgs,
    setTargetSdgs,
    catalog,
    catalogLoading,
    proofreaderBooks,
    sessions,
    activeSession,
    pdfSource,
    clearActiveSession,
    activities,
    omittedCount,
    chatMessages,
    isExtracting,
    extractionProgress,
    isAuditing,
    auditProgress,
    stopAudit,
    memoryRules,
    activityLabelRules,
    agentTrace,
    extractedQueue,
    extractionStats,
    excludedBlockIds,
    isExtractingBlocks,
    runExtractActivities,
    toggleBlockIncluded,
    toggleMemoryRuleAutoApply,
    deleteMemoryRuleById,
    saveCustomMemoryRule,
    createActivityLabel,
    confirmActivityLabel,
    toggleActivityLabel,
    deleteActivityLabel,
    teachNoiseExclusionFromBlock,
    isChatLoading,
    errorMessage,
    setErrorMessage,
    toastMessage,
    notify,
    openSession,
    importProofreaderBook,
    uploadStandaloneFile,
    deleteSession,
    runWholeBookAudit,
    sendAuditorChat,
    setActivityDecision,
    editAndLearnActivity,
  } = useBookTagging(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const reviewSplitRef = useRef<HTMLDivElement>(null);

  // Start screen staged selection
  const [selectedSource, setSelectedSource] = useState<
    | { kind: "proofreader"; book: ProofreaderBookOption }
    | { kind: "upload"; file: File }
    | null
  >(null);
  const [showSdgEditor, setShowSdgEditor] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);

  // 5-Step Workspace state (01 Upload & Setup -> 02 Map & Extract -> 03 AI Tagging -> 04 Review -> 05 Export)
  const [activeStep, setActiveStep] = useState<TaggingWorkflowStep>("upload");
  const [reviewSubView, setReviewSubView] = useState<"cards" | "coverage">("cards");
  const [currentPage, setCurrentPage] = useState<number>(activeProofreaderPage || 1);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [scopeFilter, setScopeFilter] = useState<"page" | "book">("book");
  const [statusFilter, setStatusFilter] = useState<"All" | AuditStatus>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [bookSearch, setBookSearch] = useState("");
  const [isAuditorOpen, setIsAuditorOpen] = useState(false);
  const [auditorPrefill, setAuditorPrefill] = useState("");
  const [isMemoryModalOpen, setIsMemoryModalOpen] = useState(false);
  const [showInlineStageEditor, setShowInlineStageEditor] = useState(false);

  const availableSubjects = CLIENT_STAGE_SUBJECT_MAP[stage] || CLIENT_STAGE_SUBJECT_MAP.Middle;

  const handleStageChange = (newStage: EducationalStage) => {
    setStage(newStage);
    const list = CLIENT_STAGE_SUBJECT_MAP[newStage];
    if (list && !list.includes(subject)) {
      setSubject(list[0]);
    }
  };

  const toggleSdg = (code: string) => {
    setTargetSdgs((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code].slice(0, 6)
    );
  };

  const selectProofreaderCandidate = (book: ProofreaderBookOption) => {
    setSelectedSource({ kind: "proofreader", book });
    const inferred = inferNcfFromClassAndSubject(book.classLevel || "", book.subject || "");
    if (inferred.applicable && inferred.stage) {
      setStage(inferred.stage);
      if (inferred.subject) setSubject(inferred.subject);
    }
  };

  const existingSessionForCandidate = useMemo(() => {
    if (selectedSource?.kind !== "proofreader") return null;
    return sessions.find((s) => s.proofreaderBookId === selectedSource.book.id) || null;
  }, [selectedSource, sessions]);

  const handleStartExtractAndTag = async () => {
    if (!selectedSource || isLaunching) return;
    setIsLaunching(true);
    setCurrentPage(1);
    const config = { stage, subject, language, taggingGranularity, targetSdgs };
    try {
      const loaded =
        selectedSource.kind === "proofreader"
          ? await importProofreaderBook(selectedSource.book.id, {
              refreshText: true,
              overrideConfig: config,
            })
          : await uploadStandaloneFile(selectedSource.file, config);

      if (loaded) {
        setActiveStep("extract");
        await runExtractActivities(loaded, config);
      }
    } finally {
      setIsLaunching(false);
    }
  };

  const handleOpenExistingTags = async (targetSessionId?: string, startPage = 1) => {
    const idToOpen = targetSessionId || existingSessionForCandidate?.id;
    if (!idToOpen) return;
    setCurrentPage(startPage || 1);
    const opened = await openSession(idToOpen);
    if (opened) {
      void runExtractActivities(opened, {
        stage: opened.stage,
        subject: opened.subject,
        language: opened.language,
        taggingGranularity: opened.taggingGranularity || taggingGranularity,
        targetSdgs: opened.targetSdgs,
      });
      setActiveStep(opened.activities && opened.activities.length > 0 ? "review" : "extract");
    }
  };

  const handleLaunchAiTaggingFromStep1 = async () => {
    if (!activeSession) return;
    setActiveStep("tagging");
    const result = await runWholeBookAudit({
      batchSize: 3,
      skipMemoryMatched: true,
      excludedSegmentIds: Array.from(excludedBlockIds),
    });
    if (result.ok) {
      setActiveStep("review");
      setScopeFilter("book");
    }
  };

  const handleInspectBoundsFromQueue = (block: ExtractedActivityBlock) => {
    setCurrentPage(block.pageNumber || 1);
    const matchingAct = activities.find((a) => a.id === block.id);
    if (matchingAct) setSelectedActivityId(matchingAct.id);
    setScopeFilter("page");
    setActiveStep("review");
  };

  const activityPageNum = (a: ActivityAuditItem) =>
    a.pageNum || Number(String(a.pageNumber || "").replace(/\D+/g, "")) || 1;

  const pageActivities = useMemo(
    () => activities.filter((a) => activityPageNum(a) === currentPage),
    [activities, currentPage]
  );

  // Assign stable 1-based page index numbers (#1, #2...) matching the bounded preview borders
  const pageIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    pageActivities.forEach((act, idx) => map.set(act.id, idx + 1));
    return map;
  }, [pageActivities]);

  const counts = useMemo(() => {
    const base = scopeFilter === "page" ? pageActivities : activities;
    const map = { All: base.length, Incorrect: 0, Missing: 0, Correct: 0, "Needs Review": 0 };
    for (const a of base) {
      if (a.auditStatus in map) map[a.auditStatus as AuditStatus] += 1;
    }
    return map;
  }, [activities, pageActivities, scopeFilter]);

  const filteredActivities = useMemo(() => {
    const base = scopeFilter === "page" ? pageActivities : activities;
    return base.filter((a) => {
      if (statusFilter !== "All" && a.auditStatus !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const text = `${a.activityName} ${a.competencyCode} ${a.curricularGoalCode} ${a.skillName} ${(a.sdgGoals || []).join(" ")} ${a.sourceExcerpt || ""} pg ${activityPageNum(a)}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [activities, pageActivities, scopeFilter, statusFilter, searchQuery]);

  const selectedActivity = useMemo(
    () =>
      activities.find((a) => a.id === selectedActivityId) ||
      pageActivities[0] ||
      filteredActivities[0] ||
      null,
    [activities, pageActivities, filteredActivities, selectedActivityId]
  );

  const handleSelectActivity = (act: ActivityAuditItem) => {
    setSelectedActivityId(act.id);
    const p = activityPageNum(act);
    if (p && p !== currentPage) setCurrentPage(p);
    setTimeout(() => {
      document.getElementById(`tag-card-${act.id}`)?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }, 60);
  };

  const handleDiscussActivity = (act: ActivityAuditItem) => {
    setAuditorPrefill(
      `Check ${act.pageNumber} "${act.activityName}": why does ${act.curricularGoalCode} | ${act.competencyCode} (${act.skillName}) fit best?`
    );
    setIsAuditorOpen(true);
  };

  const handleCopyFixSheet = (subset: ActivityAuditItem[] = activities) => {
    if (!subset.length) return;
    const lines = subset.map((a) => {
      const target = `${a.curricularGoalCode || "NA"} | ${a.competencyCode} (${a.skillName})`;
      if (a.auditStatus === "Incorrect") {
        const printed = [a.printedCurricularGoal, a.printedCompetency].filter(Boolean).join(" | ");
        return `- [${a.pageNumber}] FIX "${printed}" -> "${target}" | ${a.activityName}`;
      }
      if (a.auditStatus === "Correct") {
        return `- [${a.pageNumber}] VERIFIED "${target}" | ${a.activityName}`;
      }
      return `- [${a.pageNumber}] INSERT "${target}" | ${a.activityName}`;
    });
    navigator.clipboard?.writeText(lines.join("\n"));
    notify("Copied complete fix sheet to clipboard");
  };

  const handleDownloadCsv = (subset: ActivityAuditItem[] = activities) => {
    if (!subset.length) return;
    const headers = [
      "Page",
      "Activity",
      "Status",
      "Source",
      "Action Required",
      "Decision",
      "CG Code",
      "Competency Code",
      "Skill",
      "SDGs",
      "Confidence",
      "Printed Tag",
      "Source Excerpt",
    ];
    const escape = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = subset.map((a) => {
      const target = `${a.curricularGoalCode || ""} | ${a.competencyCode} (${a.skillName})`;
      const printed = [a.printedCurricularGoal, a.printedCompetency].filter(Boolean).join(" | ");
      const action =
        a.auditStatus === "Incorrect"
          ? `Replace "${printed}" with "${target}"`
          : a.auditStatus === "Correct"
          ? "No change needed"
          : `Insert "${target}"`;
      return [
        a.pageNumber,
        a.activityName,
        a.auditStatus,
        a.tagSource || "ai",
        action,
        a.reviewDecision || "pending",
        a.curricularGoalCode || "",
        a.competencyCode,
        a.skillName,
        (a.sdgGoals || []).join("; "),
        typeof a.confidence === "number" ? Math.round(a.confidence * 100) + "%" : "",
        printed,
        a.sourceExcerpt || "",
      ]
        .map(escape)
        .join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(activeSession?.title || "book-tags").replace(/\s+/g, "_")}_ncf_tags.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = (subset: ActivityAuditItem[] = activities) => {
    if (!subset.length) return;
    const payload = {
      title: activeSession?.title || activeSession?.filename || "Textbook",
      stage,
      subject,
      exportedAt: new Date().toISOString(),
      activities: subset,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(activeSession?.title || "book-tags").replace(/\s+/g, "_")}_ncf_tags.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const approvedCount = useMemo(
    () => activities.filter((a) => a.reviewDecision === "approved").length,
    [activities]
  );

  const filteredBooks = proofreaderBooks.filter((b) => {
    if (!bookSearch.trim()) return true;
    const q = bookSearch.toLowerCase();
    return `${b.title || ""} ${b.originalName || ""} ${b.classLevel || ""} ${b.subject || ""}`
      .toLowerCase()
      .includes(q);
  });

  const effectiveStep: TaggingWorkflowStep = !activeSession ? "upload" : activeStep;

  return (
    <>
      {toastMessage && (
        <div className="fixed bottom-16 right-6 z-[200] bg-slate-900 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      <TaggingWorkspaceChrome
        activeStep={effectiveStep}
        hasActiveSession={Boolean(activeSession)}
        hasTags={activities.length > 0}
        onSelectStep={(step) => {
          setActiveStep(step);
          if (step === "extract" && activeSession && extractedQueue.length === 0 && !isExtractingBlocks) {
            void runExtractActivities();
          }
        }}
        filename={activeSession?.filename}
        approvedCount={approvedCount}
        totalTagsCount={activities.length}
        memoryRulesCount={memoryRules.length}
        onOpenMemoryManager={() => setIsMemoryModalOpen(true)}
        onEndSession={() => {
          clearActiveSession();
          setActiveStep("upload");
        }}
      >
        {/* STEP 01: UPLOAD & SETUP */}
        {effectiveStep === "upload" && (
          <div className="flex-1 w-full min-h-0 overflow-y-auto custom-scrollbar px-2 py-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.md,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setSelectedSource({ kind: "upload", file: f });
                e.target.value = "";
              }}
            />

            <div className="max-w-5xl mx-auto space-y-5">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/80">
                <div className="flex items-center gap-3">
                  {onBack && !embeddedInAppShell && (
                <button
                  type="button"
                  onClick={onBack}
                  className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <div className="w-9 h-9 rounded-xl bg-[#D85B2A] text-white flex items-center justify-center shadow-sm">
                <Tag className="h-4.5 w-4.5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">
                  Book Tagging Studio
                </h1>
                <p className="text-xs text-slate-500 font-medium">
                  Extract activities, auto-apply Tag Memory rules, run multimodal AI tagging &amp; approve with supervised learning.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMemoryModalOpen(true)}
                className="px-3 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Brain className="h-3.5 w-3.5 text-emerald-600" />
                <span>Tag Memory ({memoryRules.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAuditorOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-brand-50 border border-slate-200 hover:border-brand-200 text-slate-700 hover:text-brand-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#D85B2A]" />
                <span>Ask NCF AI</span>
              </button>
            </div>
          </div>

          {errorMessage && (
            <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
              <button type="button" onClick={() => setErrorMessage(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Step 1: Book Selection */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#D85B2A] text-white text-[10px] font-black flex items-center justify-center">
                    1
                  </span>
                  <FolderOpen className="h-4 w-4 text-[#D85B2A]" />
                  <h2 className="text-sm font-extrabold text-slate-900">Select Book</h2>
                </div>
                <div className="relative w-44">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={bookSearch}
                    onChange={(e) => setBookSearch(e.target.value)}
                    placeholder="Filter books…"
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-brand-400"
                  />
                </div>
              </div>

              {filteredBooks.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                  No Proofreader books saved yet. Upload a PDF on the right.
                </div>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                  {filteredBooks.map((b) => {
                    const isSel =
                      selectedSource?.kind === "proofreader" && selectedSource.book.id === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => selectProofreaderCandidate(b)}
                        className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-3 transition-all cursor-pointer ${
                          isSel
                            ? "border-[#D85B2A] bg-orange-50/60 ring-1 ring-[#D85B2A]/25"
                            : "border-slate-200 hover:border-brand-200 hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {b.title || b.originalName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {[b.classLevel, b.subject, `${b.pageCount} pages`]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 ${
                            isSel ? "bg-[#D85B2A] text-white" : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {isSel && <Check className="h-3 w-3" />}
                          <span>{isSel ? "Selected" : "Select"}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Standalone Upload */}
            <div
              onClick={() => fileInputRef.current?.click()}
              className={`md:col-span-5 bg-white rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center gap-3 transition-all cursor-pointer shadow-2xs ${
                selectedSource?.kind === "upload"
                  ? "border-[#D85B2A] bg-orange-50/40"
                  : "border-slate-300 hover:border-[#D85B2A] hover:bg-orange-50/20"
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-200 text-[#D85B2A] flex items-center justify-center">
                <FileUp className="h-6 w-6" />
              </div>
              {selectedSource?.kind === "upload" ? (
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="h-3 w-3" /> Selected PDF/MD
                  </span>
                  <h3 className="text-sm font-extrabold text-slate-900 truncate max-w-[220px]">
                    {selectedSource.file.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">Click to choose a different file</p>
                </div>
              ) : (
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Or Upload Chapter PDF / MD
                  </h3>
                  <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                    Works directly with any NCERT/school textbook PDF.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Curriculum Confirmation */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#D85B2A] text-white text-[10px] font-black flex items-center justify-center">
                  2
                </span>
                <Sparkles className="h-4 w-4 text-[#D85B2A]" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  Confirm Stage &amp; Subject
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSdgEditor((v) => !v)}
                className="text-xs font-bold text-[#D85B2A] hover:underline cursor-pointer"
              >
                SDGs: {targetSdgs.join(", ")} ({showSdgEditor ? "Done" : "Edit"})
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  NCF Stage
                </label>
                <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-xl gap-1">
                  {CLIENT_STAGE_OPTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => handleStageChange(s)}
                      className={`py-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        stage === s ? "bg-white text-[#D85B2A] shadow-2xs" : "text-slate-600"
                      }`}
                    >
                      {s === "Foundational"
                        ? "Foundational (1-2)"
                        : s === "Preparatory"
                        ? "Preparatory (3-5)"
                        : "Middle (6-8)"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Subject
                </label>
                <select
                  aria-label="Subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800"
                >
                  {availableSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Language
                </label>
                <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl gap-1">
                  {(["English", "Hindi"] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguage(lang)}
                      className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        language === lang ? "bg-white text-[#D85B2A] shadow-2xs" : "text-slate-600"
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tagging Granularity Mode Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div>
                <span className="text-xs font-bold text-slate-800">Tagging Granularity</span>
                <span className="ml-2 text-[11px] text-slate-500">
                  Tag each activity block separately or assign 1 overarching CG to the whole page.
                </span>
              </div>
              <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
                <button
                  type="button"
                  onClick={() => setTaggingGranularity("block")}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    taggingGranularity === "block"
                      ? "bg-white text-[#D85B2A] shadow-2xs"
                      : "text-slate-600"
                  }`}
                >
                  Per-Block (Multiple CGs)
                </button>
                <button
                  type="button"
                  onClick={() => setTaggingGranularity("whole_page")}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    taggingGranularity === "whole_page"
                      ? "bg-[#D85B2A] text-white shadow-2xs"
                      : "text-slate-600"
                  }`}
                >
                  Whole Page (1 CG / Page)
                </button>
              </div>
            </div>

            {showSdgEditor && (
              <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                {(catalog?.sdgs || []).map((sdg) => {
                  const selected = targetSdgs.includes(sdg.code);
                  return (
                    <button
                      key={sdg.code}
                      type="button"
                      onClick={() => toggleSdg(sdg.code)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap cursor-pointer ${
                        selected
                          ? "bg-orange-50 border-[#D85B2A] text-[#B44419]"
                          : "bg-slate-50 border-slate-200 text-slate-600"
                      }`}
                    >
                      {sdg.code} · {sdg.title}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 font-medium">
                {selectedSource
                  ? selectedSource.kind === "proofreader"
                    ? `Ready: ${selectedSource.book.title || selectedSource.book.originalName} (${selectedSource.book.pageCount}p)`
                    : `Ready: ${selectedSource.file.name}`
                  : `${memoryRules.length} supervised Tag Memory rules active for ${stage} · ${subject}.`}
              </span>

              <div className="flex items-center gap-2.5">
                {existingSessionForCandidate && existingSessionForCandidate.activityCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleOpenExistingTags(
                        existingSessionForCandidate.id,
                        existingSessionForCandidate.lastActivePage || 1
                      )
                    }
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    Open Saved Review ({existingSessionForCandidate.activityCount})
                  </button>
                )}

                <button
                  type="button"
                  disabled={!selectedSource || isLaunching || isExtracting}
                  onClick={() => void handleStartExtractAndTag()}
                  className="px-5 py-2.5 rounded-xl bg-[#D85B2A] hover:bg-[#c04c1f] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm disabled:shadow-none transition-all cursor-pointer"
                >
                  {isLaunching || isExtracting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        {isExtracting ? `Extracting ${extractionProgress}%…` : "Opening Book…"}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>Extract Activities &amp; Match Memory</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {sessions.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Clock3 className="h-4 w-4 text-[#D85B2A]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  Recently Tagged Books (1-Click Open)
                </h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {sessions.slice(0, 9).map((s) => (
                  <div
                    key={s.id}
                    onClick={() => void handleOpenExistingTags(s.id, s.lastActivePage || 1)}
                    className="group p-3 rounded-xl border border-slate-200 hover:border-[#D85B2A]/60 hover:bg-orange-50/20 cursor-pointer flex items-start justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {s.title || s.filename}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {s.stage} · {s.subject} · {s.activityCount} tags ({s.pageCount}p)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteSession(s.id);
                      }}
                      aria-label="Delete tagging session"
                      className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-600 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
            </div>
          </div>
        )}

        {/* STEP 02: MAP & EXTRACT ACTIVITIES */}
        {effectiveStep === "extract" && activeSession && (
          <ExtractActivitiesStage
            filename={activeSession.filename}
            pageCount={activeSession.pageCount}
            pdfSource={pdfSource}
            proofreaderBookId={activeSession.proofreaderBookId}
            structuredMarkdown={activeSession.structuredMarkdown}
            stage={stage}
            subject={subject}
            language={language}
            taggingGranularity={taggingGranularity}
            supervisedOnly={supervisedOnly}
            targetSdgs={targetSdgs}
            catalog={catalog}
            onStageChange={handleStageChange}
            onSubjectChange={setSubject}
            onLanguageChange={setLanguage}
            onGranularityChange={(nextMode: TaggingGranularity) => {
              setTaggingGranularity(nextMode);
              void runExtractActivities(undefined, { taggingGranularity: nextMode });
            }}
            onSupervisedOnlyChange={(nextVal: boolean) => {
              setSupervisedOnly(nextVal);
              void runExtractActivities();
            }}
            onToggleSdg={toggleSdg}
            extractedQueue={extractedQueue}
            stats={extractionStats}
            excludedBlockIds={excludedBlockIds}
            onToggleBlock={toggleBlockIncluded}
            isExtracting={isExtractingBlocks}
            onReExtract={() => void runExtractActivities()}
            memoryRules={memoryRules}
            onToggleRuleAutoApply={toggleMemoryRuleAutoApply}
            onOpenMemoryManager={() => setIsMemoryModalOpen(true)}
            activityLabelRules={activityLabelRules}
            agentTrace={agentTrace}
            onSaveSupervisedLabel={createActivityLabel}
            onConfirmActivityLabel={confirmActivityLabel}
            onToggleActivityLabel={toggleActivityLabel}
            onDeleteActivityLabel={deleteActivityLabel}
            onTeachNoiseExclusion={(block) => void teachNoiseExclusionFromBlock(block)}
            onInspectBounds={handleInspectBoundsFromQueue}
            onRunAiTagging={() => void handleLaunchAiTaggingFromStep1()}
            isAuditing={isAuditing}
          />
        )}

        {/* STEP 03: AI TAGGING PROGRESS */}
        {effectiveStep === "tagging" && activeSession && (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 bg-[#F8FAFC] gap-4 overflow-y-auto">
            <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-xs p-7 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-orange-50 border border-orange-200 text-[#D85B2A] flex items-center justify-center">
                {isAuditing ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : (
                  <Sparkles className="h-6 w-6" />
                )}
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D85B2A]">
                  STEP 2 · MULTIMODAL AI TAGGING
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {isAuditing
                    ? `Tagging Pages ${auditProgress?.currentStart ?? 1}–${auditProgress?.currentEnd ?? 1} of ${activeSession.pageCount}`
                    : `${activities.length} Verified Tags Ready`}
                </h2>
                <p className="text-xs text-slate-500">
                  {memoryRules.length > 0
                    ? `Guided by ${memoryRules.length} learned Tag Memory rule(s) + official NCF 2023 framework.`
                    : `Inspecting bounded activity regions using official NCF 2023 goals and skills.`}
                </p>
              </div>

              {auditProgress?.active && (
                <div className="space-y-1.5">
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#D85B2A] transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (auditProgress.currentEnd / Math.max(1, auditProgress.totalPages)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="text-[11px] font-bold text-slate-500">
                    {auditProgress.tagsFound} tags mapped so far
                  </div>
                </div>
              )}

              <div className="flex items-center justify-center gap-2.5 pt-2">
                {isAuditing ? (
                  <>
                    <button
                      type="button"
                      onClick={stopAudit}
                      className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Stop Tagging</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveStep("review")}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Review Live Results ({activities.length}) →
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleLaunchAiTaggingFromStep1()}
                      className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 text-[#D85B2A]" />
                      <span>Run Whole-Book AI Tagging</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveStep("review")}
                      className="px-4 py-2 rounded-xl bg-[#D85B2A] hover:bg-[#c04c1f] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Open Author Review →
                    </button>
                  </>
                )}
              </div>
            </div>
            {agentTrace.length > 0 && (
              <div className="max-w-3xl w-full">
                <AgentTracePanel trace={agentTrace} compact />
              </div>
            )}
          </div>
        )}

        {/* STEP 04: AUTHOR REVIEW & COVERAGE */}
        {effectiveStep === "review" && activeSession && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8FAFC]">
            {/* Sub-header strip with Review Cards / Coverage & Gaps toggle */}
            <div className="shrink-0 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex bg-white border border-slate-200 p-0.5 rounded-xl shadow-2xs">
                <button
                  type="button"
                  onClick={() => setReviewSubView("cards")}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    reviewSubView === "cards"
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Author Review ({activities.length})
                </button>
                <button
                  type="button"
                  onClick={() => setReviewSubView("coverage")}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    reviewSubView === "coverage"
                      ? "bg-[#D85B2A] text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Coverage &amp; Gaps
                </button>
              </div>
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <button
                  type="button"
                  onClick={clearActiveSession}
                  className="px-3 py-1 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  ← Books
                </button>

                <h2 className="text-sm font-extrabold text-slate-900 truncate max-w-[240px]">
                  {activeSession.filename}
                </h2>

                <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-bold text-slate-600">
                  {activeSession.pageCount} pages
                </span>

                <button
                  type="button"
                  onClick={() => setShowInlineStageEditor((v) => !v)}
                  className="px-3 py-0.5 rounded-full bg-orange-50 border border-orange-200/80 text-[#B44419] text-[11px] font-bold cursor-pointer hover:bg-orange-100/70"
                >
                  {stage} · {subject === "All Subjects (Integrated)" ? "Integrated" : subject}
                </button>

                <div className="inline-flex bg-white border border-slate-200 p-0.5 rounded-full">
                  <button
                    type="button"
                    disabled={isAuditing}
                    onClick={() => {
                      if (taggingGranularity !== "block") {
                        setTaggingGranularity("block");
                        void runWholeBookAudit({
                          onlyPage: currentPage,
                          forceRetagPage: true,
                          configOverride: { taggingGranularity: "block" },
                        });
                      }
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold transition-colors cursor-pointer ${
                      taggingGranularity === "block"
                        ? "bg-slate-900 text-white"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    Multi-Block
                  </button>
                  <button
                    type="button"
                    disabled={isAuditing}
                    onClick={() => {
                      if (taggingGranularity !== "whole_page") {
                        setTaggingGranularity("whole_page");
                        void runWholeBookAudit({
                          onlyPage: currentPage,
                          forceRetagPage: true,
                          configOverride: { taggingGranularity: "whole_page" },
                        });
                      }
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold transition-colors cursor-pointer ${
                      taggingGranularity === "whole_page"
                        ? "bg-[#D85B2A] text-white"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    1 CG / Page
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAuditing ? (
                  <button
                    type="button"
                    onClick={stopAudit}
                    className="px-3 py-1.5 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>Stop ({auditProgress?.currentEnd ?? 1}/{activeSession.pageCount})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void runWholeBookAudit({ onlyPage: currentPage, forceRetagPage: true })
                    }
                    className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                    <span>Re-tag Page {currentPage}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAuditorPrefill("");
                    setIsAuditorOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Ask NCF AI</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveStep("export")}
                  className="px-4 py-1.5 rounded-full bg-[#D85B2A] hover:bg-[#c04c1f] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Approved ({approvedCount})</span>
                </button>
              </div>
            </div>

            {/* Optional quick inline stage/subject switcher when pill is clicked */}
            {showInlineStageEditor && (
              <div className="mx-4 mb-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-500">NCF Config:</span>
                <select
                  aria-label="Active Stage"
                  value={stage}
                  onChange={(e) => handleStageChange(e.target.value as EducationalStage)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold"
                >
                  {CLIENT_STAGE_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Active Subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold"
                >
                  {availableSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setIsMemoryModalOpen(true)}
                  className="ml-auto text-xs font-bold text-[#D85B2A] hover:underline cursor-pointer"
                >
                  Manage Tag Memory ({memoryRules.length})
                </button>
              </div>
            )}

            {errorMessage && (
              <div className="mx-4 mb-2 px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button type="button" onClick={() => setErrorMessage(null)}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {reviewSubView === "coverage" ? (
              <CoverageGapsStage
                stage={stage}
                subject={subject}
                activities={activities}
                catalog={catalog}
                onJumpToActivity={(act) => {
                  handleSelectActivity(act);
                  setScopeFilter("page");
                  setReviewSubView("cards");
                }}
                onGoToExport={() => setActiveStep("export")}
              />
            ) : (
            /* 50/50 Split Preview + Author Review Queue with Flexible LeaderLine */
            <div
              ref={reviewSplitRef}
              className="relative flex-1 min-h-0 px-4 pb-3 grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-hidden"
            >
              <TaggingLeaderLine
                rootRef={reviewSplitRef}
                fromId={
                  selectedActivity && activityPageNum(selectedActivity) === currentPage
                    ? `tag-box-${selectedActivity.id}`
                    : null
                }
                toId={
                  selectedActivity && activityPageNum(selectedActivity) === currentPage
                    ? `tag-card-${selectedActivity.id}`
                    : null
                }
                color={
                  selectedActivity?.auditStatus === "Incorrect"
                    ? "#D85B2A"
                    : selectedActivity?.auditStatus === "Correct"
                    ? "#10b981"
                    : selectedActivity?.auditStatus === "Needs Review"
                    ? "#d97706"
                    : "#6366f1"
                }
              />

              <section className="lg:col-span-6 h-full min-h-0 overflow-hidden">
                <TaggingDocumentPreview
                  pdfSource={pdfSource}
                  proofreaderBookId={activeSession.proofreaderBookId}
                  structuredMarkdown={activeSession.structuredMarkdown}
                  filename={activeSession.filename}
                  totalPages={activeSession.pageCount}
                  currentPage={currentPage}
                  onPageChange={(p) => setCurrentPage(p)}
                  pageActivities={pageActivities}
                  selectedActivity={selectedActivity}
                  onSelectActivity={handleSelectActivity}
                />
              </section>

              <section className="lg:col-span-6 h-full min-h-0 flex flex-col gap-3 overflow-hidden">
                {/* Filter Card matching Screenshot #1 */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 space-y-2.5 shrink-0 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex bg-slate-100 p-0.5 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setScopeFilter("page")}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          scopeFilter === "page" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                        }`}
                      >
                        Page {currentPage} ({pageActivities.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setScopeFilter("book")}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          scopeFilter === "book" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-500"
                        }`}
                      >
                        All Book ({activities.length})
                      </button>
                    </div>

                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search CG, SDG, or page..."
                        className="pl-8 pr-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-xs w-52 focus:outline-none focus:border-brand-400"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(
                      [
                        { key: "All", label: `All (${counts.All})`, count: counts.All },
                        { key: "Incorrect", label: `Needs Fix (${counts.Incorrect})`, count: counts.Incorrect },
                        { key: "Missing", label: `To Add (${counts.Missing})`, count: counts.Missing },
                        {
                          key: "Needs Review",
                          label: `Low Evidence (${counts["Needs Review"]})`,
                          count: counts["Needs Review"],
                        },
                        { key: "Correct", label: `Verified (${counts.Correct})`, count: counts.Correct },
                      ] as const
                    )
                      .filter((pill) => pill.key === "All" || pill.count > 0 || statusFilter === pill.key)
                      .map((pill) => (
                        <button
                          key={pill.key}
                          type="button"
                          onClick={() => setStatusFilter(pill.key)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                            statusFilter === pill.key
                              ? "bg-slate-900 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {pill.label}
                        </button>
                      ))}
                  </div>

                  {omittedCount > 0 && (
                    <div className="rounded-xl border border-amber-200/90 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 font-semibold flex items-center gap-2">
                      <Info className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                      <span>
                        {omittedCount} low-evidence block{omittedCount === 1 ? " was" : "s were"} skipped to keep all tags strictly grounded.
                      </span>
                    </div>
                  )}
                </div>

                {/* Scrollable Cards Stack */}
                <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 custom-scrollbar">
                  {filteredActivities.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3 shadow-2xs my-6">
                      <div className="w-10 h-10 mx-auto rounded-xl bg-orange-50 border border-orange-200 text-[#D85B2A] flex items-center justify-center">
                        <Sparkles className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-extrabold text-slate-900">
                        {isAuditing
                          ? `Scanning ${activeSession.filename}…`
                          : activities.length === 0
                          ? "No tags generated yet"
                          : scopeFilter === "page"
                          ? `No tags on Page ${currentPage}`
                          : "No tags match your filter"}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {activities.length === 0
                          ? `Go to Step 01 Extract Activities or click "Re-tag Page ${currentPage}" to start tagging.`
                          : `Switch to "All Book (${activities.length})" or click "Re-tag Page ${currentPage}".`}
                      </p>
                    </div>
                  ) : (
                    filteredActivities.map((act) => (
                      <div key={act.id} id={`tag-card-${act.id}`}>
                        <ActivityAuditCard
                          activity={act}
                          indexNumber={
                            activityPageNum(act) === currentPage
                              ? pageIndexMap.get(act.id)
                              : undefined
                          }
                          catalog={catalog}
                          isSelected={selectedActivity?.id === act.id}
                          onSelect={() => handleSelectActivity(act)}
                          onDecision={setActivityDecision}
                          onEditSave={editAndLearnActivity}
                          onDiscuss={handleDiscussActivity}
                        />
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
            )}
          </div>
        )}

        {/* STEP 05: EXPORT */}
        {effectiveStep === "export" && activeSession && (
          <ExportStage
            title={activeSession.title || activeSession.filename}
            stage={stage}
            subject={subject}
            activities={activities}
            memoryRules={memoryRules}
            onCopyFixSheet={handleCopyFixSheet}
            onDownloadCsv={handleDownloadCsv}
            onDownloadJson={handleDownloadJson}
          />
        )}
      </TaggingWorkspaceChrome>

      <TaggingAuditorDrawer
        open={isAuditorOpen}
        stage={stage}
        subject={subject}
        catalog={catalog}
        catalogLoading={catalogLoading}
        messages={chatMessages}
        isLoading={isChatLoading}
        hasDocument={Boolean(activeSession?.structuredMarkdown)}
        prefillText={auditorPrefill}
        onClose={() => setIsAuditorOpen(false)}
        onSend={sendAuditorChat}
      />

      <TagMemoryManagerModal
        open={isMemoryModalOpen}
        onClose={() => setIsMemoryModalOpen(false)}
        stage={stage}
        subject={subject}
        rules={memoryRules}
        catalog={catalog}
        onToggleAutoApply={toggleMemoryRuleAutoApply}
        onDeleteRule={deleteMemoryRuleById}
        onCreateRule={saveCustomMemoryRule}
      />
    </>
  );
};
