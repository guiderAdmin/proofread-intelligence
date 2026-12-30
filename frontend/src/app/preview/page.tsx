import { Metadata } from "next";
import { AppShell } from "@shared/ui/layout/AppShell";
import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";

export const metadata: Metadata = {
  title: "Document Preview | Proofreader Studio",
  description: "Full document page preview and proofreading navigation",
};

export default function PreviewRoute() {
  return (
    <AppShell activeTab="proofreading" pageTitle="Document Preview" showBackButton={true}>
      <div className="flex-1 w-full mx-auto px-4 xl:px-6 py-6 flex flex-col items-center justify-center min-h-[60vh] text-center">
        <div className="p-4 bg-slate-800/60 rounded-2xl border border-slate-700/60 mb-4 text-emerald-400">
          <BookOpen className="w-10 h-10" />
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Document Preview</h2>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          Document preview is active within the Proofreader Studio workflow. Open any book in the studio workspace to browse and inspect pages interactively.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium text-sm transition-colors shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Return to Studio Workspace
        </Link>
      </div>
    </AppShell>
  );
}
