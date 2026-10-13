import React, { useState } from "react";
import { Plus, Trash2, ArrowRight, SkipForward } from "lucide-react";

interface ContextRange {
  startPage: number;
  endPage: number;
  instruction: string;
}

interface Props {
  jobId: string;
  totalPages: number;
  onComplete: () => void;
}

export default function ContextSetupStage({ jobId, totalPages, onComplete }: Props) {
  const [contexts, setContexts] = useState<ContextRange[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const addRange = () => {
    setContexts([...contexts, { startPage: 1, endPage: totalPages || 1, instruction: "" }]);
  };

  const removeRange = (index: number) => {
    setContexts(contexts.filter((_, i) => i !== index));
  };

  const updateRange = (index: number, field: keyof ContextRange, value: any) => {
    const updated = [...contexts];
    updated[index] = { ...updated[index], [field]: value };
    setContexts(updated);
  };

  const handleSubmit = async (skip: boolean) => {
    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/api/books/${encodeURIComponent(jobId)}/setup-context`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contexts: skip ? [] : contexts }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Failed to setup context");
      }

      onComplete();
    } catch (err: any) {
      setError(err.message || "Something went wrong");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] p-8">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-100 flex flex-col">
        <div className="p-8 border-b border-slate-100 bg-slate-50">
          <h2 className="text-3xl font-bold text-slate-800 mb-2">Context & Chapter Memory</h2>
          <p className="text-slate-500">
            Optionally define specific page ranges and provide custom instructions or context for each section. 
            If skipped, the AI proceeds directly with standard full-document analysis.
          </p>
        </div>

        <div className="p-8 flex-1 flex flex-col bg-white overflow-y-auto">
          {error && (
            <div className="mb-6 p-4 bg-red-50 text-red-700 rounded-lg text-sm border border-red-200">
              {error}
            </div>
          )}

          {contexts.length === 0 ? (
            <div className="text-center py-12 px-6 bg-slate-50 border border-dashed border-slate-300 rounded-xl">
              <p className="text-slate-600 mb-4">No custom context ranges defined.</p>
              <button
                onClick={addRange}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-50 font-medium transition-colors shadow-sm"
              >
                <Plus size={18} /> Add Custom Chapter Range
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {contexts.map((ctx, index) => (
                <div key={index} className="flex gap-4 p-5 bg-slate-50 rounded-xl border border-slate-200 relative group">
                  <button
                    onClick={() => removeRange(index)}
                    className="absolute top-4 right-4 text-slate-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 size={20} />
                  </button>
                  
                  <div className="flex flex-col gap-4 w-1/4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Start Page</label>
                      <input
                        type="number"
                        min={1}
                        max={totalPages || 9999}
                        value={ctx.startPage}
                        onChange={(e) => updateRange(index, "startPage", parseInt(e.target.value) || 1)}
                        className="w-full bg-white px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">End Page</label>
                      <input
                        type="number"
                        min={ctx.startPage}
                        max={totalPages || 9999}
                        value={ctx.endPage}
                        onChange={(e) => updateRange(index, "endPage", parseInt(e.target.value) || ctx.startPage)}
                        className="w-full bg-white px-3 py-2 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col flex-1">
                    <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">Context / Instructions</label>
                    <textarea
                      value={ctx.instruction}
                      onChange={(e) => updateRange(index, "instruction", e.target.value)}
                      placeholder="E.g., In this section, focus on verifying the historical dates and formatting of the timelines..."
                      className="w-full flex-1 bg-white px-4 py-3 border border-slate-300 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 resize-none"
                    />
                  </div>
                </div>
              ))}

              <button
                onClick={addRange}
                className="flex items-center gap-2 px-4 py-3 w-full justify-center bg-slate-50 border border-dashed border-slate-300 rounded-xl text-slate-600 hover:text-teal-600 hover:border-teal-400 hover:bg-teal-50 font-medium transition-all"
              >
                <Plus size={18} /> Add Another Range
              </button>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
          <button
            onClick={() => handleSubmit(true)}
            disabled={isSubmitting}
            className="flex items-center gap-2 px-6 py-2.5 text-slate-500 hover:text-slate-800 font-medium transition-colors disabled:opacity-50"
          >
            <SkipForward size={20} />
            Skip & Proceed to Analysis
          </button>
          <button
            onClick={() => handleSubmit(false)}
            disabled={isSubmitting || (contexts.length > 0 && contexts.some(c => !c.instruction.trim()))}
            className="flex items-center gap-2 px-6 py-2.5 bg-teal-600 text-white rounded-lg font-medium hover:bg-teal-700 transition-colors shadow-md shadow-teal-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? "Starting Analysis..." : "Save Context & Start Analysis"}
            <ArrowRight size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
