"use client";

import React, { useEffect, useRef, useState } from "react";
import { Brain, Check, Copy, Send, Sparkles, Loader2, X } from "lucide-react";
import type { TaggingChatMessage } from "../types";

interface TaggingChatFeedProps {
  messages: TaggingChatMessage[];
  isLoading: boolean;
  hasDocument: boolean;
  prefillText?: string;
  onClose?: () => void;
  onSend: (message: string, deepThink: boolean) => void;
}

const QUICK_PROMPTS = [
  "Tag activities on page 1",
  "List official CG & competencies",
  "Audit all pre-printed tags",
];

function CopyableNcfChip({
  appliedOn,
  cleanLine,
  otherLines,
}: {
  appliedOn?: string;
  cleanLine: string;
  otherLines: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(cleanLine.replace(/\[|\]/g, ""));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-3 space-y-2">
      {appliedOn && (
        <div className="text-xs font-bold text-slate-800">{appliedOn.replace(/\*\*/g, "")}</div>
      )}
      <button
        type="button"
        onClick={handleCopy}
        className="w-full text-left bg-brand-50 hover:bg-brand-100/80 border border-brand-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="font-mono text-[11px] font-bold text-brand-900 truncate">
          {cleanLine.replace(/\[|\]/g, "")}
        </span>
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-brand-600 shrink-0" />
        )}
      </button>
      {otherLines && (
        <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap space-y-1">
          {otherLines
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .map((line, i) => (
              <div key={i}>{line.replace(/\*\*/g, "")}</div>
            ))}
        </div>
      )}
    </div>
  );
}

function FormattedMessage({ text, sender }: { text: string; sender: "user" | "ai" }) {
  if (sender === "user" || !text.includes("NCF:")) {
    return <div className="whitespace-pre-wrap leading-relaxed">{text.replace(/\*\*/g, "")}</div>;
  }

  const blocks: Array<{
    type: "text" | "ncf";
    content?: string;
    cleanLine?: string;
    otherLines?: string;
    appliedOn?: string;
  }> = [];

  let remaining = text;
  while (remaining.includes("NCF:")) {
    const idx = remaining.indexOf("NCF:");
    let before = remaining.slice(0, idx).trim();
    let appliedOn: string | undefined;

    if (before) {
      const beforeLines = before.split("\n");
      const last = beforeLines[beforeLines.length - 1].trim();
      if (last.toLowerCase().startsWith("applied on:")) {
        appliedOn = last;
        beforeLines.pop();
        before = beforeLines.join("\n").trim();
      }
    }
    if (before) blocks.push({ type: "text", content: before });

    remaining = remaining.slice(idx);
    const lines = remaining.split("\n");
    const ncfLine = lines[0].replace(/^NCF:\s*/i, "").trim();
    const expl: string[] = [];
    let endIdx = 1;
    for (; endIdx < lines.length; endIdx++) {
      const l = lines[endIdx].trim();
      if (!l) continue;
      if (
        l.startsWith("NCF:") ||
        l.toLowerCase().startsWith("applied on:") ||
        /^(?:activity|question|block)\s*\d+/i.test(l)
      ) {
        break;
      }
      expl.push(l);
    }

    blocks.push({
      type: "ncf",
      cleanLine: ncfLine,
      otherLines: expl.join("\n"),
      appliedOn,
    });
    remaining = lines.slice(endIdx).join("\n").trim();
  }
  if (remaining) blocks.push({ type: "text", content: remaining });

  return (
    <div className="space-y-2.5">
      {blocks.map((b, i) =>
        b.type === "text" ? (
          <div key={i} className="whitespace-pre-wrap leading-relaxed">
            {b.content?.replace(/\*\*/g, "")}
          </div>
        ) : (
          <CopyableNcfChip
            key={i}
            appliedOn={b.appliedOn}
            cleanLine={b.cleanLine || ""}
            otherLines={b.otherLines || ""}
          />
        )
      )}
    </div>
  );
}

export const TaggingChatFeed: React.FC<TaggingChatFeedProps> = ({
  messages,
  isLoading,
  hasDocument,
  prefillText,
  onClose,
  onSend,
}) => {
  const [input, setInput] = useState("");
  const [deepThink, setDeepThink] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefillText) setInput(prefillText);
  }, [prefillText]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isLoading]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;
    const msg = input;
    setInput("");
    onSend(msg, deepThink);
  };

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-brand-100 bg-gradient-to-r from-brand-50 via-white to-white flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-brand-500 to-brand-600 text-white flex items-center justify-center shadow-sm shadow-brand-500/20">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-slate-900">NCF Curriculum Auditor</h3>
            <p className="text-[10px] text-slate-500 font-medium">
              Grounded competency &amp; SDG reasoning
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDeepThink((v) => !v)}
            title="Enable deep pedagogical reasoning"
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 border transition-colors cursor-pointer ${
              deepThink
                ? "bg-brand-600 text-white border-brand-600"
                : "bg-white text-slate-600 border-slate-200 hover:border-brand-300"
            }`}
          >
            <Brain className="h-3 w-3" />
            <span>Deep Think</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Auditor"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar bg-[#F8FAFC]">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs ${
                msg.sender === "user"
                  ? "bg-brand-600 text-white font-medium"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              <FormattedMessage text={msg.text} sender={msg.sender} />
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border border-brand-200 rounded-2xl px-3.5 py-2.5 text-xs text-brand-700 font-semibold flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Evaluating NCF 2023 competencies…</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      <div className="px-3.5 pt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 bg-white">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isLoading || (!hasDocument && q.includes("page"))}
            onClick={() => onSend(q, deepThink)}
            className="text-[10.5px] font-semibold px-2.5 py-1 rounded-full bg-slate-50 hover:bg-brand-50 text-slate-600 hover:text-brand-700 border border-slate-200 hover:border-brand-200 transition-colors cursor-pointer disabled:opacity-45"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form onSubmit={submit} className="p-3.5 bg-white flex items-center gap-2 shrink-0">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            hasDocument
              ? "Ask about a page (e.g. 'Tag page 3' or 'Why C-1.3?')…"
              : "Ask about NCF goals or load a book first…"
          }
          className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-200"
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          className="p-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400 text-white transition-colors cursor-pointer"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};
