"use client";

import React, { useState } from "react";
import {
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  MessageSquare,
  Pencil,
  X,
} from "lucide-react";
import type {
  ActivityAuditItem,
  KnowledgeCatalogResponse,
  ReviewDecision,
} from "../types";

interface ActivityAuditCardProps {
  activity: ActivityAuditItem;
  indexNumber?: number;
  isSelected?: boolean;
  catalog?: KnowledgeCatalogResponse | null;
  onSelect?: () => void;
  onDecision?: (activityId: string, decision: ReviewDecision, saveToMemory?: boolean) => void;
  onEditSave?: (
    activityId: string,
    updates: {
      competencyCode: string;
      skillName: string;
      sdgGoals: string[];
      whyCompetencyFits?: string;
      saveToMemory?: boolean;
    }
  ) => Promise<boolean>;
  onDiscuss?: (activity: ActivityAuditItem) => void;
}

const STATUS_STYLE: Record<string, { label: string; indexCls: string; pillCls: string; ctaLabel: string }> = {
  Incorrect: {
    label: "Fix Tag",
    indexCls: "bg-orange-50 text-[#D85B2A] border-orange-200/80",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
    ctaLabel: "Approve Fix",
  },
  Missing: {
    label: "Add Tag",
    indexCls: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    pillCls: "bg-indigo-50 text-indigo-700 border-indigo-200/80",
    ctaLabel: "Approve Tag",
  },
  "Needs Review": {
    label: "Low Evidence",
    indexCls: "bg-amber-50 text-amber-800 border-amber-200",
    pillCls: "bg-amber-50 text-amber-800 border-amber-200",
    ctaLabel: "Approve Tag",
  },
  Correct: {
    label: "Verified",
    indexCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pillCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    ctaLabel: "Approve Tag",
  },
};

export const ActivityAuditCard: React.FC<ActivityAuditCardProps> = ({
  activity,
  indexNumber,
  isSelected = false,
  catalog = null,
  onSelect,
  onDecision,
  onEditSave,
  onDiscuss,
}) => {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [editCompCode, setEditCompCode] = useState(activity.competencyCode);
  const [editSkillName, setEditSkillName] = useState(activity.skillName);
  const [editSdgs, setEditSdgs] = useState<string[]>(activity.sdgGoals || []);
  const [editReason, setEditReason] = useState(activity.whyCompetencyFits || "");
  const [saveToMemory, setSaveToMemory] = useState(true);

  const cgCode = activity.curricularGoalCode || "NA";
  const compCode = activity.competencyCode || "NA";
  const skill = activity.skillName || "NA";
  const copyText = `${cgCode} | ${compCode} (${skill})`;
  const printed = [activity.printedCurricularGoal, activity.printedCompetency]
    .filter(Boolean)
    .join(" · ");

  const st = STATUS_STYLE[activity.auditStatus] || STATUS_STYLE.Missing;
  const decision = activity.reviewDecision || "pending";
  const summary =
    activity.whyCompetencyFits ||
    activity.whyNcfGuidelineFits ||
    activity.competencyText ||
    "";

  const pageLabel = String(activity.pageNumber || `Page ${activity.pageNum || 1}`).toUpperCase();
  const displayIndex = indexNumber ? `#${indexNumber} · ${pageLabel}` : pageLabel;

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(copyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const allCompetencies = (catalog?.goals || []).flatMap((g) =>
    (g.competencies || []).map((c) => ({
      goalId: g.goal_id,
      code: c.code,
      text: c.text,
    }))
  );
  const allSkills = (catalog?.skills || []).flatMap((cat) => cat.items || []);

  const handleOpenEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditCompCode(activity.competencyCode);
    setEditSkillName(activity.skillName);
    setEditSdgs(activity.sdgGoals || []);
    setEditReason(activity.whyCompetencyFits || "");
    setSaveToMemory(true);
    setEditing((v) => !v);
  };

  const handleSubmitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onEditSave) return;
    setSavingEdit(true);
    try {
      const ok = await onEditSave(activity.id, {
        competencyCode: editCompCode,
        skillName: editSkillName,
        sdgGoals: editSdgs,
        whyCompetencyFits: editReason.trim() || undefined,
        saveToMemory,
      });
      if (ok) setEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <article
      onClick={onSelect}
      className={`bg-white rounded-2xl border transition-all duration-150 overflow-hidden ${
        onSelect ? "cursor-pointer" : ""
      } ${
        decision === "dismissed"
          ? "opacity-50 border-slate-200"
          : isSelected
          ? "border-[#D85B2A]/60 ring-2 ring-[#D85B2A]/15 shadow-sm"
          : decision === "approved"
          ? "border-emerald-300"
          : "border-slate-200/90 hover:border-slate-300 shadow-2xs"
      }`}
    >
      <div className="p-4 space-y-2.5">
        {/* 1. Meta Row matching mockup (#1 · PAGE 3 | Fix Tag | Format ... 95%) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span
              className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border shrink-0 ${st.indexCls}`}
            >
              {displayIndex}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${st.pillCls}`}
            >
              {st.label}
            </span>
            {activity.activityFormat && (
              <span className="text-[11px] font-medium text-slate-500 truncate">
                {activity.activityFormat}
              </span>
            )}
            {activity.tagSource === "memory" && (
              <span
                title="Auto-applied from saved Tag Memory rule"
                className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-1.5 py-0.5 rounded-full"
              >
                <Brain className="h-2.5 w-2.5" />
                Memory
              </span>
            )}
            {activity.tagSource === "author" && (
              <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded-full">
                Edited
              </span>
            )}
          </div>

          {typeof activity.confidence === "number" && (
            <span className="text-[11px] font-mono font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full shrink-0">
              {Math.round(activity.confidence * 100)}%
            </span>
          )}
        </div>

        {/* 2. Activity Heading */}
        <h4 className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-2">
          {activity.activityName}
        </h4>

        {/* 3. Unified Code Strip with "Replaces legacy syntax" subline & Copy button */}
        <div className="flex items-center justify-between gap-2 bg-slate-50/90 border border-slate-200/80 rounded-xl px-3 py-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap text-xs">
              <span className="font-mono font-extrabold text-slate-900">
                {cgCode} | {compCode}
              </span>
              <span className="text-slate-700 font-semibold">· {skill}</span>
              {activity.sdgGoals &&
                activity.sdgGoals.map((sdg) => (
                  <span
                    key={sdg}
                    className="text-[10px] font-bold bg-white border border-slate-200 text-slate-700 px-1.5 py-0.2 rounded-full whitespace-nowrap"
                  >
                    {sdg}
                  </span>
                ))}
            </div>
            {activity.auditStatus === "Incorrect" && printed && (
              <div className="text-[11px] text-slate-400">
                Replaces legacy syntax:{" "}
                <span className="font-mono text-slate-500">{printed}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            title={`Copy "${copyText}"`}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        {/* 4. Concise Justification Line */}
        {summary && <p className="text-xs text-slate-600 leading-relaxed">{summary}</p>}

        {/* 5. Inline Supervised Edit & Teach Tag Memory Panel */}
        {editing && onEditSave && (
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitEdit}
            className="rounded-xl border border-brand-200 bg-brand-50/40 p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-900 flex items-center gap-1">
                <Brain className="h-3.5 w-3.5 text-[#D85B2A]" />
                Correct Tag &amp; Teach Supervised Memory
              </span>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              {allCompetencies.length > 0 && (
                <select
                  aria-label="Official Competency"
                  value={editCompCode}
                  onChange={(e) => setEditCompCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                >
                  {allCompetencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.goalId} | {c.code} — {c.text.slice(0, 72)}
                    </option>
                  ))}
                </select>
              )}

              {allSkills.length > 0 && (
                <select
                  aria-label="21st Century Skill"
                  value={editSkillName}
                  onChange={(e) => setEditSkillName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800"
                >
                  {allSkills.map((s) => (
                    <option key={s.code} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}

              {catalog?.sdgs && catalog.sdgs.length > 0 && (
                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                  {catalog.sdgs.map((sdg) => {
                    const active = editSdgs.includes(sdg.code);
                    return (
                      <button
                        key={sdg.code}
                        type="button"
                        onClick={() =>
                          setEditSdgs((prev) =>
                            prev.includes(sdg.code)
                              ? prev.filter((c) => c !== sdg.code)
                              : [...prev, sdg.code].slice(0, 2)
                          )
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                          active
                            ? "bg-[#D85B2A] text-white border-[#D85B2A]"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {sdg.code}
                      </button>
                    );
                  })}
                </div>
              )}

              <input
                type="text"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Reason for this correction (helps AI learn your preference)…"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={saveToMemory}
                onChange={(e) => setSaveToMemory(e.target.checked)}
                className="accent-[#D85B2A]"
              />
              <span>Save pattern to Tag Memory for future books</span>
            </label>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-3 py-1 rounded-lg bg-[#D85B2A] hover:bg-[#c04c1f] text-white text-[11px] font-bold cursor-pointer"
              >
                {savingEdit ? "Saving…" : "Save & Teach Memory"}
              </button>
            </div>
          </form>
        )}

        {/* 6. Collapsible Technical Details Disclosure */}
        {expanded && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-2 text-[11.5px] text-slate-700 leading-relaxed cursor-default"
          >
            {activity.competencyText && (
              <div>
                <span className="font-bold text-slate-900">{compCode}: </span>
                <span>{activity.competencyText}</span>
              </div>
            )}
            {activity.whyCurricularGoalFits && (
              <div>
                <span className="font-bold text-slate-900">{cgCode}: </span>
                <span>{activity.whyCurricularGoalFits}</span>
              </div>
            )}
            {activity.whySkillFits && (
              <div>
                <span className="font-bold text-slate-900">{skill}: </span>
                <span>{activity.whySkillFits}</span>
              </div>
            )}
            {activity.sourceExcerpt && (
              <div className="text-slate-600 border-t border-slate-200/80 pt-1.5">
                <span className="font-bold text-slate-500 uppercase text-[10px] mr-1">Source:</span>
                “{activity.sourceExcerpt}”
              </div>
            )}
            {activity.validationWarnings?.map((w) => (
              <div key={w} className="text-amber-800 font-semibold">
                {w}
              </div>
            ))}
          </div>
        )}

        {/* 7. Bottom Row Matching Mockup: Approve Fix/Tag + Edit + subtle Details/Ask AI + right × dismiss */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pt-1 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 flex-wrap">
            {onDecision && (
              <button
                type="button"
                onClick={() =>
                  onDecision(activity.id, decision === "approved" ? "pending" : "approved", true)
                }
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  decision === "approved"
                    ? "bg-emerald-600 text-white"
                    : "bg-[#D85B2A] hover:bg-[#c04c1f] text-white shadow-2xs"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{decision === "approved" ? "Approved · Learned" : st.ctaLabel}</span>
              </button>
            )}

            {onEditSave && (
              <button
                type="button"
                onClick={handleOpenEdit}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
                  editing
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                <Pencil className="h-3 w-3" />
                <span>Edit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="text-[11px] font-bold text-slate-400 hover:text-slate-700 flex items-center gap-0.5 px-1.5 py-1 cursor-pointer"
            >
              <span>Details</span>
              {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>

            {onDiscuss && (
              <button
                type="button"
                onClick={() => onDiscuss(activity)}
                title="Ask NCF AI"
                className="text-[11px] font-bold text-slate-400 hover:text-[#D85B2A] flex items-center gap-1 px-1.5 py-1 cursor-pointer"
              >
                <MessageSquare className="h-3 w-3" />
              </button>
            )}
          </div>

          {onDecision && (
            <button
              type="button"
              onClick={() =>
                onDecision(activity.id, decision === "dismissed" ? "pending" : "dismissed", true)
              }
              title={decision === "dismissed" ? "Restore tag" : "Dismiss tag"}
              aria-label="Dismiss tag"
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                decision === "dismissed"
                  ? "bg-slate-700 text-white"
                  : "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              }`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
