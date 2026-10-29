"use client";

import React, { useState } from "react";
import {
  KeyRound,
  X,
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
  Type
} from "lucide-react";
import { ExerciseCard } from "./components/ExerciseCard";
import { AnswerKeyExportModal } from "./components/AnswerKeyExportModal";
import { SAMPLE_ANSWER_KEYS } from "./sampleData";
import { PageAnswerKey, QuestionType } from "./types";

interface AnswerKeyDrawerProps {
  currentPage: number;
  setCurrentPage: (page: number) => void;
  totalPages: number;
  bookTitle?: string;
  onClose: () => void;
}

export function AnswerKeyDrawer({
  currentPage,
  setCurrentPage,
  totalPages,
  bookTitle = "Textbook",
  onClose,
}: AnswerKeyDrawerProps) {
  const [keysData, setKeysData] = useState<Record<number, PageAnswerKey>>(SAMPLE_ANSWER_KEYS);
  const [filterType, setFilterType] = useState<"all" | QuestionType>("all");
  const [viewScope, setViewScope] = useState<"current" | "all">("current");
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Active page key (fallback to empty template if not in sample)
  const activePageData = keysData[currentPage] || {
    pageNumber: currentPage,
    chapterTitle: `Page ${currentPage} Exercises`,
    subject: "Textbook Activities",
    hasExercises: false,
    exercises: [],
  };

  // Collect exercises depending on viewScope
  const allExercises = viewScope === "current"
    ? activePageData.exercises
    : Object.values(keysData).flatMap((p) => p.exercises);

  const filteredExercises = filterType === "all"
    ? allExercises
    : allExercises.filter((ex) => ex.questionType === filterType);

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

  const handleRegenerate = () => {
    setIsRegenerating(true);
    setTimeout(() => {
      setIsRegenerating(false);
    }, 1200);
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
            explanation: "Chlorophyll absorbs red and blue light while reflecting green light.",
            questionType: "short_answer",
            difficulty: "easy",
          },
          {
            id: `gen-${currentPage}-2`,
            questionNumber: "2",
            sectionTitle: "B. Multiple Choice",
            questionText: "Which gas is released by green plants during the process of photosynthesis?",
            options: ["Carbon dioxide", "Oxygen", "Nitrogen", "Hydrogen"],
            answer: "Oxygen",
            explanation: "Photolysis of water during light reactions releases oxygen (O2).",
            questionType: "mcq",
            difficulty: "easy",
          },
          {
            id: `gen-${currentPage}-3`,
            questionNumber: "3",
            sectionTitle: "C. Fill in the Blank",
            questionText: "The process of food synthesis in plants takes place in the _______ of cells.",
            answer: "Chloroplasts",
            explanation: "Chloroplasts contain the photosynthetic pigments and thylakoid membranes.",
            questionType: "fill_in_the_blank",
            difficulty: "medium",
          },
        ],
      },
    }));
  };

  return (
    <div className="flex flex-col h-full w-full bg-slate-50/70 overflow-hidden font-sans select-none">
      {/* Header Strip */}
      <div className="px-4 py-3.5 bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 flex items-center justify-center">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-black text-slate-800 tracking-wide">
                Answer Key Generator
              </h3>
              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                AI Solver
              </span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium truncate max-w-[180px]">
              {bookTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsExportOpen(true)}
            title="Export handbook or copy answers"
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onClose}
            title="Close Drawer"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scope Switcher & Page Navigation */}
      <div className="px-4 py-2.5 bg-white border-b border-slate-200/70 flex items-center justify-between gap-2 shrink-0">
        {/* Toggle Scope: Current Page vs All Book */}
        <div className="flex bg-slate-100 p-0.5 rounded-lg text-[10px] font-bold">
          <button
            onClick={() => setViewScope("current")}
            className={`px-2.5 py-1 rounded-md transition-all ${
              viewScope === "current"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Page {currentPage}
          </button>
          <button
            onClick={() => setViewScope("all")}
            className={`px-2.5 py-1 rounded-md transition-all ${
              viewScope === "all"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            All Book ({Object.values(keysData).reduce((a, b) => a + b.exercises.length, 0)})
          </button>
        </div>

        {/* Page Arrow Stepper */}
        {viewScope === "current" && (
          <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg">
            <button
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(currentPage - 1)}
              className="p-1 rounded text-slate-600 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <span className="text-[10px] font-bold font-mono px-1.5 text-slate-700">
              {currentPage} / {totalPages}
            </span>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(currentPage + 1)}
              className="p-1 rounded text-slate-600 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Filter Pills */}
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200/60 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        {[
          { id: "all", label: "All" },
          { id: "mcq", label: "MCQs" },
          { id: "fill_in_the_blank", label: "Fill-in" },
          { id: "true_false", label: "True/False" },
          { id: "math_solution", label: "Math" },
          { id: "short_answer", label: "Q&A" },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setFilterType(f.id as any)}
            className={`text-[10px] font-bold px-2 py-0.5 rounded-md transition-all shrink-0 ${
              filterType === f.id
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Main Drawer Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        {filteredExercises.length > 0 ? (
          <>
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                Exercises & Solutions ({filteredExercises.length})
              </span>
              <button
                onClick={handleRegenerate}
                disabled={isRegenerating}
                className="text-[10px] font-bold text-amber-700 hover:text-amber-900 flex items-center gap-1 disabled:opacity-50"
              >
                <RefreshCw className={`h-2.5 w-2.5 ${isRegenerating ? "animate-spin" : ""}`} />
                {isRegenerating ? "Solving..." : "Regenerate"}
              </button>
            </div>

            {filteredExercises.map((item) => (
              <ExerciseCard
                key={item.id}
                item={item}
                onUpdateAnswer={handleUpdateAnswer}
              />
            ))}
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-3 my-auto">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <Sparkles className="h-6 w-6" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-800">No Exercises on Page {currentPage}</h4>
              <p className="text-[11px] text-slate-400 mt-1 max-w-[220px]">
                Generate automated solutions for all questions, MCQs, or math problems detected on this page.
              </p>
            </div>
            <button
              onClick={handleGenerateSampleForCurrentPage}
              className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold rounded-lg shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Generate Answers for Page {currentPage}
            </button>
          </div>
        )}
      </div>

      {/* Footer Info Strip */}
      <div className="px-4 py-2.5 bg-white border-t border-slate-200/80 flex items-center justify-between text-[10px] font-medium text-slate-500 shrink-0">
        <span className="flex items-center gap-1 text-emerald-700 font-bold">
          <CheckCircle2 className="h-3 w-3" />
          Combined Analysis Ready
        </span>
        <button
          onClick={() => setIsExportOpen(true)}
          className="text-slate-700 font-bold hover:underline"
        >
          Export Handbook →
        </button>
      </div>

      {/* Export Modal */}
      <AnswerKeyExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        pageKeys={keysData}
        bookTitle={bookTitle}
      />
    </div>
  );
}
