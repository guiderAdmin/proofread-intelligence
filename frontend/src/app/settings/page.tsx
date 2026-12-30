import { Metadata } from "next";
import { AppShell } from "@shared/ui/layout/AppShell";
import { SettingsView } from "@features/settings";

export const metadata: Metadata = {
  title: "Settings & System Health | Proofreader Studio",
  description: "Configure AI models, concurrency pipeline, OCR engine, and monitor system health",
};

export default function SettingsRoute() {
  return (
    <AppShell currentTab="settings" pageTitle="Settings & System Health" showBackButton={true}>
      <SettingsView />
    </AppShell>
  );
}
