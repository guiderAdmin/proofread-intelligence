"use client";

import React, { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Sparkles, Tag } from "lucide-react";
import type { ActivityAuditItem, KnowledgeCatalogResponse } from "../types";

interface CoverageGapsStageProps {
  stage: string;
  subject: string;
  activities: ActivityAuditItem[];
  catalog: KnowledgeCatalogResponse | null;
  onJumpToActivity: (act: ActivityAuditItem) => void;
  onGoToExport: () => void;
}

export const CoverageGapsStage: React.FC<CoverageGapsStageProps> = ({
  stage,
  subject,
  activities,
  catalog,
  onJumpToActivity,
  onGoToExport,
}) => {
  const activeActivities = useMemo(
    () => activities.filter((a) => a.reviewDecision !== "dismissed"),
    [activities]
  );

  const coverageByGoal = useMemo(() => {
    const goals = catalog?.goals || [];
    const byComp = new Map<string, ActivityAuditItem[]>();
    for (const a of activeActivities) {
      const code = a.competencyCode;
      if (!byComp.has(code)) byComp.set(code, []);
      byComp.get(code)!.push(a);
    }

    return goals.map((goal) => {
      const comps = (goal.competencies || []).map((c) => ({
        ...c,
        hits: byComp.get(c.code) || [],
      }));
      const coveredCount = comps.filter((c) => c.hits.length > 0).length;
      const pct = comps.length > 0 ? Math.round((coveredCount / comps.length) * 100) : 0;
      return { goal, comps, coveredCount, pct };
    });
  }, [catalog, activeActivities]);

  const totalCompetencies = coverageByGoal.reduce((sum, g) => sum + g.comps.length, 0);
  const coveredCompetencies = coverageByGoal.reduce((sum, g) => sum + g.coveredCount, 0);
  const overallPct =
    totalCompetencies > 0 ? Math.round((coveredCompetencies / totalCompetencies) * 100) : 0;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-[#F8FAFC] px-6 py-5 space-y-5">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D85B2A]">
              STEP 4 · CURRICULUM COVERAGE AUDIT
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">
              NCF 2023 Coverage &amp; Uncovered Competency Gaps
            </h1>
            <p className="text-xs text-slate-500">
              {stage} · {subject} — {coveredCompetencies} of {totalCompetencies} official competencies covered ({overallPct}%).
            </p>
          </div>

          <button
            type="button"
            onClick={onGoToExport}
            className="px-4 py-2 rounded-xl bg-[#D85B2A] hover:bg-[#c04c1f] text-white text-xs font-extrabold cursor-pointer"
          >
            Continue to Export →
          </button>
        </div>

        <div className="space-y-3">
          {coverageByGoal.map(({ goal, comps, coveredCount, pct }) => (
            <div
              key={goal.goal_id}
              className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-mono font-extrabold text-[#D85B2A] mr-2">
                    {goal.goal_id}
                  </span>
                  <span className="text-sm font-extrabold text-slate-900">{goal.goal_name}</span>
                </div>
                <span className="text-xs font-bold text-slate-600">
                  {coveredCount} / {comps.length} competencies ({pct}%)
                </span>
              </div>

              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#D85B2A] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                {comps.map((c) => {
                  const hasHits = c.hits.length > 0;
                  return (
                    <div
                      key={c.code}
                      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                        hasHits
                          ? "bg-emerald-50/40 border-emerald-200/80"
                          : "bg-slate-50/70 border-slate-200/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-extrabold text-slate-900">{c.code}</span>
                        {hasHits ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="h-3 w-3" />
                            {c.hits.length} activity
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            <AlertTriangle className="h-3 w-3" />
                            Gap
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{c.text}</p>
                      {hasHits && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {c.hits.slice(0, 5).map((hit) => (
                            <button
                              key={hit.id}
                              type="button"
                              onClick={() => onJumpToActivity(hit)}
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[10px] font-bold text-slate-700 cursor-pointer flex items-center gap-1"
                            >
                              <Tag className="h-2.5 w-2.5 text-brand-600" />
                              <span>{hit.pageNumber}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {coverageByGoal.length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              <Sparkles className="h-5 w-5 text-brand-600 mx-auto mb-2" />
              Loading NCF Curricular Goals for coverage mapping…
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
