import { Metadata } from "next";
import { AppShell } from "@shared/ui/layout/AppShell";
import { AnswerKeyPage } from "@features/answer-key";

export const metadata: Metadata = {
  title: "Answer Key Generator | Proofreader Studio",
  description: "Automated pedagogical exercise solver and teacher solution manual generator",
};

export default function AnswerKeyRoute() {
  return (
    <AppShell activeTab="answer-key" pageTitle="Answer Key Generator">
      <AnswerKeyPage />
    </AppShell>
  );
}
