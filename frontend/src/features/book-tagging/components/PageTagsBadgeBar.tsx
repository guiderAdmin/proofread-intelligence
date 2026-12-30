"use client";

import React, { useState } from "react";
import { BoxSelect, ChevronDown, ChevronUp, ExternalLink, Tag } from "lucide-react";
import type { ActivityAuditItem } from "../types";

interface PageTagsBadgeBarProps {
  pageNumber: number;
  pageTags?: ActivityAuditItem[];
  onOpenStudio?: () => void;
  showTagBoxes?: boolean;
  onToggleTagBoxes?: () => void;
  activeTagId?: string | null;
  onSelectTag?: (tag: ActivityAuditItem) => void;
}

export const PageTagsBadgeBar: React.FC<PageTagsBadgeBarProps> = ({
  pageNumber,
  pageTags = [],
  onOpenStudio,
  showTagBoxes = true,
  onToggleTagBoxes,
  activeTagId = null,
  onSelectTag,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!Array.isArray(pageTags) || pageTags.length === 0) return null;

  return (
    <div className="mx-3 mt-3 rounded-xl border border-brand-200 bg-brand-50/70 overflow-hidden">
      <div className="px-3 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
        >
          <span className="w-5 h-5 rounded-md bg-brand-600 text-white flex items-center justify-center shrink-0">
            <Tag className="h-3 w-3" />
          </span>
          <span className="text-[11px] font-extrabold text-slate-900 truncate">
            Page {pageNumber} NCF Tags ({pageTags.length})
          </span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-brand-600 shrink-0" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-brand-600 shrink-0" />
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleTagBoxes && (
            <button
              type="button"
              onClick={onToggleTagBoxes}
              title="Toggle bounded NCF activity borders on page"
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 cursor-pointer ${
                showTagBoxes
                  ? "bg-brand-600 text-white border-brand-600"
                  : "bg-white text-slate-600 border-slate-200 hover:border-brand-200"
              }`}
            >
              <BoxSelect className="h-2.5 w-2.5" />
              <span>Borders</span>
            </button>
          )}

          {onOpenStudio && (
            <button
              type="button"
              onClick={onOpenStudio}
              className="text-[10px] font-bold text-brand-700 hover:text-brand-800 bg-white border border-brand-200 px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>Open Tagging</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>

      {!expanded && (
        <div className="px-3 pb-2 flex flex-wrap gap-1.5">
          {pageTags.slice(0, 4).map((tag, idx) => {
            const isSel = activeTagId && tag.id === activeTagId;
            return (
              <button
                key={tag.id || idx}
                type="button"
                onClick={() => onSelectTag?.(tag)}
                title={tag.competencyText || tag.activityName}
                className={`text-[10px] font-mono font-bold border px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  isSel
                    ? "bg-brand-600 text-white border-brand-600"
                    : "bg-white text-brand-800 border-brand-200 hover:bg-brand-50"
                }`}
              >
                {tag.curricularGoalCode} | {tag.competencyCode} · {tag.skillName}
              </button>
            );
          })}
        </div>
      )}

      {expanded && (
        <div className="px-3 pb-3 space-y-2 border-t border-brand-100 pt-2 bg-white/90">
          {pageTags.map((tag, idx) => {
            const isSel = activeTagId && tag.id === activeTagId;
            return (
              <div
                key={tag.id || idx}
                onClick={() => onSelectTag?.(tag)}
                className={`rounded-lg border p-2.5 text-[11px] space-y-1 transition-colors cursor-pointer ${
                  isSel
                    ? "border-brand-500 bg-brand-50/40 ring-1 ring-brand-400/40"
                    : "border-slate-200 bg-white hover:border-brand-200"
                }`}
              >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-brand-700">
                  {tag.curricularGoalCode} | {tag.competencyCode} ({tag.skillName})
                </span>
                {typeof tag.confidence === "number" && (
                  <span className="text-[10px] font-bold text-slate-500">
                    {Math.round(tag.confidence * 100)}%
                  </span>
                )}
              </div>
              <p className="font-semibold text-slate-800">{tag.activityName}</p>
              {tag.whyCompetencyFits && <p className="text-slate-600">{tag.whyCompetencyFits}</p>}
              {tag.sdgGoals && tag.sdgGoals.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {tag.sdgGoals.map((sdg) => (
                    <span
                      key={sdg}
                      className="text-[9px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded"
                    >
                      {sdg}
                    </span>
                  ))}
                </div>
              )}
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
