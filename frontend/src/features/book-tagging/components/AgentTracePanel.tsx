"use client";

import React, { useState } from "react";
import { Bot, ChevronDown, ChevronRight, Cpu, ShieldCheck, Sparkles } from "lucide-react";
import type { AgentDecisionStep } from "../types";

interface AgentTracePanelProps {
  trace: AgentDecisionStep[];
  title?: string;
  compact?: boolean;
}

const DEFAULT_PIPELINE = [
  { agent: "Supervisor" },
  { agent: "Detector" },
  { agent: "Tag Memory" },
  { agent: "AI Tagger" },
  { agent: "Critic" },
];

function badgeStyle(decision: string): string {
  const lower = String(decision || "").toLowerCase();
  if (lower.includes("retry") || lower.includes("reject") || lower.includes("fail")) {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (
    lower.includes("skip") ||
    lower.includes("memory") ||
    lower.includes("pass") ||
    lower.includes("accept") ||
    lower.includes("complete")
  ) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  return "bg-indigo-50 text-indigo-700 border-indigo-200";
}

export const AgentTracePanel: React.FC<AgentTracePanelProps> = ({
  trace,
  title = "LangGraph Multi-Agent Decision Trace",
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const hasTrace = Array.isArray(trace) && trace.length > 0;
  const totalLatencyMs = hasTrace
    ? trace.reduce((sum, s) => sum + (Number(s.latencyMs) || 0), 0)
    : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-50/70 transition-colors ${
          compact ? "px-3.5 py-2" : "px-4 py-2.5"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="w-6 h-6 rounded-lg bg-[#D85B2A]/10 text-[#D85B2A] flex items-center justify-center shrink-0">
            <Cpu className="h-3.5 w-3.5" />
          </span>
          <span className="text-xs font-extrabold text-slate-900 truncate">{title}</span>
          {hasTrace ? (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold whitespace-nowrap">
              {trace.length} agent steps · {totalLatencyMs} ms
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold whitespace-nowrap">
              LangGraph Ready
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!expanded && (
            <div className="hidden md:flex items-center gap-1">
              {(hasTrace ? trace.slice(0, 5) : DEFAULT_PIPELINE).map((step, i) => (
                <span
                  key={`${step.agent}-${i}`}
                  className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[10px] font-semibold text-slate-600"
                >
                  {step.agent}
                </span>
              ))}
            </div>
          )}
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-3 pt-1 border-t border-slate-100 space-y-2">
          {hasTrace ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
              {trace.map((step, idx) => (
                <div
                  key={`${step.step}-${step.agent}-${idx}`}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Bot className="h-3.5 w-3.5 text-[#D85B2A] shrink-0" />
                      <span className="text-[11px] font-extrabold text-slate-900 truncate">
                        {step.agent}
                      </span>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold shrink-0 ${badgeStyle(
                        step.decision
                      )}`}
                    >
                      {step.decision}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">{step.reasoning}</p>
                  {typeof step.latencyMs === "number" && (
                    <div className="text-[10px] font-mono text-slate-400">
                      Step {step.step} · {step.latencyMs}ms
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>
                Run extraction or AI tagging to inspect conditional routing, supervised label matches, and Critic verification decisions.
              </span>
              <Sparkles className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
