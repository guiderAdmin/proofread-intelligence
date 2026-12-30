"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  Edit2,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  BookOpen,
  Calculator,
  Type
} from "lucide-react";
import { ExerciseItem } from "../types";

interface ExerciseCardProps {
  item: ExerciseItem;
  onUpdateAnswer?: (id: string, updatedAnswer: string) => void;
}

export function ExerciseCard({ item, onUpdateAnswer }: ExerciseCardProps) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(item.answer);

  const handleCopy = () => {
    navigator.clipboard?.writeText(`${item.questionNumber}: ${item.questionText}\nAnswer: ${item.answer}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSaveEdit = () => {
    onUpdateAnswer?.(item.id, editValue);
    setIsEditing(false);
  };

  const getTypeBadge = () => {
    switch (item.questionType) {
      case "mcq":
        return { label: "MCQ", bg: "bg-blue-50 text-blue-700 border-blue-200", icon: HelpCircle };
      case "fill_in_the_blank":
        return { label: "Fill in Blanks", bg: "bg-amber-50 text-amber-700 border-amber-200", icon: Type };
      case "true_false":
        return { label: "True / False", bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 };
      case "math_solution":
        return { label: "Math", bg: "bg-purple-50 text-purple-700 border-purple-200", icon: Calculator };
      case "grammar_correction":
        return { label: "Grammar", bg: "bg-indigo-50 text-indigo-700 border-indigo-200", icon: BookOpen };
      default:
        return { label: "Exercise", bg: "bg-slate-50 text-slate-700 border-slate-200", icon: Sparkles };
    }
  };

  const badge = getTypeBadge();
  const IconComponent = badge.icon;

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-sm hover:shadow-md transition-all duration-200 space-y-3 group relative">
      {/* Header bar: Section Title & Type Badge */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
            {item.questionNumber}
          </span>
          <span className="text-[11px] font-bold text-slate-500 truncate" title={item.sectionTitle}>
            {item.sectionTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${badge.bg}`}>
            <IconComponent className="h-3 w-3" />
            {badge.label}
          </span>
          <button
            onClick={handleCopy}
            title="Copy question and answer"
            className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-700 transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Question Text */}
      <div className="text-[13px] font-medium text-slate-900 leading-relaxed">
        {item.questionText}
      </div>

      {/* Options if Multiple Choice */}
      {item.options && item.options.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
          {item.options.map((opt, idx) => {
            const isCorrect = opt.trim().toLowerCase() === item.answer.trim().toLowerCase();
            return (
              <div
                key={idx}
                className={`text-[11px] px-2.5 py-1.5 rounded-lg border flex items-center gap-2 transition-all ${
                  isCorrect
                    ? "bg-emerald-50/70 border-emerald-300 text-emerald-950 font-bold"
                    : "bg-slate-50/60 border-slate-200/70 text-slate-600"
                }`}
              >
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                  isCorrect ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-600"
                }`}>
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="truncate">{opt}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Answer Container */}
      <div className="bg-gradient-to-r from-emerald-50/80 to-teal-50/50 border border-emerald-200/90 rounded-xl p-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Verified Answer:
          </span>
          <button
            onClick={() => setIsEditing(!isEditing)}
            title="Edit answer override"
            className="text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1"
          >
            <Edit2 className="h-3 w-3" />
            {isEditing ? "Cancel" : "Edit"}
          </button>
        </div>

        {isEditing ? (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              className="flex-1 text-[12px] font-bold px-2 py-1 bg-white border border-emerald-400 rounded-md focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            <button
              onClick={handleSaveEdit}
              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-md"
            >
              Save
            </button>
          </div>
        ) : (
          <div className="text-[13px] font-bold text-emerald-950">
            {item.answer}
          </div>
        )}
      </div>

      {/* Explanation Rationale */}
      {item.explanation && (
        <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg p-2.5 leading-relaxed flex items-start gap-1.5">
          <span className="font-bold text-slate-700 shrink-0">Rationale:</span>
          <span>{item.explanation}</span>
        </div>
      )}
    </div>
  );
}
