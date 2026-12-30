"use client";

import React, { useMemo, useState } from "react";
import {
  Brain,
  CheckCircle2,
  ClipboardCopy,
  FileJson,
  FileSpreadsheet,
} from "lucide-react";
import type { ActivityAuditItem, TagMemoryRuleRecord } from "../types";

interface ExportStageProps {
  title: string;
  stage: string;
  subject: string;
  activities: ActivityAuditItem[];
  memoryRules: TagMemoryRuleRecord[];
  onCopyFixSheet: (subset: ActivityAuditItem[]) => void;
  onDownloadCsv: (subset: ActivityAuditItem[]) => void;
  onDownloadJson: (subset: ActivityAuditItem[]) => void;
}

export const ExportStage: React.FC<ExportStageProps> = ({
  title,
  stage,
  subject,
  activities,
  memoryRules,
  onCopyFixSheet,
  onDownloadCsv,
  onDownloadJson,
}) => {
  const [approvedOnly, setApprovedOnly] = useState(false);

  const approvedList = useMemo(
    () => activities.filter((a) => a.reviewDecision === "approved"),
    [activities]
  );
  const activeList = useMemo(
    () => activities.filter((a) => a.reviewDecision !== "dismissed"),
    [activities]
  );

  const exportList = approvedOnly ? approvedList : activeList;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-[#F8FAFC] px-6 py-5">
      <div className="max-w-4xl mx-auto space-y-5">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D85B2A]">
            STEP 5 · EDITORIAL EXPORT
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Export Verified NCF Tags &amp; Learned Rules
          </h1>
          <p className="text-xs text-slate-500">
            {title} · {stage} ({subject})
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-[11px] text-slate-500 font-semibold">Approved Tags</div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">{approvedList.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-[11px] text-slate-500 font-semibold">Total Active Tags</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{activeList.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-[11px] text-slate-500 font-semibold">Tag Memory Rules</div>
            <div className="text-2xl font-extrabold text-brand-700 mt-1 flex items-center gap-1.5">
              <Brain className="h-5 w-5" />
              <span>{memoryRules.length}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <span className="text-xs font-extrabold text-slate-900">
              Export Scope ({exportList.length} tags)
            </span>
            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl">
              <button
                type="button"
                onClick={() => setApprovedOnly(false)}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  !approvedOnly ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                }`}
              >
                All Active ({activeList.length})
              </button>
              <button
                type="button"
                onClick={() => setApprovedOnly(true)}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  approvedOnly ? "bg-white text-emerald-700 shadow-2xs" : "text-slate-600"
                }`}
              >
                Approved Only ({approvedList.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={exportList.length === 0}
              onClick={() => onCopyFixSheet(exportList)}
              className="p-4 rounded-2xl border border-slate-200 hover:border-brand-300 hover:bg-brand-50/40 disabled:opacity-45 text-left space-y-1.5 transition-colors cursor-pointer"
            >
              <ClipboardCopy className="h-5 w-5 text-[#D85B2A]" />
              <div className="text-xs font-extrabold text-slate-900">Copy Fix Sheet</div>
              <div className="text-[11px] text-slate-500">
                Page-by-page checklist for designers &amp; editors
              </div>
            </button>

            <button
              type="button"
              disabled={exportList.length === 0}
              onClick={() => onDownloadCsv(exportList)}
              className="p-4 rounded-2xl border border-slate-200 hover:border-brand-300 hover:bg-brand-50/40 disabled:opacity-45 text-left space-y-1.5 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
              <div className="text-xs font-extrabold text-slate-900">Download CSV</div>
              <div className="text-[11px] text-slate-500">
                Spreadsheet with CG, Competency, Skill, SDGs &amp; Quotes
              </div>
            </button>

            <button
              type="button"
              disabled={exportList.length === 0}
              onClick={() => onDownloadJson(exportList)}
              className="p-4 rounded-2xl border border-slate-200 hover:border-brand-300 hover:bg-brand-50/40 disabled:opacity-45 text-left space-y-1.5 transition-colors cursor-pointer"
            >
              <FileJson className="h-5 w-5 text-indigo-600" />
              <div className="text-xs font-extrabold text-slate-900">Download JSON</div>
              <div className="text-[11px] text-slate-500">
                Full structured payload including box_2d coordinates
              </div>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            <strong>{memoryRules.filter((r) => r.autoApply).length} active Tag Memory rules</strong> for {stage} · {subject} are synced automatically across future books and Proofreading runs.
          </span>
        </div>
      </div>
    </div>
  );
};
