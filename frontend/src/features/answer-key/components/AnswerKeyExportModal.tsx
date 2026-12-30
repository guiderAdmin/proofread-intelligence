"use client";

import React, { useState } from "react";
import { X, Download, Copy, Check, FileSpreadsheet, FileText, Printer } from "lucide-react";
import { PageAnswerKey } from "../types";

interface AnswerKeyExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  pageKeys: Record<number, PageAnswerKey>;
  bookTitle?: string;
}

export function AnswerKeyExportModal({
  isOpen,
  onClose,
  pageKeys,
  bookTitle = "Book Answer Key",
}: AnswerKeyExportModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const generateMarkdown = () => {
    let md = `# Teacher's Answer Key & Solution Manual\n## Book: ${bookTitle}\n\n`;
    Object.values(pageKeys).forEach((page) => {
      md += `### Page ${page.pageNumber}: ${page.chapterTitle || "Exercises"}\n`;
      page.exercises.forEach((ex) => {
        md += `**${ex.questionNumber}.** ${ex.questionText}\n`;
        md += `- **Answer:** ${ex.answer}\n`;
        if (ex.explanation) md += `- *Explanation:* ${ex.explanation}\n`;
        md += `\n`;
      });
      md += `---\n\n`;
    });
    return md;
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(generateMarkdown());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCsv = () => {
    let csv = "Page,Question,Type,Question Text,Answer,Explanation\n";
    Object.values(pageKeys).forEach((page) => {
      page.exercises.forEach((ex) => {
        const cleanText = `"${ex.questionText.replace(/"/g, '""')}"`;
        const cleanAns = `"${ex.answer.replace(/"/g, '""')}"`;
        const cleanExp = `"${(ex.explanation || "").replace(/"/g, '""')}"`;
        csv += `${page.pageNumber},${ex.questionNumber},${ex.questionType},${cleanText},${cleanAns},${cleanExp}\n`;
      });
    });

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bookTitle.replace(/\s+/g, "_")}_Answer_Key.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Export Teacher&apos;s Answer Key</h3>
            <p className="text-[11px] text-slate-400">Download or copy verified answers for this book</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action Grid */}
        <div className="p-6 grid grid-cols-3 gap-3 border-b border-slate-100 bg-slate-50/50">
          <button
            onClick={handleCopy}
            className="flex flex-col items-center justify-center gap-2 p-3 bg-white rounded-xl border border-slate-200 hover:border-amber-400 hover:shadow-sm transition-all text-center group"
          >
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            </div>
            <span className="text-[11px] font-bold text-slate-700">
              {copied ? "Copied!" : "Copy Markdown"}
            </span>
          </button>

          <button
            onClick={handleDownloadCsv}
            className="flex flex-col items-center justify-center gap-2 p-3 bg-white rounded-xl border border-slate-200 hover:border-emerald-400 hover:shadow-sm transition-all text-center group"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <span className="text-[11px] font-bold text-slate-700">Download CSV</span>
          </button>

          <button
            onClick={handlePrint}
            className="flex flex-col items-center justify-center gap-2 p-3 bg-white rounded-xl border border-slate-200 hover:border-blue-400 hover:shadow-sm transition-all text-center group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Printer className="h-4 w-4" />
            </div>
            <span className="text-[11px] font-bold text-slate-700">Print / PDF</span>
          </button>
        </div>

        {/* Live Preview Text Area */}
        <div className="p-6 flex-1 overflow-y-auto space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            Preview Output
          </span>
          <pre className="bg-slate-900 text-slate-200 text-[11px] p-4 rounded-xl font-mono overflow-x-auto whitespace-pre-wrap max-h-56 leading-relaxed">
            {generateMarkdown()}
          </pre>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
