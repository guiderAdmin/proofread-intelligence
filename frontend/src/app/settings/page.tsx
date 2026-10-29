import { Metadata } from "next";
import { AppShell } from "@/components/layout/AppShell";
import { SettingsView } from "@/components/system/SettingsView";

export const metadata: Metadata = {
  title: "Settings & System Health | ProofDesk Studio",
  description: "Configure AI models, concurrency pipeline, OCR engine, and monitor system health",
};

export default function SettingsRoute() {
  return (
    <AppShell activeTab="settings" pageTitle="Settings & System Health" showBackButton={true}>
      <div className="flex-1 w-full mx-auto px-4 xl:px-6 py-6 flex flex-col overflow-y-auto custom-scrollbar relative z-10 min-h-0 min-w-0 max-w-5xl">
        <SettingsView />
      </div>
    </AppShell>
  );
}
