"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Brain, Plus, Sparkles, Trash2, X } from "lucide-react";
import type {
  EducationalStage,
  KnowledgeCatalogResponse,
  TagMemoryRuleRecord,
} from "../../types";

interface TagMemoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  stage: EducationalStage;
  subject: string;
  rules: TagMemoryRuleRecord[];
  catalog: KnowledgeCatalogResponse | null;
  onToggleAutoApply: (ruleId: string, autoApply: boolean) => void;
  onDeleteRule: (ruleId: string) => void;
  onCreateRule: (payload: {
    title: string;
    competencyCode: string;
    skillName: string;
    sdgGoals: string[];
    triggerKeywords: string[];
    rationale?: string;
  }) => Promise<unknown>;
}

export const TagMemoryManagerModal: React.FC<TagMemoryManagerModalProps> = ({
  open,
  onClose,
  stage,
  subject,
  rules,
  catalog,
  onToggleAutoApply,
  onDeleteRule,
  onCreateRule,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [competencyCode, setCompetencyCode] = useState(
    catalog?.goals?.[0]?.competencies?.[0]?.code || ""
  );
  const [skillName, setSkillName] = useState(
    catalog?.skills?.[0]?.items?.[0]?.name || "Critical Thinking and Problem Solving"
  );
  const [rationale, setRationale] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!open || typeof document === "undefined") return null;

  const allCompetencies = (catalog?.goals || []).flatMap((g) =>
    (g.competencies || []).map((c) => ({
      goalId: g.goal_id,
      code: c.code,
      text: c.text,
    }))
  );
  const allSkills = (catalog?.skills || []).flatMap((cat) => cat.items || []);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !keywordsText.trim() || !competencyCode || !skillName) {
      setErr("Fill title, trigger keywords, competency, and 21st Century Skill.");
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await onCreateRule({
        title: title.trim(),
        competencyCode,
        skillName,
        sdgGoals: [],
        triggerKeywords: keywordsText
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        rationale: rationale.trim() || undefined,
      });
      setTitle("");
      setKeywordsText("");
      setRationale("");
      setShowAdd(false);
    } catch (error: any) {
      setErr(error?.message || "Could not create Tag Memory rule.");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-brand-50 border border-brand-200 text-brand-600 flex items-center justify-center">
              <Brain className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Saved Tag Memory · {stage} ({subject})
              </h3>
              <p className="text-[11px] text-slate-500">
                Author-approved and corrected rules automatically guide future AI tagging &amp; Proofreading.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showAdd ? "Close Form" : "Teach New Rule"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar bg-slate-50/50">
          {showAdd && (
            <form
              onSubmit={handleAddSubmit}
              className="bg-white rounded-2xl border border-brand-200 p-4 space-y-3 shadow-2xs"
            >
              <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                <span>Add Supervised Tagging Rule</span>
              </div>

              {err && (
                <p className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5">
                  {err}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 uppercase mb-1">
                    Rule Name
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Self-Introduction Prompts"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-brand-400"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 uppercase mb-1">
                    Trigger Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    placeholder="e.g. introduce, family, favourite, name"
                    className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-brand-400"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 uppercase mb-1">
                    Official NCF Competency
                  </label>
                  <select
                    value={competencyCode}
                    onChange={(e) => setCompetencyCode(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:outline-none focus:border-brand-400"
                  >
                    {allCompetencies.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.goalId} | {c.code} — {c.text.slice(0, 75)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 uppercase mb-1">
                    21st Century Skill
                  </label>
                  <select
                    value={skillName}
                    onChange={(e) => setSkillName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold focus:outline-none focus:border-brand-400"
                  >
                    {allSkills.map((s) => (
                      <option key={s.code} value={s.name}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <input
                type="text"
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Optional editorial explanation (shown in Step 3 Review cards)"
                className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-brand-400"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer"
                >
                  {saving ? "Saving…" : "Save Rule"}
                </button>
              </div>
            </form>
          )}

          {rules.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-8 text-center space-y-2">
              <p className="text-xs font-bold text-slate-700">
                No Tag Memory rules learned yet for {stage} · {subject}
              </p>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                Click &ldquo;Approve Fix&rdquo; / &ldquo;Approve Tag&rdquo; or use &ldquo;Edit&rdquo; on any card in Step 3 Author Review to automatically teach Tag Memory.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onToggleAutoApply(rule.id, !rule.autoApply)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                          rule.autoApply
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-500 border-slate-200"
                        }`}
                      >
                        {rule.autoApply ? "Auto-Apply ON" : "Auto-Apply OFF"}
                      </button>
                      <span className="text-[10.5px] font-mono font-extrabold text-brand-800 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-md">
                        {rule.curricularGoalCode} | {rule.competencyCode} · {rule.skillName}
                      </span>
                      {rule.source === "corrected" && (
                        <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                          Author Corrected{rule.correctedFromCode ? ` (over ${rule.correctedFromCode})` : ""}
                        </span>
                      )}
                    </div>
                    <h4 className="text-xs font-extrabold text-slate-900">{rule.title}</h4>
                    <div className="text-[11px] text-slate-500">
                      Cues: {(rule.triggerKeywords || []).slice(0, 7).join(", ")} · Matched{" "}
                      <span className="font-bold text-slate-700">{rule.matchCount}x</span> · Approved{" "}
                      <span className="font-bold text-emerald-700">{rule.approvalCount}x</span>
                      {rule.dismissCount > 0 ? ` · Dismissed ${rule.dismissCount}x` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteRule(rule.id)}
                    title="Delete rule"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
