"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Settings,
  Database,
  Cpu,
  Sparkles,
  Check,
  Server,
  HardDrive,
  Sliders,
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  Key,
  Globe,
  Plus,
  Search,
  ChevronDown,
  ChevronUp,
  X,
  Trash2,
  CheckCircle2,
  SlidersHorizontal,
  Edit3
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface SettingsViewProps {
  onBack?: () => void;
}

export interface StoredKey {
  id: string;
  provider: string;
  providerName: string;
  key: string;
  maskedKey: string;
  label: string;
  baseUrl?: string;
  enabled: boolean;
  status: "healthy" | "issues" | "unchecked";
  selectedModels: string[];
  createdAt: string;
}

export interface CatalogModel {
  id: string;
  name: string;
  badge?: string;
  context?: string;
}

export interface ProviderDefinition {
  id: string;
  name: string;
  group: "MODELS" | "SEARCH";
  subtext?: string;
  models: CatalogModel[];
}

export const PROVIDER_CATALOG: ProviderDefinition[] = [
  {
    id: "google",
    name: "Google AI Studio",
    group: "MODELS",
    subtext: "Gemini 1.5, 2.0, 3.x Multimodal Vision",
    models: [
      { id: "gemini-1.5-flash", name: "Gemini 1.5 Flash", badge: "Frontier", context: "1M ctx" },
      { id: "gemini-1.5-pro", name: "Gemini 1.5 Pro", badge: "Frontier", context: "2M ctx" },
      { id: "gemini-2.0-flash", name: "Gemini 2.0 Flash", badge: "Frontier", context: "1M ctx" },
      { id: "gemini-2.0-flash-thinking", name: "Gemini 2.0 Flash Thinking", badge: "Frontier", context: "1M ctx" },
      { id: "gemini-2.5-pro", name: "Gemini 2.5 Pro (Preview)", badge: "Frontier", context: "2M ctx" },
      { id: "gemini-3.1-flash-lite", name: "Gemini 3.1 Flash Lite Preview (Google AI Studio)", badge: "Large", context: "1M ctx" },
      { id: "gemini-3.5-flash", name: "Gemini 3.5 Flash", badge: "Frontier", context: "1M ctx" },
      { id: "gemini-3.6-flash", name: "Gemini 3.6 Flash", badge: "Frontier", context: "1M ctx" },
      { id: "gemini-3.7-flash", name: "Gemini 3.7 Flash", badge: "Frontier", context: "1M ctx" },
      { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", badge: "Frontier", context: "1M ctx" },
      { id: "gemini-flash-latest", name: "Gemini Flash (latest alias) (Google AI Studio)", badge: "Frontier" },
      { id: "gemma-4-31b-it", name: "Gemma 4 31B IT", badge: "Large", context: "33k ctx" },
      { id: "gemma-4-26b-it", name: "Gemma 4 26B IT", badge: "Large", context: "33k ctx" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    group: "MODELS",
    subtext: "GPT-5.4, GPT-5, GPT-4.1, o3, o4-mini, GPT-4o Vision",
    models: [
      { id: "gpt-5.4", name: "GPT-5.4 (Frontier Vision & Reasoning)", badge: "Frontier", context: "1M ctx" },
      { id: "gpt-5.4-mini", name: "GPT-5.4 mini (Fast Frontier)", badge: "Frontier", context: "400k ctx" },
      { id: "gpt-5.4-nano", name: "GPT-5.4 nano (Ultra-Fast)", badge: "Large", context: "400k ctx" },
      { id: "gpt-5.2", name: "GPT-5.2 (Flagship Reasoning)", badge: "Frontier", context: "400k ctx" },
      { id: "gpt-5", name: "GPT-5 (Flagship Vision & Coding)", badge: "Frontier", context: "400k ctx" },
      { id: "gpt-5-mini", name: "GPT-5 mini (Fast Vision)", badge: "Frontier", context: "400k ctx" },
      { id: "gpt-5-nano", name: "GPT-5 nano (High-Throughput)", badge: "Large", context: "400k ctx" },
      { id: "gpt-4.1", name: "GPT-4.1 (1M Context Vision)", badge: "Frontier", context: "1M ctx" },
      { id: "gpt-4.1-mini", name: "GPT-4.1 mini (Fast 1M Vision)", badge: "Large", context: "1M ctx" },
      { id: "gpt-4.1-nano", name: "GPT-4.1 nano (Ultra-Fast)", badge: "Large", context: "1M ctx" },
      { id: "o4-mini", name: "o4-mini (Multimodal Reasoning)", badge: "Frontier", context: "200k ctx" },
      { id: "o3", name: "o3 (Deep Multimodal Reasoning)", badge: "Frontier", context: "200k ctx" },
      { id: "o3-mini", name: "o3-mini (High-Speed Reasoning)", badge: "Frontier", context: "200k ctx" },
      { id: "gpt-4o", name: "GPT-4o (Vision Flagship)", badge: "Frontier", context: "128k ctx" },
      { id: "gpt-4o-mini", name: "GPT-4o mini", badge: "Large", context: "128k ctx" },
      { id: "chatgpt-4o-latest", name: "ChatGPT-4o (latest alias)", badge: "Frontier", context: "128k ctx" },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    group: "MODELS",
    subtext: "Ultra-fast LPU inference (Llama 3.3, Gemma)",
    models: [
      { id: "llama-3.3-70b-versatile", name: "Llama 3.3 70B Versatile", badge: "Frontier", context: "128k ctx" },
      { id: "llama-3.1-8b-instant", name: "Llama 3.1 8B Instant", badge: "Large", context: "128k ctx" },
      { id: "gemma2-9b-it", name: "Gemma 2 9B IT", badge: "Large", context: "8k ctx" },
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    group: "MODELS",
    subtext: "Unified API gateway for 200+ models",
    models: [
      { id: "meta-llama/llama-3.2-11b-vision-instruct", name: "Llama 3.2 11B Vision", badge: "Large", context: "128k ctx" },
      { id: "deepseek/deepseek-r1", name: "DeepSeek R1", badge: "Frontier", context: "64k ctx" },
      { id: "deepseek/deepseek-chat", name: "DeepSeek V3", badge: "Frontier", context: "64k ctx" },
      { id: "anthropic/claude-3.5-sonnet", name: "Claude 3.5 Sonnet", badge: "Frontier", context: "200k ctx" },
      { id: "google/gemini-2.0-flash-exp:free", name: "Gemini 2.0 Flash (Free)", badge: "Free", context: "1M ctx" },
      { id: "qwen/qwen-2-vl-72b-instruct", name: "Qwen 2 VL 72B", badge: "Large", context: "32k ctx" },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    group: "MODELS",
    subtext: "Claude 3.5 Sonnet & Haiku",
    models: [
      { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet", badge: "Frontier", context: "200k ctx" },
      { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku", badge: "Large", context: "200k ctx" },
      { id: "claude-3-opus-20240229", name: "Claude 3 Opus", badge: "Frontier", context: "200k ctx" },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    group: "MODELS",
    subtext: "DeepSeek V3 and R1 reasoning",
    models: [
      { id: "deepseek-chat", name: "DeepSeek-V3", badge: "Frontier", context: "64k ctx" },
      { id: "deepseek-reasoner", name: "DeepSeek-R1 Reasoning", badge: "Frontier", context: "64k ctx" },
    ],
  },
  {
    id: "tavily",
    name: "Tavily (1,000 searches/month)",
    group: "SEARCH",
    models: [],
  },
  {
    id: "exa",
    name: "Exa ($10 search credits/month)",
    group: "SEARCH",
    models: [],
  },
  {
    id: "firecrawl",
    name: "Firecrawl (1,000 credits/month)",
    group: "SEARCH",
    models: [],
  },
  {
    id: "linkup",
    name: "Linkup (€5 credits/month)",
    group: "SEARCH",
    models: [],
  },
  {
    id: "parallel",
    name: "Parallel (no key needed)",
    group: "SEARCH",
    models: [],
  },
  {
    id: "serpsearch",
    name: "SerpSearch (1,000 searches/month)",
    group: "SEARCH",
    models: [],
  },
];

export function SettingsView({ onBack }: SettingsViewProps = {}) {
  // Tabs: AI Keys Hub (Default), Queue & Concurrency, Infrastructure & Health, General
  const [activeTab, setActiveTab] = useState<"keys" | "queue" | "health" | "general">("keys");

  // AI Configuration State
  const [keys, setKeys] = useState<StoredKey[]>([]);
  const [activeModel, setActiveModel] = useState<string>("gemini-1.5-flash");
  const [activeProvider, setActiveProvider] = useState<string>("google");
  const [filterQuery, setFilterQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Healthy" | "Issues" | "Disabled">("All");

  // Custom Model Freeform Input Mode
  const [isCustomInputMode, setIsCustomInputMode] = useState(false);
  const [customModelInput, setCustomModelInput] = useState("");

  // Expanded provider cards in list
  const [expandedProviders, setExpandedProviders] = useState<Record<string, boolean>>({
    google: true,
    openai: true,
    groq: true,
    openrouter: true,
  });

  // Modal 1: Add Key
  const [showAddKeyModal, setShowAddKeyModal] = useState(false);
  const [addKeyTab, setAddKeyTab] = useState<"provider" | "import" | "custom">("provider");
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [isProviderSelectOpen, setIsProviderSelectOpen] = useState(false);
  const [providerSearchQuery, setProviderSearchQuery] = useState("");
  const [hideAddedProviders, setHideAddedProviders] = useState(false);
  const [newApiKey, setNewApiKey] = useState("");
  const [newKeyLabel, setNewKeyLabel] = useState("");
  const [customEndpointUrl, setCustomEndpointUrl] = useState("");
  const [addingKey, setAddingKey] = useState(false);
  const [addKeyError, setAddKeyError] = useState("");

  // Modal 2: Which models should this key serve?
  const [showModelsModal, setShowModelsModal] = useState(false);
  const [currentEditingKey, setCurrentEditingKey] = useState<StoredKey | null>(null);
  const [selectedModelsMap, setSelectedModelsMap] = useState<Record<string, boolean>>({});
  const [savingModels, setSavingModels] = useState(false);

  // Queue & Concurrency Tab State
  const [maxConcurrency, setMaxConcurrency] = useState(1);
  const [autoRetry, setAutoRetry] = useState(true);

  // Health Metrics
  const [health, setHealth] = useState<any>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);

  // Load Settings on Mount
  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/settings`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (active && data.success) {
            setKeys(data.keys || []);
            if (data.activeModel) setActiveModel(data.activeModel);
            if (data.activeProvider) setActiveProvider(data.activeProvider);
          }
        }
      } catch (err) {
        console.warn("Could not load AI settings", err);
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, []);

  // Fetch Health when switching to health tab
  useEffect(() => {
    if (activeTab !== "health") return;
    let active = true;
    setLoadingHealth(true);
    async function loadHealth() {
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
    void loadHealth();
    return () => {
      active = false;
    };
  }, [activeTab]);

  // DYNAMIC ACTIVE MODELS LIST
  // Aggregates all models selected across all enabled keys so that ANY model the user configured shows up in the selection!
  const availableModelsByProvider = useMemo(() => {
    const groups: Record<string, { providerName: string; models: CatalogModel[] }> = {};

    // 1. Gather all models explicitly served by configured keys
    keys.forEach((key) => {
      const pId = key.provider.toLowerCase();
      const provDef = PROVIDER_CATALOG.find((p) => p.id === pId);
      const provName = key.providerName || provDef?.name || pId.toUpperCase();

      if (!groups[pId]) {
        groups[pId] = { providerName: provName, models: [] };
      }

      // If key has selectedModels
      if (Array.isArray(key.selectedModels) && key.selectedModels.length > 0) {
        key.selectedModels.forEach((mId) => {
          if (!groups[pId].models.some((m) => m.id === mId)) {
            const catalogItem = provDef?.models.find((m) => m.id === mId);
            groups[pId].models.push(
              catalogItem || { id: mId, name: mId, badge: key.enabled ? "Active" : "Disabled" }
            );
          }
        });
      } else if (provDef && provDef.models.length > 0) {
        // If no explicit models filtered yet, default to all catalog models for this provider
        provDef.models.forEach((m) => {
          if (!groups[pId].models.some((existing) => existing.id === m.id)) {
            groups[pId].models.push(m);
          }
        });
      }
    });

    // 2. If no keys are configured, show all models in the catalog as available options
    if (Object.keys(groups).length === 0) {
      PROVIDER_CATALOG.filter((p) => p.group === "MODELS").forEach((p) => {
        groups[p.id] = { providerName: p.name, models: p.models };
      });
    }

    return groups;
  }, [keys]);

  // Compute Grouped Providers from Catalog + Stored Keys for the list
  const providerGroups = useMemo(() => {
    const map = new Map<string, { definition: ProviderDefinition; keys: StoredKey[] }>();

    PROVIDER_CATALOG.filter((p) => p.group === "MODELS").forEach((def) => {
      map.set(def.id, { definition: def, keys: [] });
    });

    keys.forEach((k) => {
      const pId = k.provider.toLowerCase();
      if (!map.has(pId)) {
        map.set(pId, {
          definition: {
            id: pId,
            name: k.providerName || k.provider,
            group: "MODELS",
            models: [],
          },
          keys: [],
        });
      }
      map.get(pId)!.keys.push(k);
    });

    return Array.from(map.values());
  }, [keys]);

  // Filtered providers based on search query & status filter
  const filteredProviderGroups = useMemo(() => {
    return providerGroups
      .map((group) => {
        let groupKeys = group.keys;

        if (statusFilter === "Healthy") {
          groupKeys = groupKeys.filter((k) => k.enabled && k.status === "healthy");
        } else if (statusFilter === "Issues") {
          groupKeys = groupKeys.filter((k) => k.status === "issues" || k.status === "unchecked");
        } else if (statusFilter === "Disabled") {
          groupKeys = groupKeys.filter((k) => !k.enabled);
        }

        if (filterQuery.trim()) {
          const q = filterQuery.toLowerCase();
          const matchesProvider = group.definition.name.toLowerCase().includes(q);
          groupKeys = groupKeys.filter(
            (k) =>
              matchesProvider ||
              k.label.toLowerCase().includes(q) ||
              k.maskedKey.toLowerCase().includes(q)
          );
        }

        return { ...group, keys: groupKeys };
      })
      .filter((g) => {
        if (filterQuery.trim() || statusFilter !== "All") {
          return g.keys.length > 0;
        }
        return g.keys.length > 0;
      });
  }, [providerGroups, filterQuery, statusFilter]);

  const totalConfiguredProviders = providerGroups.filter((g) => g.keys.length > 0).length;
  const totalKeys = keys.length;

  // Toggle Provider
  const handleToggleProvider = async (providerId: string, currentAllEnabled: boolean) => {
    const nextState = !currentAllEnabled;
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_key",
          provider: providerId,
          enabled: nextState,
        }),
      });
      const data = await res.json();
      if (data.success && data.keys) {
        setKeys(data.keys);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Toggle Single Key
  const handleToggleSingleKey = async (keyId: string, currentEnabled: boolean) => {
    const nextState = !currentEnabled;
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_key",
          id: keyId,
          enabled: nextState,
        }),
      });
      const data = await res.json();
      if (data.success && data.keys) {
        setKeys(data.keys);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Delete Key
  const handleDeleteKey = async (keyId: string) => {
    if (!confirm("Are you sure you want to remove this API key?")) return;
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_key",
          id: keyId,
        }),
      });
      const data = await res.json();
      if (data.success && data.keys) {
        setKeys(data.keys);
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Open "Which models should this key serve?" modal
  const openModelSelectorModal = (keyObj: StoredKey) => {
    setCurrentEditingKey(keyObj);
    const provDef = PROVIDER_CATALOG.find((p) => p.id === keyObj.provider) || {
      id: keyObj.provider,
      name: keyObj.providerName,
      group: "MODELS" as const,
      models: [],
    };

    const map: Record<string, boolean> = {};
    if (keyObj.selectedModels && keyObj.selectedModels.length > 0) {
      keyObj.selectedModels.forEach((mId) => {
        map[mId] = true;
      });
    } else {
      provDef.models.forEach((m) => {
        map[m.id] = true;
      });
    }
    setSelectedModelsMap(map);
    setShowModelsModal(true);
  };

  // Save selected models for key
  const handleSaveModels = async () => {
    if (!currentEditingKey) return;
    setSavingModels(true);
    const selectedList = Object.entries(selectedModelsMap)
      .filter(([_, sel]) => sel)
      .map(([mId]) => mId);

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_key_models",
          id: currentEditingKey.id,
          selectedModels: selectedList,
        }),
      });
      const data = await res.json();
      if (data.success && data.keys) {
        setKeys(data.keys);
      }
      setShowModelsModal(false);
    } catch (e) {
      console.error(e);
    } finally {
      setSavingModels(false);
    }
  };

  // Add Key Form Submission -> Transitions immediately to Step 2 Model Selector!
  const handleAddKeySubmit = async () => {
    if (!selectedProviderId) {
      setAddKeyError("Please select a provider platform first.");
      return;
    }
    if (!newApiKey.trim()) {
      setAddKeyError("Please paste a valid API key.");
      return;
    }

    setAddingKey(true);
    setAddKeyError("");

    const provDef = PROVIDER_CATALOG.find((p) => p.id === selectedProviderId) || {
      id: selectedProviderId,
      name: selectedProviderId,
      group: "MODELS" as const,
      models: [],
    };

    const initialSelectedModels = provDef.models.map((m) => m.id);

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_key",
          provider: provDef.id,
          providerName: provDef.name,
          key: newApiKey.trim(),
          label: newKeyLabel.trim() || "Default",
          baseUrl: customEndpointUrl.trim(),
          selectedModels: initialSelectedModels,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success && data.key) {
        setKeys(data.keys || [...keys, data.key]);
        if (data.activeModel) setActiveModel(data.activeModel);
        if (data.activeProvider) setActiveProvider(data.activeProvider);
        setShowAddKeyModal(false);
        setNewApiKey("");
        setNewKeyLabel("");
        setSelectedProviderId("");

        // Immediately open step 2: Which models should this key serve?
        openModelSelectorModal(data.key);
      } else {
        setAddKeyError(data.error || "Failed to add key. Please verify.");
      }
    } catch (e: any) {
      setAddKeyError(e.message || "Network error while saving key");
    } finally {
      setAddingKey(false);
    }
  };

  // Set Active Model for Proofreading
  const handleSetActiveModel = async (modelId: string, providerId: string) => {
    setActiveModel(modelId);
    setActiveProvider(providerId);
    try {
      await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_active_model",
          model: modelId,
          provider: providerId,
        }),
      });
      if (typeof window !== "undefined") {
        localStorage.setItem(
          "proofreader_ai_config",
          JSON.stringify({
            provider: providerId,
            model: modelId,
          })
        );
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="w-full flex flex-col gap-6 text-slate-800 font-sans max-w-6xl mx-auto">
      {/* Settings Main Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border border-slate-200 bg-slate-50 mb-1.5">
            <Settings className="h-3.5 w-3.5 text-slate-700" />
            <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">
              System Control & AI Settings
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Workspace & AI Configuration</h1>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Manage multi-provider AI keys, model routing, queue concurrency, and infrastructure status.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs border border-slate-200 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Workspace</span>
            </button>
          )}

          {activeTab === "keys" && (
            <button
              onClick={() => {
                setShowAddKeyModal(true);
                setAddKeyError("");
              }}
              className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add key</span>
            </button>
          )}
        </div>
      </div>

      {/* Settings Navigation Tabs (Preserving all configuration areas cleanly) */}
      <div className="flex border-b border-slate-200/80 gap-1 bg-slate-100/70 p-1 rounded-xl">
        {[
          { id: "keys", label: "AI Models & Key Router", icon: Key },
          { id: "queue", label: "Queue & Concurrency", icon: Cpu },
          { id: "health", label: "System Health & Storage", icon: HardDrive },
          { id: "general", label: "Workspace Persistence", icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all relative cursor-pointer ${
                isActive ? "text-slate-900" : "text-slate-500 hover:text-slate-800 hover:bg-white/50"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="settings-active-tab"
                  className="absolute inset-0 bg-white shadow-sm border border-slate-200/80 rounded-lg"
                  transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
                />
              )}
              <Icon className={`h-4 w-4 relative z-10 ${isActive ? "text-brand-600" : "text-slate-400"}`} />
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: AI MODELS & KEY ROUTER (Screenshots 1, 2, 3, 4)                     */}
      {/* ========================================================================= */}
      {activeTab === "keys" && (
        <div className="space-y-6">
          {/* Main Controls Row: Search, Status Filters, and Active Model Selector */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            {/* Search bar */}
            <div className="relative flex-1 max-w-sm">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter providers or keys"
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 shadow-2xs"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5">
              {(["All", "Healthy", "Issues", "Disabled"] as const).map((filter) => {
                const isActive = statusFilter === filter;
                return (
                  <button
                    key={filter}
                    onClick={() => setStatusFilter(filter)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? "bg-slate-900 text-white shadow-2xs"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-600"
                    }`}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>

            {/* Sleek Light-Themed Active Model Selector */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-xl shadow-2xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Model:</span>

                {!isCustomInputMode ? (
                  <div className="flex items-center gap-1">
                    <select
                      value={activeModel}
                      onChange={(e) => {
                        const selectedM = e.target.value;
                        let prov = activeProvider;
                        for (const [providerKey, group] of Object.entries(availableModelsByProvider)) {
                          if (group.models.some((m) => m.id === selectedM)) {
                            prov = providerKey;
                            break;
                          }
                        }
                        void handleSetActiveModel(selectedM, prov);
                      }}
                      className="bg-transparent text-xs font-bold text-slate-900 focus:outline-none cursor-pointer pr-1 font-mono max-w-[210px] truncate"
                    >
                      {Object.entries(availableModelsByProvider).map(([pId, group]) => (
                        <optgroup key={pId} label={group.providerName}>
                          {group.models.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} {m.badge ? `(${m.badge})` : ""}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomInputMode(true);
                        setCustomModelInput(activeModel);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
                      title="Type custom model name"
                    >
                      <Edit3 className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={customModelInput}
                      onChange={(e) => setCustomModelInput(e.target.value)}
                      placeholder="model name"
                      className="bg-slate-50 border border-slate-200 text-slate-900 text-xs font-mono rounded px-2 py-0.5 focus:outline-none w-36"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customModelInput.trim()) {
                          void handleSetActiveModel(customModelInput.trim(), activeProvider);
                        }
                        setIsCustomInputMode(false);
                      }}
                      className="px-2 py-0.5 bg-slate-900 text-white font-bold text-[10px] rounded cursor-pointer"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCustomInputMode(false)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Stats counter */}
              <span className="text-xs text-slate-500 font-medium whitespace-nowrap pl-1">
                {totalConfiguredProviders} providers · {totalKeys} keys
              </span>
            </div>
          </div>

          {/* Providers & Keys List (Screenshot 4) */}
          <div className="space-y-4 min-h-[300px]">
            {filteredProviderGroups.length === 0 ? (
              <div className="p-12 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-center">
                <Key className="h-8 w-8 text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-700">No matching providers or keys found</p>
                <p className="text-xs text-slate-400 mt-1">
                  Click &quot;Add key&quot; above to connect your OpenAI, Google Gemini, Groq, or OpenRouter account.
                </p>
                <button
                  onClick={() => setShowAddKeyModal(true)}
                  className="mt-4 px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Add your first key
                </button>
              </div>
            ) : (
              filteredProviderGroups.map(({ definition, keys: provKeys }) => {
                const isExpanded = expandedProviders[definition.id] ?? true;
                const healthyCount = provKeys.filter((k) => k.enabled && k.status === "healthy").length;
                const allEnabled = provKeys.length > 0 && provKeys.every((k) => k.enabled);

                return (
                  <div
                    key={definition.id}
                    className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs transition-all"
                  >
                    {/* Provider Header Row */}
                    <div className="p-4 flex items-center justify-between gap-3 bg-slate-50/50 hover:bg-slate-50/80 transition-colors">
                      <div className="flex items-center gap-3">
                        {/* Master Provider Toggle */}
                        <button
                          type="button"
                          onClick={() => void handleToggleProvider(definition.id, allEnabled)}
                          className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
                            allEnabled ? "bg-slate-900" : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 bg-white rounded-full absolute top-0.5 transition-transform ${
                              allEnabled ? "right-1" : "left-1"
                            }`}
                          />
                        </button>

                        {/* Provider Name & Badges */}
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{definition.name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            {provKeys.length}
                          </span>
                          <span className="text-xs text-slate-500 font-medium flex items-center gap-1.5 ml-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            {healthyCount} healthy
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedProviders((prev) => ({
                              ...prev,
                              [definition.id]: !isExpanded,
                            }))
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer transition-colors"
                        >
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Inset Keys Rows (Screenshot 4) */}
                    {isExpanded && provKeys.length > 0 && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100">
                        {provKeys.map((k) => (
                          <div
                            key={k.id}
                            className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors group"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {/* Single Key Toggle */}
                              <button
                                type="button"
                                onClick={() => void handleToggleSingleKey(k.id, k.enabled)}
                                className={`w-8 h-4.5 rounded-full transition-colors relative cursor-pointer ${
                                  k.enabled ? "bg-slate-900" : "bg-slate-300"
                                }`}
                              >
                                <span
                                  className={`w-3 h-3 bg-white rounded-full absolute top-0.5 transition-transform ${
                                    k.enabled ? "right-1" : "left-1"
                                  }`}
                                />
                              </button>

                              {/* Status Dot */}
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  k.enabled && k.status === "healthy"
                                    ? "bg-emerald-500"
                                    : k.enabled
                                    ? "bg-amber-400"
                                    : "bg-slate-300"
                                }`}
                              />

                              {/* Masked Key */}
                              <span className="text-xs font-mono font-bold text-slate-800 tracking-wider">
                                {k.maskedKey}
                              </span>

                              {/* Label */}
                              <span className="text-xs text-slate-500 font-medium truncate max-w-[180px]">
                                {k.label}
                              </span>

                              {/* Status pill */}
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  k.status === "healthy"
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-700 border border-amber-200"
                                }`}
                              >
                                {k.status}
                              </span>

                              {/* Models Served Count Link */}
                              <button
                                type="button"
                                onClick={() => openModelSelectorModal(k)}
                                className="text-[10px] font-semibold text-brand-600 hover:text-brand-800 hover:underline cursor-pointer ml-1"
                              >
                                ({k.selectedModels?.length || 0} models assigned)
                              </button>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-[11px] text-slate-400 font-mono">{k.createdAt}</span>

                              {/* Action Button: Configure models */}
                              <button
                                type="button"
                                onClick={() => openModelSelectorModal(k)}
                                className="px-2.5 py-1 text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                Configure models
                              </button>

                              {/* Delete key */}
                              <button
                                type="button"
                                onClick={() => void handleDeleteKey(k.id)}
                                className="p-1 text-slate-300 hover:text-rose-600 transition-colors cursor-pointer"
                                title="Remove key"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: QUEUE & CONCURRENCY CONTROLS                                       */}
      {/* ========================================================================= */}
      {activeTab === "queue" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">Worker Concurrency & Recovery</h3>
            <p className="text-xs text-slate-500">
              Configure background page worker throughput and automatic timeout recovery.
            </p>
          </div>

          <div className="space-y-4 max-w-xl">
            <div className="p-4 border border-slate-200 rounded-xl space-y-2 bg-slate-50/50">
              <label className="text-xs font-bold text-slate-700 block">Worker Concurrency Limit</label>
              <p className="text-[11px] text-slate-500">
                Number of pages analyzed simultaneously by the AI engine.
              </p>
              <select
                value={maxConcurrency}
                onChange={(e) => setMaxConcurrency(Number(e.target.value))}
                className="w-full bg-white border border-slate-200 rounded-lg p-2.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-brand-500 cursor-pointer"
              >
                <option value={1}>1 Page at a time (Safe rate limits / Default)</option>
                <option value={2}>2 Pages at a time</option>
                <option value={4}>4 Pages at a time (High performance)</option>
              </select>
            </div>

            <div className="p-4 border border-slate-200 rounded-xl space-y-2 bg-slate-50/50">
              <label className="text-xs font-bold text-slate-700 block">Automatic Stale Job Recovery</label>
              <p className="text-[11px] text-slate-500">
                Automatically detects stalled page tasks and restarts workers after timeout.
              </p>
              <button
                type="button"
                onClick={() => setAutoRetry(!autoRetry)}
                className={`w-full p-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  autoRetry
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-slate-100 border-slate-200 text-slate-500"
                }`}
              >
                {autoRetry ? "Enabled (Bounded Retries = 3)" : "Disabled"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: SYSTEM HEALTH & STORAGE                                            */}
      {/* ========================================================================= */}
      {activeTab === "health" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">Infrastructure & System Health</h3>
            <p className="text-xs text-slate-500">
              Real-time operational status of MongoDB database, backend API, and local storage.
            </p>
          </div>

          {loadingHealth ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <RefreshCw className="h-5 w-5 animate-spin text-brand-600" />
              <span className="text-xs font-medium">Checking system health…</span>
            </div>
          ) : health ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Database Connection
                </span>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${health.mongo ? "bg-emerald-500" : "bg-rose-500"}`} />
                  <span className="text-sm font-bold text-slate-800">
                    {health.mongo ? "Connected & Healthy" : "Disconnected"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-mono">Storage Engine: MongoDB Persistent</p>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  API Server Status
                </span>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-sm font-bold text-slate-800">Operational</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 font-mono">
                  Engine: Next.js API Routes (Ready: {String(health.ready)})
                </p>
              </div>
            </div>
          ) : (
            <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Could not reach health check endpoint (`/api/health`).</span>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: GENERAL & WORKSPACE PERSISTENCE                                    */}
      {/* ========================================================================= */}
      {activeTab === "general" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">Workspace Persistence Mode</h3>
            <p className="text-xs text-slate-500">
              Configure how proofreading documents and issues are retained in storage.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-start gap-4 max-w-xl">
            <div className="p-2.5 bg-white border border-slate-200 text-slate-500 rounded-xl shrink-0">
              <Database className="h-5 w-5 text-brand-600" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                MongoDB Durable Storage Active
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                All document uploads, detected issues, verified edits, and custom rules are saved in real-time to your
                local MongoDB instance.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: ADD KEY (Screenshots 1 & 2)                                      */}
      {/* ========================================================================= */}
      {showAddKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 pb-4 flex items-center justify-between border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">Add key</h2>
              <button
                type="button"
                onClick={() => setShowAddKeyModal(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sub-tabs Segmented Pill (Screenshot 1) */}
            <div className="px-6 pt-4 pb-2">
              <div className="inline-flex bg-slate-100/80 p-1 rounded-full border border-slate-200/80 gap-1">
                {[
                  { id: "provider", label: "Provider key" },
                  { id: "import", label: "Import file" },
                  { id: "custom", label: "Custom endpoint" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAddKeyTab(t.id as any)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      addKeyTab === t.id ? "bg-slate-900 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Form Content */}
            <div className="p-6 pt-2 space-y-4">
              {/* Platform Field with Searchable Dropdown (Screenshots 1 & 2) */}
              <div className="relative">
                <label className="text-xs font-bold text-slate-800 block mb-1.5">Platform</label>
                <div
                  onClick={() => setIsProviderSelectOpen(!isProviderSelectOpen)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 flex items-center justify-between cursor-pointer hover:border-slate-400 transition-colors shadow-2xs"
                >
                  <span className={selectedProviderId ? "font-bold text-slate-900" : "text-slate-400"}>
                    {selectedProviderId
                      ? PROVIDER_CATALOG.find((p) => p.id === selectedProviderId)?.name
                      : "Select a provider"}
                  </span>
                  <div className="flex flex-col text-slate-400">
                    <ChevronUp className="h-2.5 w-2.5 -mb-1" />
                    <ChevronDown className="h-2.5 w-2.5" />
                  </div>
                </div>

                {/* Dropdown Menu (Screenshot 2) */}
                {isProviderSelectOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-2 overflow-hidden animate-in fade-in duration-150">
                    <div className="relative mb-2">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={providerSearchQuery}
                        onChange={(e) => setProviderSearchQuery(e.target.value)}
                        placeholder="Filter providers or keys"
                        className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                        autoFocus
                      />
                    </div>

                    <label className="flex items-center gap-2 px-2 py-1 text-[11px] text-slate-600 cursor-pointer mb-1 border-b border-slate-100 pb-1.5">
                      <input
                        type="checkbox"
                        checked={hideAddedProviders}
                        onChange={(e) => setHideAddedProviders(e.target.checked)}
                        className="rounded text-slate-900"
                      />
                      <span>Hide added providers</span>
                    </label>

                    <div className="max-h-52 overflow-y-auto custom-scrollbar space-y-2 pr-1">
                      {/* MODELS GROUP */}
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 block mb-1">
                          MODELS
                        </span>
                        {PROVIDER_CATALOG.filter((p) => p.group === "MODELS")
                          .filter((p) => p.name.toLowerCase().includes(providerSearchQuery.toLowerCase()))
                          .map((p) => (
                            <div
                              key={p.id}
                              onClick={() => {
                                setSelectedProviderId(p.id);
                                setIsProviderSelectOpen(false);
                              }}
                              className={`px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors flex items-center justify-between ${
                                selectedProviderId === p.id
                                  ? "bg-slate-100 text-slate-900 font-bold"
                                  : "hover:bg-slate-50 text-slate-700"
                              }`}
                            >
                              <span>{p.name}</span>
                              {selectedProviderId === p.id && <Check className="h-3.5 w-3.5 text-slate-900" />}
                            </div>
                          ))}
                      </div>

                      {/* SEARCH GROUP */}
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 block mb-1">
                          SEARCH
                        </span>
                        {PROVIDER_CATALOG.filter((p) => p.group === "SEARCH")
                          .filter((p) => p.name.toLowerCase().includes(providerSearchQuery.toLowerCase()))
                          .map((p) => (
                            <div
                              key={p.id}
                              onClick={() => {
                                setSelectedProviderId(p.id);
                                setIsProviderSelectOpen(false);
                              }}
                              className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer hover:bg-slate-50 text-slate-700"
                            >
                              <span>{p.name}</span>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* API Key Field (Screenshot 1) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-800">API key</label>
                  <span className="text-[11px] text-slate-400 cursor-pointer hover:text-slate-700">Paste several</span>
                </div>
                <input
                  type="text"
                  value={newApiKey}
                  onChange={(e) => setNewApiKey(e.target.value)}
                  placeholder="paste  key  here"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 shadow-2xs"
                />
              </div>

              {/* Custom Endpoint URL (if tab selected) */}
              {addKeyTab === "custom" && (
                <div>
                  <label className="text-xs font-bold text-slate-800 block mb-1.5">Custom Endpoint URL</label>
                  <input
                    type="text"
                    value={customEndpointUrl}
                    onChange={(e) => setCustomEndpointUrl(e.target.value)}
                    placeholder="https://openrouter.ai/api/v1 (or local endpoint)"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 shadow-2xs"
                  />
                </div>
              )}

              {/* Label Field & Add Key Button (Screenshot 1) */}
              <div className="flex items-end gap-3 pt-1">
                <div className="flex-1">
                  <label className="text-xs font-bold text-slate-800 block mb-1.5">Label</label>
                  <input
                    type="text"
                    value={newKeyLabel}
                    onChange={(e) => setNewKeyLabel(e.target.value)}
                    placeholder="optional (e.g. Free Tier, Work)"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 shadow-2xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddKeySubmit}
                  disabled={addingKey}
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {addingKey ? "Adding…" : "Add key"}
                </button>
              </div>

              {addKeyError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{addKeyError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: WHICH MODELS SHOULD THIS KEY SERVE? (Screenshot 3)               */}
      {/* ========================================================================= */}
      {showModelsModal && currentEditingKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]">
            {/* Modal Header */}
            <div className="p-6 pb-2">
              <h2 className="text-xl font-bold text-slate-900">Which models should this key serve?</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Your <span className="font-bold text-slate-800">{currentEditingKey.providerName}</span> key was added
                and currently serves every model below. Untick any this key isn&apos;t allowed to use — the router will skip it for those.
              </p>
            </div>

            {/* Top Bar: Select all + counter (Screenshot 3) */}
            <div className="px-6 py-2 flex items-center justify-between border-b border-slate-100">
              {(() => {
                const provDef = PROVIDER_CATALOG.find((p) => p.id === currentEditingKey.provider) || {
                  id: currentEditingKey.provider,
                  name: currentEditingKey.providerName,
                  group: "MODELS" as const,
                  models: [],
                };
                const total = provDef.models.length;
                const countSelected = Object.values(selectedModelsMap).filter(Boolean).length;
                const isAllSelected = total > 0 && countSelected === total;

                return (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, boolean> = {};
                        provDef.models.forEach((m) => {
                          next[m.id] = !isAllSelected;
                        });
                        setSelectedModelsMap(next);
                      }}
                      className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      <div
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          isAllSelected ? "bg-slate-900 border-slate-900 text-white" : "border-slate-300"
                        }`}
                      >
                        {isAllSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </div>
                      <span>Select all</span>
                    </button>
                    <span className="text-xs text-slate-500 font-medium">
                      {countSelected} of {total} selected
                    </span>
                  </>
                );
              })()}
            </div>

            {/* Scrollable Model Checkbox List (Screenshot 3) */}
            <div className="p-6 py-3 overflow-y-auto custom-scrollbar divide-y divide-slate-100 flex-1">
              {(() => {
                const provDef = PROVIDER_CATALOG.find((p) => p.id === currentEditingKey.provider) || {
                  id: currentEditingKey.provider,
                  name: currentEditingKey.providerName,
                  group: "MODELS" as const,
                  models: [],
                };

                return provDef.models.map((m) => {
                  const isChecked = Boolean(selectedModelsMap[m.id]);
                  return (
                    <div
                      key={m.id}
                      onClick={() =>
                        setSelectedModelsMap((prev) => ({
                          ...prev,
                          [m.id]: !prev[m.id],
                        }))
                      }
                      className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/80 px-2 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            isChecked ? "bg-slate-900 border-slate-900 text-white" : "border-slate-300"
                          }`}
                        >
                          {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                        </div>
                        <span className="text-xs font-bold text-slate-800 font-sans">{m.name}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {m.badge && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            {m.badge}
                          </span>
                        )}
                        {m.context && (
                          <span className="text-[10px] font-mono text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
                            {m.context}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Bottom Note & Actions (Screenshot 3) */}
            <div className="p-6 pt-3 border-t border-slate-100 bg-slate-50/50 space-y-3">
              <p className="text-[11px] text-slate-500 leading-snug">
                Everything selected — nothing is saved, and models added to the catalog later will use this key too.
              </p>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModelsModal(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 shadow-2xs cursor-pointer"
                >
                  Not now
                </button>

                <button
                  type="button"
                  onClick={handleSaveModels}
                  disabled={savingModels}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {savingModels ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
