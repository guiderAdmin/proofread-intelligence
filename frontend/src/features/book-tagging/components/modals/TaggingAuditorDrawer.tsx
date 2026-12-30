"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, MessageSquare, Search, X } from "lucide-react";
import { TaggingChatFeed } from "../TaggingChatFeed";
import type {
  EducationalStage,
  KnowledgeCatalogResponse,
  TaggingChatMessage,
} from "../../types";

interface TaggingAuditorDrawerProps {
  open: boolean;
  stage: EducationalStage;
  subject: string;
  catalog: KnowledgeCatalogResponse | null;
  catalogLoading: boolean;
  messages: TaggingChatMessage[];
  isLoading: boolean;
  hasDocument: boolean;
  prefillText?: string;
  onClose: () => void;
  onSend: (message: string, deepThink: boolean) => void;
}

export const TaggingAuditorDrawer: React.FC<TaggingAuditorDrawerProps> = ({
  open,
  stage,
  subject,
  catalog,
  catalogLoading,
  messages,
  isLoading,
  hasDocument,
  prefillText,
  onClose,
  onSend,
}) => {
  const [tab, setTab] = useState<"chat" | "reference">("chat");
  const [refQuery, setRefQuery] = useState("");

  if (!open || typeof document === "undefined") return null;

  const q = refQuery.trim().toLowerCase();
  const filteredGoals = (catalog?.goals || []).filter((g) => {
    if (!q) return true;
    return (
      g.goal_id.toLowerCase().includes(q) ||
      g.goal_name.toLowerCase().includes(q) ||
      g.competencies.some(
        (c) => c.code.toLowerCase().includes(q) || c.text.toLowerCase().includes(q)
      )
    );
  });

  return createPortal(
    <div className="fixed inset-0 z-[140] flex justify-end">
      <div
        className="absolute inset-0 bg-slate-900/35 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Drawer Tabs */}
        <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex bg-slate-200/70 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === "chat" ? "bg-white text-brand-700 shadow-2xs" : "text-slate-600"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>Ask NCF Auditor</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("reference")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                tab === "reference" ? "bg-white text-brand-700 shadow-2xs" : "text-slate-600"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>NCF Reference</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        {tab === "chat" ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <TaggingChatFeed
              messages={messages}
              isLoading={isLoading}
              hasDocument={hasDocument}
              prefillText={prefillText}
              onSend={onSend}
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="p-3.5 border-b border-slate-100 space-y-2 bg-white shrink-0">
              <div className="text-xs font-extrabold text-slate-900">
                {stage} · {subject}
              </div>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={refQuery}
                  onChange={(e) => setRefQuery(e.target.value)}
                  placeholder="Search CG code, competency (e.g. C-1.3), or keyword…"
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:border-brand-400"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 custom-scrollbar bg-[#F8FAFC]">
              {catalogLoading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Loading official NCF 2023 framework…
                </div>
              ) : filteredGoals.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No matching Curricular Goals found.
                </div>
              ) : (
                filteredGoals.map((goal) => (
                  <div
                    key={goal.goal_id}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2"
                  >
                    <div className="text-xs font-extrabold text-brand-700">
                      {goal.goal_id}: {goal.goal_name}
                    </div>
                    <div className="space-y-1.5">
                      {goal.competencies.map((c) => (
                        <div
                          key={c.code}
                          className="text-[11.5px] text-slate-700 bg-slate-50/70 border border-slate-200/70 rounded-xl px-2.5 py-2 leading-relaxed"
                        >
                          <span className="font-mono font-bold text-slate-900 mr-1.5">
                            {c.code}
                          </span>
                          {c.text}
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
