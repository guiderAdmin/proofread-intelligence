import { Metadata } from "next";
import { AppShell } from "@shared/ui/layout/AppShell";
import { DesktopHub } from "@shared/ui/layout/DesktopHub";

export const metadata: Metadata = {
  title: "Editorial AI Studio | Centralized Desktop",
  description: "Centralized workspace launcher for Proofreading, Book Tagging, Answer Keys, and System Settings",
};

export default function Home() {
  return (
    <AppShell activeTab="desktop" hideFooter={true} hideBreadcrumb={true}>
      <DesktopHub />
    </AppShell>
  );
}
