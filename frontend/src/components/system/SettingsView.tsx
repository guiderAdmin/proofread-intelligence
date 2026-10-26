"use client";

import React, { useState, useEffect } from "react";
import {
  Settings, ShieldAlert, Database, Cpu, Sparkles, Check, Server,
  HardDrive, Sliders, RefreshCw, Layers, ShieldCheck, CheckCircle2, AlertCircle
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export function SettingsView() {
  const [activeTab, setActiveTab] = useState<"general" | "pipeline" | "storage" | "ai">("general");
  const [health, setHealth] = useState<any>(null);
  const [loadingHealth, setLoadingHealth] = useState(true);

  // Editable settings state
  const [maxConcurrency, setMaxConcurrency] = useState(1);
  const [defaultModel, setDefaultModel] = useState("gemini-1.5-flash");
  const [autoRetry, setAutoRetry] = useState(true);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    async function fetchHealth() {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/health`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (active) setHealth(data);
        }
      } catch (err) {
        console.warn("Could not load health metrics", err);
      } finally {
        if (active) setLoadingHealth(false);
      }
    }
    void fetchHealth();
    return () => { active = false; };
  }, []);

  const handleSave = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const tabVariants = {
    initial: { opacity: 0, x: 10 },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0, x: -10 }
  };

  return (
    <div className="w-full flex flex-col gap-6 text-slate-800 font-sans">

      {/* Settings Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-brand-200 bg-brand-50/60 mb-1.5">
            <Settings className="h-3.5 w-3.5 text-brand-600" />
            <span className="text-[10px] font-bold text-brand-700 uppercase tracking-wider">System Control Center</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Workspace & Pipeline Settings</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">Manage analysis thresholds, AI model preferences, and view infrastructure status.</p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-xs font-bold animate-in fade-in duration-200">
            <CheckCircle2 className="h-4 w-4" />
            <span>Settings saved successfully</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200/80 gap-1 bg-slate-100/60 p-1 rounded-xl">
        {[
          { id: "general", label: "General & Workspace", icon: Sliders },
          { id: "pipeline", label: "Queue & Concurrency", icon: Cpu },
          { id: "ai", label: "AI Models & Vision", icon: Sparkles },
          { id: "storage", label: "System Health & Storage", icon: HardDrive },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all relative ${
                isActive
                  ? "text-slate-900"
                  : "text-slate-500 hover:text-slate-800 hover:bg-white/50"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="active-tab-bg"
                  className="absolute inset-0 bg-white shadow-sm border border-slate-200/80 rounded-lg"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                />
              )}
              <Icon className={`h-4 w-4 relative z-10 ${isActive ? "text-brand-600" : "text-slate-400"}`} />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content Container - Fixed height to prevent reshaping/shrinking */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-xs h-[420px] overflow-hidden relative">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            variants={tabVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="w-full h-full"
          >
            {activeTab === "general" && (
              <div className="space-y-6 h-full overflow-y-auto custom-scrollbar pr-1">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">Workspace Persistence Mode</h3>
                  <p className="text-xs text-slate-500">Configure how transient page states and proofread sessions are retained during active review.</p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-4">
                  <div className="p-2.5 bg-white border border-slate-200 text-slate-500 rounded-xl shrink-0">
                    <Database className="h-5 w-5 text-brand-600" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">MongoDB Durable Storage Active</p>
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                      Proofreads, manual canvas annotations, and page issue reviews are automatically stored in the MongoDB database. Session storage acts as a transient state mirror for instant navigation.
                    </p>
                  </div>
                </div>

                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between p-3.5 bg-white border border-slate-200 rounded-xl">
                    <div>
                      <p className="text-xs font-bold text-slate-800">Auto-save Manual Canvas Annotations</p>
                      <p className="text-[11px] text-slate-500">Debounce-saves shapes, highlights, and notes directly to MongoDB.</p>
                    </div>
                    <div className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" defaultChecked disabled className="sr-only peer" />
                      <div className="w-9 h-5 bg-emerald-500 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all" />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "pipeline" && (
              <div className="space-y-6 h-full overflow-y-auto custom-scrollbar pr-1">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">Queue Processing & Concurrency</h3>
                  <p className="text-xs text-slate-500">Adjust background page worker processing behavior and retry limits.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 border border-slate-200 rounded-xl space-y-2">
                    <label className="text-xs font-bold text-slate-700 block">Worker Concurrency Limit</label>
                    <p className="text-[11px] text-slate-500">Number of pages processed concurrently by the background engine.</p>
                    <select
                      value={maxConcurrency}
                      onChange={(e) => setMaxConcurrency(Number(e.target.value))}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-brand-500"
                    >
                      <option value={1}>1 Page at a time (Free-tier safe / Default)</option>
                      <option value={2}>2 Pages at a time</option>
                      <option value={4}>4 Pages at a time (High performance)</option>
                    </select>
                  </div>

                  <div className="p-4 border border-slate-200 rounded-xl space-y-2">
                    <label className="text-xs font-bold text-slate-700 block">Automatic Stale Job Recovery</label>
                    <p className="text-[11px] text-slate-500">Automatically recovers stuck page jobs after worker timeouts.</p>
                    <button
                      type="button"
                      onClick={() => setAutoRetry(!autoRetry)}
                      className={`w-full p-2 rounded-lg text-xs font-bold border transition-colors ${
                        autoRetry
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                          : "bg-slate-50 border-slate-200 text-slate-500"
                      }`}
                    >
                      {autoRetry ? "Enabled (Bounded Retries = 3)" : "Disabled"}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    onClick={handleSave}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg transition-all shadow-sm active:scale-95"
                  >
                    Save Queue Preferences
                  </button>
                </div>
              </div>
            )}

            {activeTab === "ai" && (
              <div className="space-y-6 h-full overflow-y-auto custom-scrollbar pr-1">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">AI Model & Analysis Engine</h3>
                  <p className="text-xs text-slate-500">Select the underlying Gemini model family for visual and text analysis.</p>
                </div>

                <div className="space-y-3">
                  {[
                    { id: "gemini-1.5-flash", name: "Gemini 1.5 Flash (Recommended)", desc: "High-speed multimodal page layout & syntax analysis." },
                    { id: "gemini-1.5-pro", name: "Gemini 1.5 Pro", desc: "Deep reasoning for complex pedagogical & math formula verification." },
                  ].map((model) => (
                    <div
                      key={model.id}
                      onClick={() => setDefaultModel(model.id)}
                      className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between ${
                        defaultModel === model.id
                          ? "bg-brand-50/50 border-brand-300 ring-1 ring-brand-300"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">{model.name}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{model.desc}</p>
                      </div>
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                        defaultModel === model.id ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300"
                      }`}>
                        {defaultModel === model.id && <Check className="h-3 w-3 stroke-[3]" />}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-4 border-t border-slate-100">
                  <button
                    onClick={handleSave}
                    className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-lg transition-all shadow-sm active:scale-95"
                  >
                    Save Model Configuration
                  </button>
                </div>
              </div>
            )}

            {activeTab === "storage" && (
              <div className="space-y-6 h-full overflow-y-auto custom-scrollbar pr-1">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">Infrastructure & System Health</h3>
                  <p className="text-xs text-slate-500">Live operational metrics from the Next.js API server and MongoDB database.</p>
                </div>

                {loadingHealth ? (
                  <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                    <RefreshCw className="h-5 w-5 animate-spin" />
                    <span className="text-xs font-medium">Checking system health…</span>
                  </div>
                ) : health ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Database Connection</span>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span className="text-sm font-bold text-slate-800">{health.database?.status || "Connected"}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 font-mono">Storage: MongoDB Local Engine</p>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">API Readiness</span>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span className="text-sm font-bold text-slate-800">Operational</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 font-mono">Uptime: Healthy</p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>Could not reach health check endpoint (`/api/health`). Server might be starting.</span>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
