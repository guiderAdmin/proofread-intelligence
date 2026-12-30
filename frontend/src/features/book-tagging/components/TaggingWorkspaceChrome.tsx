"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
} from "lucide-react";
import type { TaggingWorkflowStep } from "../types";

interface TaggingWorkspaceChromeProps {
  activeStep: TaggingWorkflowStep;
  hasActiveSession: boolean;
  hasTags: boolean;
  onSelectStep: (step: TaggingWorkflowStep) => void;
  filename?: string | null;
  approvedCount: number;
  totalTagsCount: number;
  memoryRulesCount?: number;
  onOpenMemoryManager?: () => void;
  onEndSession: () => void;
  children: React.ReactNode;
}

const STEP_ITEMS: Array<{ id: TaggingWorkflowStep; num: string; label: string }> = [
  { id: "upload", num: "01", label: "Upload & Setup" },
  { id: "extract", num: "02", label: "Map & Extract" },
  { id: "tagging", num: "03", label: "AI Tagging" },
  { id: "review", num: "04", label: "Review" },
  { id: "export", num: "05", label: "Export" },
];

const STEP_ORDER: TaggingWorkflowStep[] = ["upload", "extract", "tagging", "review", "export"];

export const TaggingWorkspaceChrome: React.FC<TaggingWorkspaceChromeProps> = ({
  activeStep,
  hasActiveSession,
  hasTags,
  onSelectStep,
  filename,
  approvedCount,
  totalTagsCount,
  memoryRulesCount = 0,
  onOpenMemoryManager,
  onEndSession,
  children,
}) => {
  const [showTerminateConfirm, setShowTerminateConfirm] = useState(false);

  const isStepAvailable = (stepId: TaggingWorkflowStep) => {
    if (stepId === "upload") return true;
    if (stepId === "extract" || stepId === "tagging") return hasActiveSession;
    if (stepId === "review" || stepId === "export") return hasActiveSession && hasTags;
    return false;
  };

  const currentIdx = STEP_ORDER.indexOf(activeStep);
  const prevStep = currentIdx > 0 ? STEP_ORDER[currentIdx - 1] : null;
  const nextStep = currentIdx < STEP_ORDER.length - 1 ? STEP_ORDER[currentIdx + 1] : null;
  const canGoPrev = Boolean(prevStep && isStepAvailable(prevStep));
  const canGoNext = Boolean(nextStep && isStepAvailable(nextStep));

  return (
    <div className="flex-1 w-full mx-auto flex flex-col relative z-10 min-h-0 min-w-0 overflow-hidden px-4 xl:px-6 py-4 bg-[#F8FAFC] text-slate-900 font-sans">
      {/* EXACT Proofreader Stepper Header */}
      <div className="shrink-0 z-30 mb-4 w-full max-w-5xl mx-auto flex items-center justify-between gap-3">
        <button
          type="button"
          disabled={!canGoPrev}
          onClick={() => prevStep && canGoPrev && onSelectStep(prevStep)}
          aria-label="Previous stage"
          title="Previous stage"
          className="w-9 h-9 rounded-xl bg-white/90 hover:bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex-1 bg-white/80 backdrop-blur-sm rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.06)] border border-slate-200/80 px-3 py-2 flex relative overflow-hidden">
          {/* Animated background progress track */}
          <div className="absolute inset-y-2 left-3 right-3 rounded-xl bg-slate-50/80 pointer-events-none" />

          {STEP_ITEMS.map((step, idx) => {
            const isCompleted = idx < currentIdx;
            const isActive = activeStep === step.id;
            const isAvailable = isStepAvailable(step.id);

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => isAvailable && onSelectStep(step.id)}
                disabled={!isAvailable}
                className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl relative z-10 focus:outline-none group transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {isActive && (
                  <motion.div
                    layoutId="tagging-stepper-pill"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-brand-500 to-brand-600 shadow-lg shadow-brand-500/30"
                    transition={{ type: "spring", stiffness: 380, damping: 34 }}
                  />
                )}

                <div
                  className={`relative z-10 flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-black transition-all duration-300 ${
                    isActive
                      ? "bg-white/25 text-white ring-1 ring-white/40"
                      : isCompleted
                        ? "bg-slate-200/90 text-slate-700"
                        : "bg-slate-200/80 text-slate-400 group-hover:bg-slate-300/60 group-hover:text-slate-600"
                  }`}
                >
                  {isCompleted ? <CheckSquare className="h-3 w-3" /> : <span>{step.num}</span>}
                </div>

                <span
                  className={`relative z-10 text-[12.5px] font-semibold tracking-tight whitespace-nowrap transition-all duration-300 ${
                    isActive
                      ? "text-white"
                      : isCompleted
                        ? "text-slate-700"
                        : "text-slate-400 group-hover:text-slate-600"
                  }`}
                >
                  {step.label}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={!canGoNext}
          onClick={() => nextStep && canGoNext && onSelectStep(nextStep)}
          aria-label="Next stage"
          title="Next stage"
          className="w-9 h-9 rounded-xl bg-white/90 hover:bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0 transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {hasActiveSession && onOpenMemoryManager && (
          <button
            type="button"
            onClick={onOpenMemoryManager}
            className="hidden lg:flex relative flex-shrink-0 group items-center justify-center gap-2 px-4 py-2 rounded-xl transition-all duration-300 hover:bg-white border border-transparent hover:border-slate-200 cursor-pointer"
          >
            <div className="relative z-10 flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-black bg-slate-200/80 text-slate-500 group-hover:text-slate-700">
              <Database className="h-3 w-3" />
            </div>
            <span className="relative z-10 text-[12.5px] font-semibold tracking-tight whitespace-nowrap text-slate-500 group-hover:text-slate-800">
              Tag Memory ({memoryRulesCount})
            </span>
          </button>
        )}
      </div>

      {/* Main Dynamic Stage Body */}
      <div className="flex-1 min-h-0 relative flex flex-col overflow-hidden w-full">
        {children}
      </div>

      {/* EXACT Proofreader Session Bottom Strip */}
      <div className="mt-3 shrink-0 bg-white/90 backdrop-blur-md px-5 py-2 h-11 rounded-2xl border border-slate-200/80 flex justify-between items-center shadow-[0_4px_24px_rgba(0,0,0,0.04)] z-30 w-full max-w-5xl mx-auto">
        <div className="flex items-center gap-3 min-w-0">
          {hasActiveSession && filename ? (
            <>
              <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold tracking-wider shadow-2xs shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>SESSION ACTIVE</span>
              </div>
              <div className="w-1 h-1 rounded-full bg-slate-300 shrink-0" />
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/60 px-2.5 py-0.5 rounded-md text-slate-700 font-bold text-xs font-mono min-w-0">
                <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate max-w-sm">{filename}</span>
              </div>
            </>
          ) : (
            <div className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-500 border border-slate-200/80 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold tracking-wider shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-slate-400" />
              <span>NO ACTIVE SESSION</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/80 px-3 py-0.5 rounded-lg shadow-2xs">
            <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
              Approved:
            </span>
            <span className="text-slate-900 font-mono font-bold text-xs">
              {approvedCount} / {totalTagsCount}
            </span>
            {totalTagsCount > 0 && (
              <div className="w-12 h-1.5 bg-slate-200 rounded-full overflow-hidden ml-1">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${(approvedCount / totalTagsCount) * 100}%` }}
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowTerminateConfirm(true)}
            disabled={!hasActiveSession}
            className={`px-3 py-0.5 rounded-lg transition-all font-bold text-xs shadow-2xs ${
              hasActiveSession
                ? "bg-red-50 hover:bg-red-100 text-red-700 border border-red-200/80 active:scale-[0.98] cursor-pointer"
                : "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
            }`}
          >
            End Session
          </button>
        </div>
      </div>

      {/* EXACT Proofreader Terminate Session Modal */}
      {showTerminateConfirm && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-7 border border-slate-200 shadow-2xl">
            <div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mb-4">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">End Tagging Session?</h3>
            <p className="text-slate-500 text-sm mb-7 leading-relaxed font-medium">
              This closes the active tagging view. Your approved tags, supervised labels, and Tag Memory stay safely saved.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowTerminateConfirm(false)}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowTerminateConfirm(false);
                  onEndSession();
                }}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm cursor-pointer"
              >
                End Session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
