"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Cpu,
  FileCheck2,
  KeyRound,
  Layers,
  Settings,
  Sparkles,
  Tag,
} from "lucide-react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface RecentBook {
  id: string;
  title?: string;
  originalName?: string;
  pageCount?: number;
  status?: string;
}

interface RecentTagSession {
  id: string;
  title?: string;
  filename?: string;
  stage?: string;
  subject?: string;
  activityCount?: number;
  pageCount?: number;
}

const DESKTOP_APPS = [
  {
    id: "proofreader",
    title: "Proofreading Studio",
    subtitle: "Multilingual PDF QC & SAGE",
    description:
      "Deterministic + multimodal AI proofreading for English, Hindi & Sanskrit textbooks with bounding-box overlays and annotated PDF export.",
    href: "/proofreader",
    icon: FileCheck2,
    accent: "from-[#D85B2A] to-orange-600",
    pillBg: "bg-orange-50 text-[#D85B2A] border-orange-200",
    badge: "5-Stage Studio",
  },
  {
    id: "tagging",
    title: "Book Tagging Studio",
    subtitle: "NCF 2023 · CG · Competency · SDG",
    description:
      "Map activity formats & themes directly on PDFs, train supervised boundary labels, and run LangGraph multi-agent NCF verification.",
    href: "/tagging",
    icon: Tag,
    accent: "from-indigo-600 to-violet-600",
    pillBg: "bg-indigo-50 text-indigo-700 border-indigo-200",
    badge: "LangGraph + Supervised",
  },
  {
    id: "answer-key",
    title: "Answer Key Studio",
    subtitle: "Automated Exercise Solver",
    description:
      "Extract student questions, generate verified teacher solution manuals, and align answer keys across textbook chapters.",
    href: "/answer-key",
    icon: KeyRound,
    accent: "from-amber-500 to-orange-500",
    pillBg: "bg-amber-50 text-amber-700 border-amber-200",
    badge: "Solution Engine",
  },
  {
    id: "settings",
    title: "Settings & AI Engine",
    subtitle: "Models, OCR & System Health",
    description:
      "Configure Gemini API keys, model tiers, Devanagari OCR language packs, concurrency limits, and editorial rules.",
    href: "/settings",
    icon: Settings,
    accent: "from-slate-700 to-slate-900",
    pillBg: "bg-slate-100 text-slate-700 border-slate-200",
    badge: "System Config",
  },
];

export function DesktopHub() {
  const [recentBooks, setRecentBooks] = useState<RecentBook[]>([]);
  const [recentTagSessions, setRecentTagSessions] = useState<RecentTagSession[]>([]);
  const [labelCount, setLabelCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    async function loadSummary() {
      try {
        const [booksRes, sessionsRes, labelsRes] = await Promise.all([
          fetch(`${BASE}/api/books`, { cache: "no-store" }),
          fetch(`${BASE}/api/tagging/sessions`, { cache: "no-store" }),
          fetch(`${BASE}/api/tagging/activity-labels`, { cache: "no-store" }),
        ]);
        if (!active) return;
        if (booksRes.ok) {
          const data = await booksRes.json();
          if (Array.isArray(data)) setRecentBooks(data.slice(0, 5));
        }
        if (sessionsRes.ok) {
          const data = await sessionsRes.json();
          if (Array.isArray(data?.sessions)) setRecentTagSessions(data.sessions.slice(0, 5));
        }
        if (labelsRes.ok) {
          const data = await labelsRes.json();
          if (Array.isArray(data?.rules)) setLabelCount(data.rules.length);
        }
      } catch {
        // non-blocking dashboard summary
      }
    }
    void loadSummary();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Desktop Header */}
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200 shadow-2xs text-[11px] font-extrabold uppercase tracking-wider text-[#D85B2A]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Editorial AI Studio Desktop</span>
            </div>
            <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Centralized Workspace
            </h1>
            <p className="text-sm text-slate-500 max-w-2xl">
              Launch Proofreading, Book Tagging, Answer Keys, or System Settings — each studio runs its own independent session and workflow.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#D85B2A]" />
              <div>
                <div className="text-xs font-extrabold text-slate-900">{recentBooks.length}</div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase">Proofreads</div>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600" />
              <div>
                <div className="text-xs font-extrabold text-slate-900">{recentTagSessions.length}</div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase">Tag Sessions</div>
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs flex items-center gap-2">
              <Cpu className="h-4 w-4 text-emerald-600" />
              <div>
                <div className="text-xs font-extrabold text-slate-900">{labelCount}</div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase">Trained Labels</div>
              </div>
            </div>
          </div>
        </header>

        {/* 4 Studio App Launcher Tiles */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DESKTOP_APPS.map((app) => {
            const Icon = app.icon;
            return (
              <Link
                key={app.id}
                href={app.href}
                className="group bg-white rounded-2xl border border-slate-200/90 hover:border-[#D85B2A]/60 p-5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${app.accent} text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold ${app.pillBg}`}
                    >
                      {app.badge}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 group-hover:text-[#D85B2A] transition-colors">
                      {app.title}
                    </h2>
                    <div className="text-[11px] font-bold text-slate-400 mt-0.5">{app.subtitle}</div>
                    <p className="text-xs text-slate-600 leading-relaxed mt-2">
                      {app.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-extrabold text-slate-800 group-hover:text-[#D85B2A]">
                  <span>Open {app.title}</span>
                  <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            );
          })}
        </section>

        {/* Independent Recent Sessions Overview */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Recent Proofreader Books
              </h3>
              <Link
                href="/proofreader"
                className="text-[11px] font-bold text-[#D85B2A] hover:underline"
              >
                Open Studio →
              </Link>
            </div>
            {recentBooks.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No proofread books yet. Launch Proofreading Studio to upload a PDF.
              </p>
            ) : (
              <div className="space-y-2">
                {recentBooks.map((b) => (
                  <Link
                    key={b.id}
                    href="/proofreader"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50 transition-colors"
                  >
                    <span className="text-xs font-bold text-slate-800 truncate">
                      {b.title || b.originalName || "Untitled Book"}
                    </span>
                    <span className="text-[10.5px] font-semibold text-slate-400 shrink-0">
                      {b.pageCount || 0}p · {b.status || "ready"}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Recent Book Tagging Sessions
              </h3>
              <Link
                href="/tagging"
                className="text-[11px] font-bold text-indigo-600 hover:underline"
              >
                Open Studio →
              </Link>
            </div>
            {recentTagSessions.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No tagging sessions yet. Launch Book Tagging Studio to map &amp; tag a book.
              </p>
            ) : (
              <div className="space-y-2">
                {recentTagSessions.map((s) => (
                  <Link
                    key={s.id}
                    href="/tagging"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50 transition-colors"
                  >
                    <span className="text-xs font-bold text-slate-800 truncate">
                      {s.title || s.filename || "Untitled Session"}
                    </span>
                    <span className="text-[10.5px] font-semibold text-slate-400 shrink-0">
                      {s.stage} · {s.activityCount || 0} tags
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
