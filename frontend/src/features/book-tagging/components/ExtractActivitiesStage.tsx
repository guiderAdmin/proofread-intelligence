"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  Ban,
  Check,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { CLIENT_STAGE_OPTIONS, CLIENT_STAGE_SUBJECT_MAP } from "../lib/stageMapperClient";
import { AgentTracePanel } from "./AgentTracePanel";
import type {
  ActivityBoundingBox,
  ActivityLabelKind,
  ActivityLabelRuleRecord,
  ActivityMatchStrategy,
  AgentDecisionStep,
  EducationalStage,
  ExtractedActivityBlock,
  ExtractionSummaryStats,
  KnowledgeCatalogResponse,
  PositionAnchor,
  TaggingGranularity,
  TagMemoryRuleRecord,
} from "../types";

const Step1PdfActivityMapper = dynamic(
  () => import("./Step1PdfActivityMapper").then((mod) => mod.Step1PdfActivityMapper),
  { ssr: false }
);

interface ExtractActivitiesStageProps {
  filename: string;
  pageCount: number;
  pdfSource: string | { data: Uint8Array } | null;
  proofreaderBookId?: string | null;
  structuredMarkdown?: string;
  stage: EducationalStage;
  subject: string;
  language: "English" | "Hindi";
  taggingGranularity: TaggingGranularity;
  supervisedOnly: boolean;
  targetSdgs: string[];
  catalog: KnowledgeCatalogResponse | null;
  onStageChange: (stage: EducationalStage) => void;
  onSubjectChange: (subject: string) => void;
  onLanguageChange: (lang: "English" | "Hindi") => void;
  onGranularityChange: (mode: TaggingGranularity) => void;
  onSupervisedOnlyChange: (val: boolean) => void;
  onToggleSdg: (code: string) => void;
  extractedQueue: ExtractedActivityBlock[];
  stats: ExtractionSummaryStats | null;
  excludedBlockIds: Set<string>;
  onToggleBlock: (blockId: string) => void;
  isExtracting: boolean;
  onReExtract: () => void;
  memoryRules: TagMemoryRuleRecord[];
  onToggleRuleAutoApply: (ruleId: string, autoApply: boolean) => void;
  onOpenMemoryManager: () => void;
  activityLabelRules: ActivityLabelRuleRecord[];
  agentTrace: AgentDecisionStep[];
  onSaveSupervisedLabel: (payload: {
    title: string;
    sampleExcerpt?: string;
    rawText?: string;
    sampleBox?: ActivityBoundingBox;
    activityFormat?: string;
    labelKind: ActivityLabelKind;
    matchStrategy: ActivityMatchStrategy;
    themeKeywords?: string[];
    mappedBlock?: {
      id?: string;
      pageNumber: number;
      rawText: string;
      positionAnchor?: PositionAnchor;
      box?: ActivityBoundingBox;
    };
  }) => Promise<ActivityLabelRuleRecord | null>;
  onConfirmActivityLabel?: (labelId: string) => void;
  onToggleActivityLabel: (labelId: string, enabled: boolean) => void;
  onDeleteActivityLabel: (labelId: string) => void;
  onTeachNoiseExclusion: (block: ExtractedActivityBlock) => void;
  onInspectBounds: (block: ExtractedActivityBlock) => void;
  onRunAiTagging: () => void;
  isAuditing: boolean;
}

type AnchorFilter = "all" | "middle" | "end" | "full_sheet";
type Step1RightTab = "queue" | "labels" | "memory";

export const ExtractActivitiesStage: React.FC<ExtractActivitiesStageProps> = ({
  filename,
  pageCount,
  pdfSource,
  proofreaderBookId,
  structuredMarkdown,
  stage,
  subject,
  language,
  taggingGranularity,
  supervisedOnly,
  targetSdgs,
  catalog,
  onStageChange,
  onSubjectChange,
  onLanguageChange,
  onGranularityChange,
  onSupervisedOnlyChange,
  onToggleSdg,
  extractedQueue,
  stats,
  excludedBlockIds,
  onToggleBlock,
  isExtracting,
  onReExtract,
  memoryRules,
  onToggleRuleAutoApply,
  onOpenMemoryManager,
  activityLabelRules,
  agentTrace,
  onSaveSupervisedLabel,
  onConfirmActivityLabel,
  onToggleActivityLabel,
  onDeleteActivityLabel,
  onTeachNoiseExclusion,
  onInspectBounds,
  onRunAiTagging,
  isAuditing,
}) => {
  const [anchorFilter, setAnchorFilter] = useState<AnchorFilter>("all");
  const [showRulesPanel, setShowRulesPanel] = useState(false);
  const [rightTab, setRightTab] = useState<Step1RightTab>("queue");
  const [mapperPage, setMapperPage] = useState(1);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  const availableSubjects = CLIENT_STAGE_SUBJECT_MAP[stage] || CLIENT_STAGE_SUBJECT_MAP.Middle;

  const selectedCount = useMemo(
    () => extractedQueue.filter((b) => !excludedBlockIds.has(b.id)).length,
    [extractedQueue, excludedBlockIds]
  );

  const pendingAiSelectedCount = useMemo(
    () =>
      extractedQueue.filter((b) => !excludedBlockIds.has(b.id) && !b.memoryMatch).length,
    [extractedQueue, excludedBlockIds]
  );

  const filteredQueue = useMemo(() => {
    if (anchorFilter === "all") return extractedQueue;
    return extractedQueue.filter((b) => b.positionAnchor === anchorFilter);
  }, [extractedQueue, anchorFilter]);

  const currentPageBlocks = useMemo(
    () => extractedQueue.filter((b) => Number(b.pageNumber) === mapperPage),
    [extractedQueue, mapperPage]
  );

  const safeMapperPage = Math.max(1, Math.min(Math.max(1, pageCount), mapperPage));

  const anchorLabel = (anchor: PositionAnchor) => {
    if (anchor === "middle") return { text: "Starts in Middle", cls: "bg-indigo-50 text-indigo-700 border-indigo-200/80" };
    if (anchor === "end") return { text: "Starts at End", cls: "bg-orange-50 text-[#D85B2A] border-orange-200/80" };
    if (anchor === "full_sheet") return { text: "Full Sheet", cls: "bg-violet-50 text-violet-700 border-violet-200/80" };
    return { text: "Starts at Top", cls: "bg-slate-100 text-slate-600 border-slate-200" };
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-[#F8FAFC] px-5 py-4 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#D85B2A]">
            <span>TAGGING STUDIO</span>
            <span>·</span>
            <span>STEP 1 · DEFINE WHAT TO TAG</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 font-bold normal-case tracking-normal text-[11px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {filename} · {pageCount} Pages
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Extracted Activities &amp; Tag Memory
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl">
            Activities are detected wherever they begin—middle of a page, end of a chapter, or full-page worksheets. Confirm what to tag before AI runs.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 pt-1 flex-wrap">
          <div className="inline-flex bg-white border border-slate-200 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => onGranularityChange("block")}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                taggingGranularity === "block"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Multi-Block CGs
            </button>
            <button
              type="button"
              onClick={() => onGranularityChange("whole_page")}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                taggingGranularity === "whole_page"
                  ? "bg-[#D85B2A] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Whole Page (1 CG)
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSupervisedOnlyChange(!supervisedOnly)}
            title="When ON, only manually bounded boxes and activities matching your taught patterns are queued and tagged"
            className={`px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
              supervisedOnly
                ? "bg-indigo-600 border-indigo-600 text-white shadow-2xs"
                : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            {supervisedOnly ? "Bounded Only: ON" : "Bounded Only"}
          </button>

          <button
            type="button"
            onClick={() => setShowRulesPanel((v) => !v)}
            className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              showRulesPanel
                ? "bg-brand-50 border-brand-300 text-brand-700"
                : "bg-white hover:bg-slate-50 border-slate-200 text-slate-700"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Detection Rules</span>
          </button>

          <button
            type="button"
            disabled={isAuditing || isExtracting}
            onClick={onRunAiTagging}
            className="px-4 py-2 rounded-xl bg-[#D85B2A] hover:bg-[#c04c1f] disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
          >
            {isAuditing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Starting AI Tagging…</span>
              </>
            ) : (
              <>
                <span>
                  Run AI Tagging ({pendingAiSelectedCount > 0 ? pendingAiSelectedCount : selectedCount})
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Inline Detection Rules Strip */}
      {showRulesPanel && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                NCF Stage
              </label>
              <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-xl gap-1">
                {CLIENT_STAGE_OPTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onStageChange(s)}
                    className={`py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                      stage === s ? "bg-white text-brand-700 shadow-2xs" : "text-slate-600"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Subject
              </label>
              <select
                value={subject}
                onChange={(e) => onSubjectChange(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800"
              >
                {availableSubjects.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                Language
              </label>
              <select
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as "English" | "Hindi")}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800"
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi</option>
              </select>
            </div>

            <div className="md:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={onReExtract}
                disabled={isExtracting}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                {isExtracting ? "Scanning…" : "Re-scan & Match"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[10.5px] font-bold text-slate-400 mr-1 py-1">Target SDGs:</span>
            {(catalog?.sdgs || []).map((sdg) => {
              const active = targetSdgs.includes(sdg.code);
              return (
                <button
                  key={sdg.code}
                  type="button"
                  onClick={() => onToggleSdg(sdg.code)}
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border whitespace-nowrap cursor-pointer ${
                    active
                      ? "bg-brand-50 border-brand-400 text-brand-800"
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  {sdg.code}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Activities Extracted</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {stats?.totalBlocks ?? extractedQueue.length} Blocks
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Across {pageCount} pages ({stats?.skippedNoise ?? 0} noise skipped)
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Page Position Anchors</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {stats?.midCount ?? 0} Mid · {stats?.endCount ?? 0} End
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            + {stats?.fullSheetCount ?? 0} full-page activity sheets
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Tag Memory Matches</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">
            {stats?.memoryMatchedCount ?? 0} Pre-Tagged
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Auto-applied from saved author rules
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500">Ready for AI Tagging</div>
          <div className="text-2xl font-extrabold text-indigo-600 mt-1">
            {pendingAiSelectedCount} Pending
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            New patterns for author review
          </div>
        </div>
      </div>

      {/* LangGraph Agent Decision Trace */}
      <AgentTracePanel trace={agentTrace} />

      {/* 2-Column Workspace: Left Interactive PDF Activity Mapper + Right Queue / Supervised Labels / Tag Memory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pb-2 items-start">
        {/* Left 50%: Interactive PDF Activity Mapper */}
        <section className="lg:col-span-6">
          <Step1PdfActivityMapper
            pdfSource={pdfSource}
            proofreaderBookId={proofreaderBookId}
            structuredMarkdown={structuredMarkdown}
            filename={filename}
            totalPages={pageCount}
            currentPage={safeMapperPage}
            onPageChange={setMapperPage}
            pageBlocks={currentPageBlocks}
            excludedBlockIds={excludedBlockIds}
            selectedBlockId={selectedBlockId}
            onSelectBlock={(block) => setSelectedBlockId(block.id)}
            onSaveSupervisedLabel={onSaveSupervisedLabel}
          />
        </section>

        {/* Right 50%: Tabbed Activity Queue, Supervised Labels & Tag Memory */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
          {/* Tab Header */}
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-2.5">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
              {(
                [
                  { id: "queue", label: `Activity Queue (${extractedQueue.length})` },
                  { id: "labels", label: `Supervised Labels (${activityLabelRules.length})` },
                  { id: "memory", label: `Tag Memory (${memoryRules.length})` },
                ] as Array<{ id: Step1RightTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRightTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    rightTab === tab.id
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {rightTab === "queue" && (
            <>
              <div>
                <p className="text-[11px] text-slate-500">
                  Uncheck any block to exclude it, inspect its PDF page location, or mark boilerplate as noise so future uploads skip it automatically.
                </p>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: "all", label: `All (${extractedQueue.length})` },
                    { id: "middle", label: `Middle Start (${stats?.midCount ?? 0})` },
                    { id: "end", label: `End Start (${stats?.endCount ?? 0})` },
                    ...(stats?.fullSheetCount
                      ? [{ id: "full_sheet", label: `Full Sheet (${stats.fullSheetCount})` }]
                      : []),
                  ] as Array<{ id: AnchorFilter; label: string }>
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setAnchorFilter(pill.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      anchorFilter === pill.id
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {isExtracting ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin text-[#D85B2A]" />
                  <span>Scanning {pageCount} pages with supervised labels &amp; Tag Memory…</span>
                </div>
              ) : filteredQueue.length === 0 ? (
                <div className="py-10 rounded-xl border border-dashed border-slate-200 text-center space-y-2 px-4">
                  <Sparkles className="h-5 w-5 text-brand-600 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">
                    {extractedQueue.length === 0
                      ? "Draw a box on the PDF to map an activity, or run AI Tagging directly."
                      : "No activities match this position filter."}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1 custom-scrollbar">
                  {filteredQueue.map((block) => {
                    const isChecked = !excludedBlockIds.has(block.id);
                    const anchor = anchorLabel(block.positionAnchor);
                    return (
                      <div
                        key={block.id}
                        className={`rounded-2xl border p-3.5 transition-all ${
                          selectedBlockId === block.id
                            ? "border-[#D85B2A] bg-orange-50/30"
                            : isChecked
                              ? "border-slate-200 bg-white hover:border-brand-200"
                              : "border-slate-100 bg-slate-50/70 opacity-60"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <button
                              type="button"
                              onClick={() => onToggleBlock(block.id)}
                              aria-label={isChecked ? "Exclude block" : "Include block"}
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 cursor-pointer transition-colors ${
                                isChecked
                                  ? "bg-[#D85B2A] border-[#D85B2A] text-white"
                                  : "bg-white border-slate-300 text-transparent"
                              }`}
                            >
                              <Check className="h-3 w-3 stroke-[3]" />
                            </button>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${anchor.cls}`}
                            >
                              Pg {block.pageNumber} · {anchor.text}
                            </span>

                            {block.detectionSource === "reviewer_mapped" ||
                            block.detectionSource === "supervised_label" ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {block.matchedByStrategy === "format"
                                  ? "Format Match"
                                  : block.matchedByStrategy === "theme"
                                    ? "Theme Match"
                                    : block.matchedByStrategy === "hybrid"
                                      ? "Format + Theme"
                                      : "Supervised Map"}
                              </span>
                            ) : null}

                            {block.memoryMatch ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Tag Memory Match
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                Needs AI Tag
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {block.labelRuleId && onConfirmActivityLabel && (
                              <button
                                type="button"
                                onClick={() => onConfirmActivityLabel(block.labelRuleId!)}
                                title="Confirm this auto-matched box to boost supervised confidence"
                                className="px-2 py-0.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[10.5px] font-bold text-emerald-700 cursor-pointer"
                              >
                                Confirm
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onTeachNoiseExclusion(block)}
                              title="Train extractor to skip this kind of block in future PDFs"
                              className="px-2 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 text-[10.5px] font-bold text-slate-600 hover:text-amber-800 cursor-pointer flex items-center gap-1"
                            >
                              <Ban className="h-3 w-3" />
                              <span>Noise</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMapperPage(block.pageNumber || 1);
                                setSelectedBlockId(block.id);
                                onInspectBounds(block);
                              }}
                              className="px-2.5 py-0.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[10.5px] font-bold text-slate-700 cursor-pointer"
                            >
                              Locate
                            </button>
                          </div>
                        </div>

                        <div className="pl-6 mt-2 space-y-1">
                          <h3 className="text-xs font-extrabold text-slate-900">
                            {block.title}{" "}
                            <span className="font-semibold text-slate-500">({block.activityFormat})</span>
                          </h3>
                          <p className="text-[11px] text-slate-500 leading-relaxed">
                            Extracted lines {block.lineStart}–{block.lineEnd}: &ldquo;{block.excerpt}&rdquo;
                            {block.memoryMatch && (
                              <>
                                {" "}
                                <span className="font-bold text-slate-800">
                                  Auto-tagged {block.memoryMatch.curricularGoalCode} |{" "}
                                  {block.memoryMatch.competencyCode}.
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {rightTab === "labels" && (
            <div className="space-y-3">
              <p className="text-[11px] text-slate-500">
                Activity patterns &amp; noise exclusions trained by reviewers on PDFs. Applied automatically whenever you upload a new book.
              </p>
              {activityLabelRules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-1.5">
                  <p className="text-xs font-bold text-slate-700">
                    No supervised PDF activity labels saved yet
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Drag a box directly over any activity or boilerplate section on the PDF viewer to teach the extractor.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1 custom-scrollbar">
                  {activityLabelRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-2xl border border-slate-200/90 bg-white p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onToggleActivityLabel(rule.id, !rule.enabled)}
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                              rule.enabled
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                            }`}
                          >
                            {rule.enabled ? "Active" : "Paused"}
                          </button>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              rule.labelKind === "exclude_noise"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-indigo-50 text-indigo-700 border-indigo-200"
                            }`}
                          >
                            {rule.labelKind === "exclude_noise" ? "Skip Noise" : "Include Activity"}
                          </span>
                          {rule.labelKind !== "exclude_noise" && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-slate-50 text-slate-700 border-slate-200">
                              {rule.matchStrategy === "theme"
                                ? "Theme Text"
                                : rule.matchStrategy === "hybrid"
                                  ? "Format + Theme"
                                  : "By Format"}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-semibold text-slate-400">
                            Matched {rule.matchCount}x
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteActivityLabel(rule.id)}
                            aria-label={`Delete label ${rule.title}`}
                            className="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <h3 className="text-xs font-extrabold text-slate-900 truncate">{rule.title}</h3>
                      {rule.sampleExcerpt && (
                        <p className="text-[11px] text-slate-500 line-clamp-2">{rule.sampleExcerpt}</p>
                      )}
                      {rule.triggerKeywords?.length > 0 && (
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          Keywords: {rule.triggerKeywords.join(", ")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {rightTab === "memory" && (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] text-slate-500">
                  Approved tags are saved here and auto-applied when matching activities appear in future books.
                </p>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-bold whitespace-nowrap shrink-0">
                  {memoryRules.length} {memoryRules.length === 1 ? "Rule" : "Rules"}
                </span>
              </div>

              {memoryRules.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-1.5">
                  <p className="text-xs font-bold text-slate-700">
                    No rules saved yet for {stage} · {subject}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Approve or correct any tag in Step 3 Author Review—your decision is automatically saved as a reusable rule here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
                  {memoryRules.slice(0, 8).map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-2xl border border-slate-200/90 bg-white p-3.5 space-y-1.5 hover:border-brand-200 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleRuleAutoApply(rule.id, !rule.autoApply)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                            rule.autoApply
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          {rule.autoApply ? "Auto-Apply ON" : "Auto-Apply OFF"}
                        </button>

                        <span className="text-[10.5px] font-semibold text-slate-400">
                          Matched {rule.matchCount}x
                        </span>
                      </div>

                      <h3 className="text-xs font-extrabold text-slate-900 truncate">{rule.title}</h3>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Applies{" "}
                        <span className="font-mono font-bold text-slate-800">
                          {rule.curricularGoalCode} | {rule.competencyCode}
                          {rule.sdgGoals?.length ? ` + ${rule.sdgGoals.join(", ")}` : ""}
                        </span>{" "}
                        for {rule.activityFormat || "activities"} matching{" "}
                        {(rule.triggerKeywords || []).slice(0, 4).join(", ")}.
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-600">
                  Every tag you approve in Step 3 can be saved here with one click.
                </span>
                <button
                  type="button"
                  onClick={onOpenMemoryManager}
                  className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-800 shrink-0 cursor-pointer"
                >
                  Manage
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
