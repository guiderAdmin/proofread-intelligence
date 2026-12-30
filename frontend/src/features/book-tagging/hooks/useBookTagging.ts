"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ActivityAuditItem,
  ActivityBoundingBox,
  ActivityLabelKind,
  ActivityLabelRuleRecord,
  ActivityMatchStrategy,
  AgentDecisionStep,
  EducationalStage,
  ExtractedActivityBlock,
  ExtractionSummaryStats,
  KnowledgeCatalogResponse,
  PositionAnchor,
  ReviewDecision,
  TaggingChatMessage,
  TaggingGranularity,
  TaggingSessionRecord,
  TaggingSessionSummary,
  TagMemoryRuleRecord,
} from "../types";
import {
  cacheTaggingPdf,
  extractDocumentClientSide,
  getCachedTaggingPdf,
  renderPdfPageImagesClientSide,
} from "../lib/stageMapperClient";

export interface ProofreaderBookOption {
  id: string;
  title: string;
  originalName?: string;
  classLevel?: string;
  subject?: string;
  pageCount: number;
  status: string;
}

export interface AuditProgressState {
  active: boolean;
  currentStart: number;
  currentEnd: number;
  totalPages: number;
  tagsFound: number;
}

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";

export function useBookTagging(initialProofreaderBookId?: string | null) {
  const [stage, setStage] = useState<EducationalStage>("Middle");
  const [subject, setSubject] = useState<string>("Science");
  const [language, setLanguage] = useState<"English" | "Hindi">("English");
  const [taggingGranularity, setTaggingGranularity] = useState<TaggingGranularity>("block");
  const [supervisedOnly, setSupervisedOnly] = useState<boolean>(false);
  const [targetSdgs, setTargetSdgs] = useState<string[]>(["SDG 4", "SDG 5"]);

  const [catalog, setCatalog] = useState<KnowledgeCatalogResponse | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);

  const [proofreaderBooks, setProofreaderBooks] = useState<ProofreaderBookOption[]>([]);
  const [sessions, setSessions] = useState<TaggingSessionSummary[]>([]);
  const [activeSession, setActiveSession] = useState<TaggingSessionRecord | null>(null);
  const [pdfSource, setPdfSource] = useState<string | { data: Uint8Array } | null>(null);
  const pdfSourceRef = useRef<string | { data: Uint8Array } | null>(null);

  const [activities, setActivities] = useState<ActivityAuditItem[]>([]);
  const [omittedCount, setOmittedCount] = useState<number>(0);
  const [chatMessages, setChatMessages] = useState<TaggingChatMessage[]>([
    {
      id: "welcome-1",
      sender: "ai",
      text: "Ask about any student activity, page number, Curricular Goal (CG), Competency (C), or UN SDG alignment.",
    },
  ]);

  const [isExtracting, setIsExtracting] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState(0);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditProgress, setAuditProgress] = useState<AuditProgressState | null>(null);
  const cancelAuditRef = useRef(false);

  const [memoryRules, setMemoryRules] = useState<TagMemoryRuleRecord[]>([]);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [activityLabelRules, setActivityLabelRules] = useState<ActivityLabelRuleRecord[]>([]);
  const [activityLabelsLoading, setActivityLabelsLoading] = useState(false);
  const [reviewerMappedBlocks, setReviewerMappedBlocks] = useState<ExtractedActivityBlock[]>([]);
  const [agentTrace, setAgentTrace] = useState<AgentDecisionStep[]>([]);
  const [extractedQueue, setExtractedQueue] = useState<ExtractedActivityBlock[]>([]);
  const [extractionStats, setExtractionStats] = useState<ExtractionSummaryStats | null>(null);
  const [excludedBlockIds, setExcludedBlockIds] = useState<Set<string>>(new Set());
  const [isExtractingBlocks, setIsExtractingBlocks] = useState(false);

  const [isChatLoading, setIsChatLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const loadKnowledge = useCallback(async (stg: EducationalStage, subj: string) => {
    setCatalogLoading(true);
    try {
      const res = await fetch(
        `${BASE}/api/tagging/knowledge?stage=${encodeURIComponent(stg)}&subject=${encodeURIComponent(subj)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as KnowledgeCatalogResponse;
        setCatalog(data);
        if (data.subject && data.subject !== subj) {
          setSubject(data.subject);
        }
      }
    } catch {
      // ignore transient errors
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadKnowledge(stage, subject);
  }, [stage, subject, loadKnowledge]);

  const refreshMemoryRules = useCallback(async (stg = stage, subj = subject) => {
    setMemoryLoading(true);
    try {
      const res = await fetch(
        `${BASE}/api/tagging/memory?stage=${encodeURIComponent(stg)}&subject=${encodeURIComponent(subj)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.rules)) setMemoryRules(data.rules);
      }
    } catch {
      // ignore transient errors
    } finally {
      setMemoryLoading(false);
    }
  }, [stage, subject]);

  useEffect(() => {
    void refreshMemoryRules(stage, subject);
  }, [stage, subject, refreshMemoryRules]);

  const refreshActivityLabels = useCallback(async (stg = stage, subj = subject) => {
    setActivityLabelsLoading(true);
    try {
      const res = await fetch(
        `${BASE}/api/tagging/activity-labels?stage=${encodeURIComponent(stg)}&subject=${encodeURIComponent(subj)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.rules)) setActivityLabelRules(data.rules);
      }
    } catch {
      // ignore transient errors
    } finally {
      setActivityLabelsLoading(false);
    }
  }, [stage, subject]);

  useEffect(() => {
    void refreshActivityLabels(stage, subject);
  }, [stage, subject, refreshActivityLabels]);

  const refreshLists = useCallback(async () => {
    try {
      const [booksRes, sessionsRes] = await Promise.all([
        fetch(`${BASE}/api/books`, { cache: "no-store" }),
        fetch(`${BASE}/api/tagging/sessions`, { cache: "no-store" }),
      ]);
      if (booksRes.ok) {
        const booksData = await booksRes.json();
        if (Array.isArray(booksData)) setProofreaderBooks(booksData);
      }
      if (sessionsRes.ok) {
        const sData = await sessionsRes.json();
        if (Array.isArray(sData?.sessions)) setSessions(sData.sessions);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshLists();
  }, [refreshLists]);

  const resolvePdfSourceForSession = useCallback(async (session: TaggingSessionRecord) => {
    if (session.proofreaderBookId) {
      const next = `${BASE}/api/books/${encodeURIComponent(session.proofreaderBookId)}/file`;
      pdfSourceRef.current = next;
      setPdfSource(next);
      return;
    }
    const cached = await getCachedTaggingPdf(session.id);
    if (cached) {
      const next = { data: new Uint8Array(cached.slice(0)) };
      pdfSourceRef.current = next;
      setPdfSource(next);
    } else {
      pdfSourceRef.current = null;
      setPdfSource(null);
    }
  }, []);

  const applySessionToState = useCallback(
    (
      session: TaggingSessionRecord,
      options?: { explicitBuffer?: ArrayBuffer; preserveConfig?: boolean }
    ) => {
      setActiveSession(session);
      if (!options?.preserveConfig) {
        if (session.stage) setStage(session.stage);
        if (session.subject) setSubject(session.subject);
        if (session.language) setLanguage(session.language);
        if (session.taggingGranularity) setTaggingGranularity(session.taggingGranularity);
        if (Array.isArray(session.targetSdgs) && session.targetSdgs.length > 0) {
          setTargetSdgs(session.targetSdgs);
        }
      }
      setActivities(Array.isArray(session.activities) ? session.activities : []);
      setReviewerMappedBlocks(Array.isArray(session.mappedBlocks) ? session.mappedBlocks : []);
      setAgentTrace([]);
      setOmittedCount(session.omittedCount || 0);
      setChatMessages(
        Array.isArray(session.chatHistory) && session.chatHistory.length > 0
          ? session.chatHistory
          : [
              {
                id: `ai-${Date.now()}`,
                sender: "ai",
                text: `Loaded **${session.filename}** (${session.pageCount} pages). Ask about any page or activity tag.`,
              },
            ]
      );
      if (options?.explicitBuffer) {
        const next = { data: new Uint8Array(options.explicitBuffer.slice(0)) };
        pdfSourceRef.current = next;
        setPdfSource(next);
      } else {
        void resolvePdfSourceForSession(session);
      }
    },
    [resolvePdfSourceForSession]
  );

  const clearActiveSession = useCallback(() => {
    cancelAuditRef.current = true;
    setIsAuditing(false);
    setAuditProgress(null);
    setActiveSession(null);
    pdfSourceRef.current = null;
    setPdfSource(null);
    setActivities([]);
    setReviewerMappedBlocks([]);
    setAgentTrace([]);
    setExtractedQueue([]);
    setExtractionStats(null);
    setExcludedBlockIds(new Set());
    setOmittedCount(0);
    setErrorMessage(null);
  }, []);

  const openSession = useCallback(
    async (sessionId: string): Promise<TaggingSessionRecord | null> => {
      setErrorMessage(null);
      try {
        const res = await fetch(`${BASE}/api/tagging/sessions/${encodeURIComponent(sessionId)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMessage(data?.error || "Could not open tagging session");
          return null;
        }
        applySessionToState(data.session);
        notify(`Opened ${data.session.filename}`);
        return data.session as TaggingSessionRecord;
      } catch (err: any) {
        setErrorMessage(err?.message || "Failed to open tagging session");
        return null;
      }
    },
    [applySessionToState, notify]
  );

  const importProofreaderBook = useCallback(
    async (
      bookId: string,
      options?: {
        refreshText?: boolean;
        overrideConfig?: {
          stage?: EducationalStage;
          subject?: string;
          language?: "English" | "Hindi";
          taggingGranularity?: TaggingGranularity;
          targetSdgs?: string[];
        };
      }
    ): Promise<TaggingSessionRecord | null> => {
      setErrorMessage(null);
      try {
        const res = await fetch(`${BASE}/api/tagging`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "import-proofreader-book",
            proofreaderBookId: bookId,
            refreshText: options?.refreshText ?? true,
            stage: options?.overrideConfig?.stage,
            subject: options?.overrideConfig?.subject,
            language: options?.overrideConfig?.language,
            taggingGranularity: options?.overrideConfig?.taggingGranularity,
            targetSdgs: options?.overrideConfig?.targetSdgs,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Could not load Proofreader book");
        applySessionToState(data.session, {
          preserveConfig: Boolean(options?.overrideConfig),
        });
        await refreshLists();
        notify(
          data.syncedFromProofreader > 0
            ? `Synced ${data.syncedFromProofreader} tags from Proofreader`
            : `Loaded ${data.session.filename}`
        );
        return data.session as TaggingSessionRecord;
      } catch (err: any) {
        setErrorMessage(err?.message || "Failed to import Proofreader book");
        return null;
      }
    },
    [applySessionToState, notify, refreshLists]
  );

  useEffect(() => {
    if (initialProofreaderBookId && !activeSession) {
      void importProofreaderBook(initialProofreaderBookId, { refreshText: true });
    }
  }, [initialProofreaderBookId, activeSession, importProofreaderBook]);

  const uploadStandaloneFile = useCallback(
    async (
      file: File,
      overrideConfig?: {
        stage?: EducationalStage;
        subject?: string;
        language?: "English" | "Hindi";
        taggingGranularity?: TaggingGranularity;
        targetSdgs?: string[];
      }
    ): Promise<TaggingSessionRecord | null> => {
      setErrorMessage(null);
      setIsExtracting(true);
      setExtractionProgress(10);
      try {
        const isPdf = file.name.toLowerCase().endsWith(".pdf");
        const rawBuf = isPdf ? await file.arrayBuffer() : undefined;
        const extracted = await extractDocumentClientSide(file, setExtractionProgress);
        const res = await fetch(`${BASE}/api/tagging/sessions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: extracted.filename,
            pageCount: extracted.pageCount,
            structuredMarkdown: extracted.structuredMarkdown,
            stage: overrideConfig?.stage || stage,
            subject: overrideConfig?.subject || subject,
            language: overrideConfig?.language || language,
            taggingGranularity: overrideConfig?.taggingGranularity || taggingGranularity,
            targetSdgs: overrideConfig?.targetSdgs || targetSdgs,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Could not save uploaded document");
        if (rawBuf && data.session?.id) {
          await cacheTaggingPdf(data.session.id, rawBuf);
        }
        applySessionToState(data.session, { explicitBuffer: rawBuf });
        await refreshLists();
        notify(`Loaded ${extracted.filename} (${extracted.pageCount} pages)`);
        return data.session as TaggingSessionRecord;
      } catch (err: any) {
        setErrorMessage(err?.message || "File extraction failed");
        return null;
      } finally {
        setIsExtracting(false);
      }
    },
    [stage, subject, language, taggingGranularity, targetSdgs, applySessionToState, notify, refreshLists]
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      const res = await fetch(`${BASE}/api/tagging/sessions/${encodeURIComponent(sessionId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (activeSession?.id === sessionId) {
          clearActiveSession();
        }
        await refreshLists();
        notify("Tagging session deleted");
      }
    },
    [activeSession?.id, clearActiveSession, notify, refreshLists]
  );

  const stopAudit = useCallback(() => {
    cancelAuditRef.current = true;
  }, []);

  const toggleBlockIncluded = useCallback((blockId: string) => {
    setExcludedBlockIds((prev) => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId);
      else next.add(blockId);
      return next;
    });
  }, []);

  const runExtractActivities = useCallback(
    async (
      sessionOverride?: TaggingSessionRecord | null,
      configOverride?: {
        stage?: EducationalStage;
        subject?: string;
        language?: "English" | "Hindi";
        taggingGranularity?: TaggingGranularity;
        targetSdgs?: string[];
      }
    ): Promise<ExtractedActivityBlock[]> => {
      const targetSession = sessionOverride || activeSession;
      if (!targetSession) return [];
      const useStage = configOverride?.stage || stage;
      const useSubject = configOverride?.subject || subject;
      const useLanguage = configOverride?.language || language;
      const useGranularity = configOverride?.taggingGranularity || taggingGranularity;
      const useSdgs = configOverride?.targetSdgs || targetSdgs;

      setIsExtractingBlocks(true);
      setErrorMessage(null);
      try {
        const res = await fetch(`${BASE}/api/tagging`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "extract",
            sessionId: targetSession.id,
            proofreaderBookId: targetSession.proofreaderBookId || undefined,
            structuredMarkdown: targetSession.structuredMarkdown || "",
            filename: targetSession.filename,
            stage: useStage,
            subject: useSubject,
            language: useLanguage,
            taggingGranularity: useGranularity,
            targetSdgs: useSdgs,
            applyMemory: true,
            persistPreTagged: true,
            reviewerMappedBlocks: reviewerMappedBlocks.length > 0 ? reviewerMappedBlocks : undefined,
            supervisedOnly,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to extract activities");

        const queue = Array.isArray(data.extractedQueue) ? data.extractedQueue : [];
        setExtractedQueue(queue);
        setExtractionStats(data.stats || null);
        setExcludedBlockIds(new Set());
        if (Array.isArray(data.agentTrace)) {
          setAgentTrace(data.agentTrace);
        }
        if (Array.isArray(data.activities)) {
          setActivities(data.activities);
        }
        await Promise.all([
          refreshMemoryRules(useStage, useSubject),
          refreshActivityLabels(useStage, useSubject),
        ]);
        return queue;
      } catch (err: any) {
        setErrorMessage(err?.message || "Activity extraction failed");
        return [];
      } finally {
        setIsExtractingBlocks(false);
      }
    },
    [
      activeSession,
      stage,
      subject,
      language,
      taggingGranularity,
      targetSdgs,
      reviewerMappedBlocks,
      refreshMemoryRules,
      refreshActivityLabels,
      supervisedOnly,
    ]
  );

  const toggleMemoryRuleAutoApply = useCallback(
    async (ruleId: string, autoApply: boolean) => {
      setMemoryRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, autoApply } : r)));
      try {
        const res = await fetch(`${BASE}/api/tagging/memory/${encodeURIComponent(ruleId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ autoApply }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.rule) {
            setMemoryRules((prev) => prev.map((r) => (r.id === ruleId ? data.rule : r)));
          }
          notify(autoApply ? "Tag Memory auto-apply enabled" : "Tag Memory auto-apply paused");
        }
      } catch {
        // non-blocking
      }
    },
    [notify]
  );

  const deleteMemoryRuleById = useCallback(
    async (ruleId: string) => {
      try {
        const res = await fetch(`${BASE}/api/tagging/memory/${encodeURIComponent(ruleId)}`, {
          method: "DELETE",
        });
        if (res.ok) {
          setMemoryRules((prev) => prev.filter((r) => r.id !== ruleId));
          notify("Removed rule from Tag Memory");
        }
      } catch {
        // ignore
      }
    },
    [notify]
  );

  const saveCustomMemoryRule = useCallback(
    async (payload: {
      title: string;
      stage?: EducationalStage;
      subject?: string;
      competencyCode: string;
      skillName: string;
      sdgGoals?: string[];
      triggerKeywords?: string[];
      sampleExcerpt?: string;
      rationale?: string;
    }) => {
      const res = await fetch(`${BASE}/api/tagging/memory`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          stage: payload.stage || stage,
          subject: payload.subject || subject,
          source: "manual",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not save Tag Memory rule");
      await refreshMemoryRules(payload.stage || stage, payload.subject || subject);
      notify(`Saved rule "${data.rule?.title || payload.title}" to Tag Memory`);
      return data.rule as TagMemoryRuleRecord;
    },
    [stage, subject, refreshMemoryRules, notify]
  );

  const createActivityLabel = useCallback(
    async (payload: {
      title: string;
      sampleExcerpt?: string;
      rawText?: string;
      sampleBox?: ActivityBoundingBox;
      activityFormat?: string;
      labelKind?: ActivityLabelKind;
      matchStrategy?: ActivityMatchStrategy;
      headingPattern?: string;
      triggerKeywords?: string[];
      themeKeywords?: string[];
      mappedBlock?: {
        id?: string;
        pageNumber: number;
        rawText: string;
        positionAnchor?: PositionAnchor;
        box?: ActivityBoundingBox;
      };
    }): Promise<ActivityLabelRuleRecord | null> => {
      try {
        const res = await fetch(`${BASE}/api/tagging/activity-labels`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            stage,
            subject,
            sessionId: activeSession?.id,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to save supervised label");
        const rule = data.rule as ActivityLabelRuleRecord;
        setActivityLabelRules((prev) => {
          const filtered = prev.filter((r) => r.id !== rule.id);
          return [rule, ...filtered];
        });
        if (Array.isArray(data?.session?.mappedBlocks)) {
          setReviewerMappedBlocks(data.session.mappedBlocks);
        }
        notify(
          rule.labelKind === "exclude_noise"
            ? `Trained extractor to skip noise: "${rule.title}"`
            : `Saved supervised activity label: "${rule.title}"`
        );
        if (activeSession?.id) {
          void runExtractActivities(activeSession);
        }
        return rule;
      } catch (err: any) {
        setErrorMessage(err?.message || "Could not save supervised label");
        return null;
      }
    },
    [activeSession, stage, subject, notify, runExtractActivities]
  );

  const confirmActivityLabel = useCallback(
    async (labelId: string) => {
      try {
        const res = await fetch(`${BASE}/api/tagging/activity-labels/${encodeURIComponent(labelId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirm: true }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.rule) {
            setActivityLabelRules((prev) => prev.map((r) => (r.id === labelId ? data.rule : r)));
          }
          notify("Confirmed supervised match — training confidence boosted");
        }
      } catch {
        // non-blocking
      }
    },
    [notify]
  );

  const toggleActivityLabel = useCallback(
    async (labelId: string, enabled: boolean) => {
      setActivityLabelRules((prev) => prev.map((r) => (r.id === labelId ? { ...r, enabled } : r)));
      try {
        const res = await fetch(`${BASE}/api/tagging/activity-labels/${encodeURIComponent(labelId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.rule) {
            setActivityLabelRules((prev) => prev.map((r) => (r.id === labelId ? data.rule : r)));
          }
          notify(enabled ? "Supervised activity label enabled" : "Supervised activity label paused");
          if (activeSession?.id) {
            void runExtractActivities(activeSession);
          }
        }
      } catch {
        // non-blocking
      }
    },
    [activeSession, notify, runExtractActivities]
  );

  const deleteActivityLabel = useCallback(
    async (labelId: string) => {
      try {
        const res = await fetch(`${BASE}/api/tagging/activity-labels/${encodeURIComponent(labelId)}`, {
          method: "DELETE",
        });
        if (res.ok) {
          setActivityLabelRules((prev) => prev.filter((r) => r.id !== labelId));
          notify("Removed supervised activity label");
          if (activeSession?.id) {
            void runExtractActivities(activeSession);
          }
        }
      } catch {
        // ignore
      }
    },
    [activeSession, notify, runExtractActivities]
  );

  const teachNoiseExclusionFromBlock = useCallback(
    async (block: ExtractedActivityBlock) => {
      setExcludedBlockIds((prev) => {
        const next = new Set(prev);
        next.add(block.id);
        return next;
      });
      await createActivityLabel({
        title: block.title || "Non-Activity Boilerplate",
        sampleExcerpt: block.excerpt || block.rawText,
        rawText: block.rawText,
        sampleBox: block.box,
        activityFormat: block.activityFormat,
        labelKind: "exclude_noise",
      });
    },
    [createActivityLabel]
  );

  const runWholeBookAudit = useCallback(
    async (options?: {
      batchSize?: number;
      onlyPage?: number;
      pageRange?: { start: number; end: number } | null;
      sessionOverride?: TaggingSessionRecord | null;
      configOverride?: {
        stage?: EducationalStage;
        subject?: string;
        language?: "English" | "Hindi";
        taggingGranularity?: TaggingGranularity;
        targetSdgs?: string[];
      };
      excludedSegmentIds?: string[];
      skipMemoryMatched?: boolean;
      forceRetagPage?: boolean;
    }): Promise<{ ok: boolean; count: number }> => {
      const targetSession = options?.sessionOverride || activeSession;
      if (!targetSession) {
        setErrorMessage("Load a Proofreader book or upload a PDF/Markdown chapter first.");
        return { ok: false, count: 0 };
      }

      const useStage = options?.configOverride?.stage || stage;
      const useSubject = options?.configOverride?.subject || subject;
      const useLanguage = options?.configOverride?.language || language;
      const useGranularity = options?.configOverride?.taggingGranularity || taggingGranularity;
      const useSdgs = options?.configOverride?.targetSdgs || targetSdgs;

      cancelAuditRef.current = false;
      setErrorMessage(null);
      setIsAuditing(true);

      const totalPages = Math.max(1, Number(targetSession.pageCount || 1));
      const batchSize = Math.max(1, Math.min(5, options?.batchSize || 3));

      let startPage = 1;
      let endPage = totalPages;
      if (options?.onlyPage) {
        startPage = Math.max(1, Math.min(totalPages, options.onlyPage));
        endPage = startPage;
      } else if (options?.pageRange) {
        startPage = Math.max(1, options.pageRange.start);
        endPage = Math.min(totalPages, Math.max(startPage, options.pageRange.end));
      }

      const batches: Array<{ start: number; end: number }> = [];
      for (let p = startPage; p <= endPage; p += batchSize) {
        batches.push({ start: p, end: Math.min(endPage, p + batchSize - 1) });
      }

      let latestTotal = targetSession.activities?.length || activities.length;

      let activePdfSource = pdfSourceRef.current || pdfSource;
      if (!targetSession.proofreaderBookId && !activePdfSource) {
        const cached = await getCachedTaggingPdf(targetSession.id);
        if (cached) activePdfSource = { data: new Uint8Array(cached.slice(0)) };
      }

      try {
        for (const batch of batches) {
          if (cancelAuditRef.current) {
            notify("Whole-book tagging paused; progress saved");
            break;
          }

          setAuditProgress({
            active: true,
            currentStart: batch.start,
            currentEnd: batch.end,
            totalPages,
            tagsFound: latestTotal,
          });

          const batchPageNums: number[] = [];
          for (let n = batch.start; n <= batch.end; n++) batchPageNums.push(n);

          const pageImages =
            !targetSession.proofreaderBookId && activePdfSource
              ? await renderPdfPageImagesClientSide(activePdfSource, batchPageNums, {
                  maxSide: 1100,
                  quality: 0.72,
                })
              : [];

          const memoryMatchedIds = options?.skipMemoryMatched
            ? extractedQueue.filter((b) => b.memoryMatch).map((b) => b.id)
            : [];
          const combinedExcluded = Array.from(
            new Set([
              ...(options?.excludedSegmentIds || Array.from(excludedBlockIds)),
              ...memoryMatchedIds,
            ])
          );

          const res = await fetch(`${BASE}/api/tagging`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "audit",
              sessionId: targetSession.id,
              proofreaderBookId: targetSession.proofreaderBookId || undefined,
              structuredMarkdown: targetSession.structuredMarkdown || "",
              filename: targetSession.filename,
              stage: useStage,
              subject: useSubject,
              language: useLanguage,
              taggingGranularity: useGranularity,
              targetSdgs: useSdgs,
              pageRange: batch,
              pageImages: pageImages.length > 0 ? pageImages : undefined,
              excludedSegmentIds: combinedExcluded.length > 0 ? combinedExcluded : undefined,
              reviewerMappedBlocks: reviewerMappedBlocks.length > 0 ? reviewerMappedBlocks : undefined,
              supervisedOnly,
              forceRetagPage: Boolean(options?.forceRetagPage || options?.onlyPage),
              appendToSession: true,
            }),
          });

          const data = await res.json();
          if (!res.ok) throw new Error(data?.error || `Audit failed on pages ${batch.start}–${batch.end}`);

          const merged = Array.isArray(data.mergedActivities)
            ? data.mergedActivities
            : data.activities || [];
          setActivities(merged);
          latestTotal = merged.length;
          if (Array.isArray(data.agentTrace)) {
            setAgentTrace(data.agentTrace);
          }
          if (typeof data.omittedCount === "number") {
            setOmittedCount((prev) => prev + data.omittedCount);
          }
          setAuditProgress({
            active: true,
            currentStart: batch.start,
            currentEnd: batch.end,
            totalPages,
            tagsFound: latestTotal,
          });
        }

        await refreshLists();
        if (!cancelAuditRef.current) {
          notify(
            options?.onlyPage
              ? `Audited Page ${options.onlyPage} (${latestTotal} total tags)`
              : `Completed full-book audit across ${endPage - startPage + 1} pages (${latestTotal} tags)`
          );
        }
        return { ok: true, count: latestTotal };
      } catch (err: any) {
        setErrorMessage(err?.message || "Audit batch failed");
        return { ok: false, count: latestTotal };
      } finally {
        setIsAuditing(false);
        setAuditProgress(null);
      }
    },
    [
      activeSession,
      activities.length,
      excludedBlockIds,
      extractedQueue,
      language,
      notify,
      pdfSource,
      refreshLists,
      reviewerMappedBlocks,
      stage,
      subject,
      supervisedOnly,
      taggingGranularity,
      targetSdgs,
    ]
  );

  const sendAuditorChat = useCallback(
    async (message: string, deepThink: boolean) => {
      const trimmed = message.trim();
      if (!trimmed || isChatLoading) return;
      setErrorMessage(null);

      const userMsg: TaggingChatMessage = {
        id: `u-${Date.now()}`,
        sender: "user",
        text: trimmed,
        createdAt: new Date().toISOString(),
      };
      const prevHistory = chatMessages.slice(-8);
      setChatMessages((prev) => [...prev, userMsg]);
      setIsChatLoading(true);

      try {
        const res = await fetch(`${BASE}/api/tagging`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "chat",
            sessionId: activeSession?.id,
            proofreaderBookId: activeSession?.proofreaderBookId || undefined,
            structuredMarkdown: activeSession?.structuredMarkdown || "",
            message: trimmed,
            history: prevHistory,
            stage,
            subject,
            language,
            targetSdgs,
            deepThink,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Auditor chat failed");

        const aiMsg: TaggingChatMessage = {
          id: `a-${Date.now()}`,
          sender: "ai",
          text: data.reply,
          createdAt: new Date().toISOString(),
        };
        setChatMessages((prev) => [...prev, aiMsg]);
      } catch (err: any) {
        const errReply: TaggingChatMessage = {
          id: `e-${Date.now()}`,
          sender: "ai",
          text: `Unable to complete response: ${err?.message || "Provider error"}`,
          createdAt: new Date().toISOString(),
        };
        setChatMessages((prev) => [...prev, errReply]);
      } finally {
        setIsChatLoading(false);
      }
    },
    [activeSession, chatMessages, isChatLoading, stage, subject, language, targetSdgs]
  );

  const setActivityDecision = useCallback(
    async (activityId: string, decision: ReviewDecision, saveToMemory = true) => {
      setActivities((prev) =>
        prev.map((a) => (a.id === activityId ? { ...a, reviewDecision: decision } : a))
      );
      if (!activeSession?.id) return;
      try {
        const res = await fetch(`${BASE}/api/tagging/sessions/${encodeURIComponent(activeSession.id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityDecision: { activityId, decision, saveToMemory },
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.learnedRule) {
            await refreshMemoryRules(stage, subject);
            if (decision === "approved") {
              notify(`Approved & saved pattern "${data.learnedRule.title}" to Tag Memory`);
            }
          } else if (decision === "dismissed") {
            await refreshMemoryRules(stage, subject);
          }
        }
      } catch {
        // non-blocking
      }
    },
    [activeSession?.id, stage, subject, refreshMemoryRules, notify]
  );

  const editAndLearnActivity = useCallback(
    async (
      activityId: string,
      updates: {
        competencyCode: string;
        skillName: string;
        sdgGoals: string[];
        whyCompetencyFits?: string;
        saveToMemory?: boolean;
      }
    ): Promise<boolean> => {
      if (!activeSession?.id) return false;
      setErrorMessage(null);
      try {
        const res = await fetch(`${BASE}/api/tagging/sessions/${encodeURIComponent(activeSession.id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activityEdit: {
              activityId,
              ...updates,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMessage(data?.error || "Could not update activity tag");
          return false;
        }
        if (Array.isArray(data?.session?.activities)) {
          setActivities(data.session.activities);
        }
        if (data.learnedRule || updates.saveToMemory !== false) {
          await refreshMemoryRules(stage, subject);
          notify(`Updated tag & taught Tag Memory (${updates.competencyCode})`);
        } else {
          notify(`Updated tag (${updates.competencyCode})`);
        }
        return true;
      } catch (err: any) {
        setErrorMessage(err?.message || "Failed to update tag");
        return false;
      }
    },
    [activeSession?.id, stage, subject, refreshMemoryRules, notify]
  );

  return {
    stage,
    setStage,
    subject,
    setSubject,
    language,
    setLanguage,
    taggingGranularity,
    setTaggingGranularity,
    supervisedOnly,
    setSupervisedOnly,
    targetSdgs,
    setTargetSdgs,
    catalog,
    catalogLoading,
    proofreaderBooks,
    sessions,
    activeSession,
    pdfSource,
    clearActiveSession,
    activities,
    omittedCount,
    chatMessages,
    isExtracting,
    extractionProgress,
    isAuditing,
    auditProgress,
    stopAudit,
    memoryRules,
    memoryLoading,
    refreshMemoryRules,
    activityLabelRules,
    activityLabelsLoading,
    refreshActivityLabels,
    createActivityLabel,
    confirmActivityLabel,
    toggleActivityLabel,
    deleteActivityLabel,
    teachNoiseExclusionFromBlock,
    reviewerMappedBlocks,
    agentTrace,
    extractedQueue,
    extractionStats,
    excludedBlockIds,
    isExtractingBlocks,
    runExtractActivities,
    toggleBlockIncluded,
    toggleMemoryRuleAutoApply,
    deleteMemoryRuleById,
    saveCustomMemoryRule,
    isChatLoading,
    errorMessage,
    setErrorMessage,
    toastMessage,
    notify,
    refreshLists,
    openSession,
    importProofreaderBook,
    uploadStandaloneFile,
    deleteSession,
    runWholeBookAudit,
    sendAuditorChat,
    setActivityDecision,
    editAndLearnActivity,
  };
}
