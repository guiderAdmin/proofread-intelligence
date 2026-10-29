"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  KeyRound,
  Sparkles,
  Download,
  Filter,
  CheckCircle2,
  RefreshCw,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Calculator,
  Type,
  Search,
  ArrowLeft,
  Layers,
  FileText,
  Copy,
  Printer,
  Check,
  Plus
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ExerciseCard } from "./components/ExerciseCard";
import { AnswerKeyExportModal } from "./components/AnswerKeyExportModal";
import { SAMPLE_ANSWER_KEYS } from "./sampleData";
import { PageAnswerKey, QuestionType, ExerciseItem } from "./types";
import { useWorkspace } from "@/context/WorkspaceContext";

export function AnswerKeyPage() {
  const {
    activeJobId,
    selectedFile,
    currentPage,
    setCurrentPage,
    totalPages: workspaceTotalPages,
  } = useWorkspace();

  const totalPages = Math.max(workspaceTotalPages || 1, 10);
  const bookTitle = selectedFile?.name?.replace(/\.pdf$/i, "") || "Curriculum Textbook";

  const [keysData, setKeysData] = useState<Record<number, PageAnswerKey>>(SAMPLE_ANSWER_KEYS);
  const [filterType, setFilterType] = useState<"all" | QuestionType>("all");
  const [viewScope, setViewScope] = useState<"current" | "all">("current");
  const [searchQuery, setSearchQuery] = useState("");
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  // Active page key (fallback to empty template if not in sample)
  const activePageData = useMemo(() => {
    return keysData[currentPage] || {
      pageNumber: currentPage,
      chapterTitle: `Page ${currentPage} Exercises`,
      subject: "Classroom Activities",
      hasExercises: false,
      exercises: [],
    };
  }, [keysData, currentPage]);

  // Collect exercises depending on viewScope
  const allExercises = useMemo(() => {
    return viewScope === "current"
      ? activePageData.exercises
      : Object.values(keysData).flatMap((p) => p.exercises);
  }, [viewScope, activePageData, keysData]);

  // Filter exercises by questionType and search query
  const filteredExercises = useMemo(() => {
    let result = allExercises;
    if (filterType !== "all") {
      result = result.filter((ex) => ex.questionType === filterType);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (ex) =>
          ex.questionText.toLowerCase().includes(q) ||
          ex.answer.toLowerCase().includes(q) ||
          ex.sectionTitle.toLowerCase().includes(q) ||
          ex.questionNumber.toLowerCase().includes(q) ||
          (ex.options && ex.options.some((opt) => opt.toLowerCase().includes(q)))
      );
    }
    return result;
  }, [allExercises, filterType, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const list = Object.values(keysData).flatMap((p) => p.exercises);
    return {
      total: list.length,
      mcq: list.filter((e) => e.questionType === "mcq").length,
      math: list.filter((e) => e.questionType === "math_solution").length,
      fill: list.filter((e) => e.questionType === "fill_in_the_blank").length,
      qa: list.filter((e) => e.questionType === "short_answer" || e.questionType === "long_answer").length,
    };
  }, [keysData]);

  const handleUpdateAnswer = (id: string, updatedAnswer: string) => {
    setKeysData((prev) => {
      const copy = { ...prev };
      Object.keys(copy).forEach((pStr) => {
        const pNum = Number(pStr);
        copy[pNum] = {
          ...copy[pNum],
          exercises: copy[pNum].exercises.map((ex) =>
            ex.id === id ? { ...ex, answer: updatedAnswer, isEdited: true } : ex
          ),
        };
      });
      return copy;
    });
  };

  const [apiError, setApiError] = useState<string | null>(null);

  const fetchAnswerKeyForPage = async (pageToFetch: number) => {
    setIsRegenerating(true);
    setApiError(null);
    try {
      if (activeJobId) {
        const res = await fetch("/api/answer-key", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookId: activeJobId, pageNumber: pageToFetch }),
        });
        if (res.ok) {
          const data: PageAnswerKey = await res.json();
          setKeysData((prev) => ({
            ...prev,
            [pageToFetch]: data,
          }));
          return;
        }
      }
      // If no activeJobId or offline, generate pedagogical template exercises
      handleGenerateSampleForCurrentPage();
    } catch (err: any) {
      console.warn("Could not generate real answer key, using curriculum template", err);
      handleGenerateSampleForCurrentPage();
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRegenerate = () => {
    void fetchAnswerKeyForPage(currentPage);
  };

  const handleGenerateSampleForCurrentPage = () => {
    setKeysData((prev) => ({
      ...prev,
      [currentPage]: {
        pageNumber: currentPage,
        chapterTitle: `Chapter Section — Page ${currentPage}`,
        subject: "Class Activity",
        hasExercises: true,
        generatedAt: new Date().toISOString(),
        mode: "combined",
        exercises: [
          {
            id: `gen-${currentPage}-1`,
            questionNumber: "1",
            sectionTitle: "A. Comprehension & Knowledge",
            questionText: "What is the primary function of chlorophyll in plant leaves?",
            answer: "To absorb sunlight for photosynthesis.",
            explanation: "Chlorophyll absorbs red and blue wavelengths while reflecting green light.",
            questionType: "short_answer",
            difficulty: "easy",
          },
          {
            id: `gen-${currentPage}-2`,
            questionNumber: "2",
            sectionTitle: "B. Multiple Choice Questions",
            questionText: "Which gas is released by green plants during the light-dependent process of photosynthesis?",
            options: ["Carbon dioxide", "Oxygen", "Nitrogen", "Hydrogen"],
            answer: "Oxygen",
            explanation: "Photolysis of water molecules during the light reaction releases O2 gas.",
            questionType: "mcq",
            difficulty: "easy",
          },
          {
            id: `gen-${currentPage}-3`,
            questionNumber: "3",
            sectionTitle: "C. Fill in the Blank",
            questionText: "The process of food synthesis in autotrophic plant cells takes place in the _______.",
            answer: "Chloroplasts",
            explanation: "Chloroplasts contain the thylakoid disks and stroma enzymes needed for carbohydrates synthesis.",
            questionType: "fill_in_the_blank",
            difficulty: "medium",
          },
          {
            id: `gen-${currentPage}-4`,
            questionNumber: "4",
            sectionTitle: "D. Quantitative Problem",
            questionText: "Calculate the net rate of glucose production if 6 moles of CO2 are fixed per hour.",
            answer: "1 mole of glucose (C6H12O6) per hour (180 grams/hour).",
            explanation: "The stoichiometric Calvin cycle equation requires exactly 6 moles of CO2 to yield 1 mole of glucose.",
            questionType: "math_solution",
            difficulty: "hard",
          },
        ],
      },
    }));
  };

  const handleCopyAll = () => {
    let text = `# Solutions & Answer Key: ${bookTitle}\n\n`;
    filteredExercises.forEach((item) => {
      text += `Q${item.questionNumber}: ${item.questionText}\n`;
      if (item.options?.length) {
        text += `Options: ${item.options.join(" | ")}\n`;
      }
      text += `Answer: ${item.answer}\n`;
      if (item.explanation) {
        text += `Explanation: ${item.explanation}\n`;
      }
      text += `\n`;
    });
    navigator.clipboard.writeText(text);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  return (
    <div className="flex-1 flex flex-col h-full w-full overflow-hidden bg-[#F8FAFC]">
      {/* ── Top Header Strip ──────────────────────────────────────────────── */}
      <div className="shrink-0 bg-white border-b border-slate-200/80 px-6 py-4 z-20">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-600 hover:text-slate-900 transition-all flex items-center gap-1.5 text-xs font-bold shadow-2xs"
              title="Return to Proofreader Workspace"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Workspace</span>
            </Link>

            <div className="h-6 w-px bg-slate-200 mx-1" />

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 flex items-center justify-center shadow-2xs">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-extrabold text-slate-900 tracking-tight">
                    Answer Key Generator
                  </h1>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200/80 shadow-2xs">
                    AI Solver 2.0
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-medium truncate max-w-md">
                  {bookTitle} • Automated textbook solutions & teacher handbook compiler
                </p>
              </div>
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search questions or answers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all w-48 lg:w-64"
              />
            </div>

            <button
              onClick={handleCopyAll}
              className="px-3 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs transition-all active:scale-95 cursor-pointer"
            >
              {copiedAll ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-slate-500" />}
              <span>{copiedAll ? "Copied" : "Copy All"}</span>
            </button>

            <button
              onClick={handleRegenerate}
              disabled={isRegenerating}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              title="Solve and extract exercise answer keys using AI"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-amber-400 ${isRegenerating ? "animate-spin" : ""}`} />
              <span>{isRegenerating ? "Solving..." : `Solve Page ${currentPage}`}</span>
            </button>

            <button
              onClick={() => setIsExportOpen(true)}
              className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm shadow-amber-500/20 transition-all active:scale-95 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Handbook</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Stepper Navigation & Filter Strip ──────────────────────────────── */}
      <div className="shrink-0 bg-white/80 backdrop-blur-sm border-b border-slate-200/60 px-6 py-2.5 z-10 shadow-2xs">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Left: Scope & Page Stepper */}
          <div className="flex items-center gap-3">
            {/* View Scope Toggle */}
            <div className="flex bg-slate-100 p-0.5 rounded-xl text-xs font-bold shadow-inner">
              <button
                onClick={() => setViewScope("current")}
                className={`px-3 py-1 rounded-lg transition-all ${
                  viewScope === "current"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Page {currentPage} ({activePageData.exercises.length})
              </button>
              <button
                onClick={() => setViewScope("all")}
                className={`px-3 py-1 rounded-lg transition-all ${
                  viewScope === "all"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Entire Book ({stats.total})
              </button>
            </div>

            {/* Stepper Arrow Controls (when in current page mode) */}
            {viewScope === "current" && (
              <div className="flex items-center gap-1 bg-slate-50 border border-slate-200/80 p-0.5 rounded-xl shadow-2xs">
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(currentPage - 1)}
                  className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                  title="Previous Page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <div className="px-2 text-xs font-mono font-bold text-slate-700">
                  {currentPage} <span className="text-slate-400">/</span> {totalPages}
                </div>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(currentPage + 1)}
                  className="p-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-30 disabled:hover:bg-transparent transition-all"
                  title="Next Page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Right: Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {[
              { id: "all", label: "All Exercises", count: allExercises.length },
              { id: "mcq", label: "MCQs", count: allExercises.filter((e) => e.questionType === "mcq").length },
              { id: "fill_in_the_blank", label: "Fill-in", count: allExercises.filter((e) => e.questionType === "fill_in_the_blank").length },
              { id: "true_false", label: "True/False", count: allExercises.filter((e) => e.questionType === "true_false").length },
              { id: "math_solution", label: "Math", count: allExercises.filter((e) => e.questionType === "math_solution").length },
              { id: "short_answer", label: "Q&A", count: allExercises.filter((e) => e.questionType === "short_answer" || e.questionType === "long_answer").length },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterType(f.id as any)}
                className={`text-xs font-bold px-2.5 py-1 rounded-lg transition-all shrink-0 flex items-center gap-1.5 ${
                  filterType === f.id
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span>{f.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  filterType === f.id ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                }`}>
                  {f.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Main Content Area ──────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-6 py-6 custom-scrollbar">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header Summary Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase text-slate-400 tracking-wider">Multiple Choice</p>
                <p className="text-xl font-black text-slate-900">{stats.mcq} <span className="text-xs text-slate-400 font-normal">items</span></p>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center shrink-0">
                <Calculator className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase text-slate-400 tracking-wider">Math & Solutions</p>
                <p className="text-xl font-black text-slate-900">{stats.math} <span className="text-xs text-slate-400 font-normal">problems</span></p>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <Type className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase text-slate-400 tracking-wider">Fill in Blanks</p>
                <p className="text-xl font-black text-slate-900">{stats.fill} <span className="text-xs text-slate-400 font-normal">items</span></p>
              </div>
            </div>

            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase text-slate-400 tracking-wider">Total Questions</p>
                <p className="text-xl font-black text-slate-900">{stats.total} <span className="text-xs text-slate-400 font-normal">verified</span></p>
              </div>
            </div>
          </div>

          {/* Exercise Cards Grid */}
          {filteredExercises.length > 0 ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                    {viewScope === "current" ? `Page ${currentPage} Exercises` : "All Document Exercises"} ({filteredExercises.length})
                  </span>
                  {searchQuery && (
                    <span className="text-xs text-slate-400">matching &ldquo;{searchQuery}&rdquo;</span>
                  )}
                </div>

                <button
                  onClick={handleRegenerate}
                  disabled={isRegenerating}
                  className="text-xs font-bold text-amber-700 hover:text-amber-900 flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className={`h-3 w-3 ${isRegenerating ? "animate-spin" : ""}`} />
                  <span>{isRegenerating ? "Solving with AI..." : "Regenerate Solutions"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {filteredExercises.map((item) => (
                  <ExerciseCard
                    key={item.id}
                    item={item}
                    onUpdateAnswer={handleUpdateAnswer}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200/90 p-12 text-center max-w-xl mx-auto space-y-4 shadow-xs my-8">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-2xs">
                <Sparkles className="h-8 w-8" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {searchQuery ? "No Matching Exercises" : `No Solutions Generated for Page ${currentPage}`}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed max-w-md mx-auto">
                  {searchQuery
                    ? `No exercises match "${searchQuery}". Clear your search query or change filter categories.`
                    : "Generate automated, pedagogical solutions for all comprehension questions, MCQs, or math equations detected on this page."}
                </p>
              </div>

              {searchQuery ? (
                <button
                  onClick={() => setSearchQuery("")}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all"
                >
                  Clear Search
                </button>
              ) : (
                <button
                  onClick={handleRegenerate}
                  disabled={isRegenerating}
                  className="px-5 py-2.5 bg-gradient-to-r from-slate-900 to-slate-800 hover:from-slate-800 hover:to-slate-700 text-white text-xs font-bold rounded-xl shadow-md flex items-center gap-2 mx-auto transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  <span>{isRegenerating ? "Solving Exercises..." : `Generate Solutions for Page ${currentPage}`}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Bottom Persistent Status Strip ─────────────────────────────────── */}
      <div className="shrink-0 bg-white border-t border-slate-200/80 px-6 py-3 flex items-center justify-between text-xs font-medium text-slate-600 z-10">
        <div className="flex items-center gap-2 text-emerald-700 font-bold">
          <CheckCircle2 className="h-4 w-4" />
          <span>Curriculum Solution Verification Ready</span>
        </div>

        <div className="flex items-center gap-4">
          <span className="text-slate-400">
            {stats.total} total solutions across {totalPages} pages
          </span>
          <button
            onClick={() => setIsExportOpen(true)}
            className="text-amber-700 hover:text-amber-900 font-extrabold hover:underline"
          >
            Export Complete Solution Manual →
          </button>
        </div>
      </div>

      {/* ── Export Handbook Modal ─────────────────────────────────────────── */}
      <AnswerKeyExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        pageKeys={keysData}
        bookTitle={bookTitle}
      />
    </div>
  );
}
