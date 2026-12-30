import { Metadata } from "next";
import { AppShell } from "@shared/ui/layout/AppShell";
import { BookTaggingStudio } from "@features/book-tagging";

export const metadata: Metadata = {
  title: "Book Tagging Studio | Editorial AI Studio",
  description: "NCF 2023 Curricular Goals, Competencies, 21st Century Skills, and UN SDG Tagging & Audit",
};

export default function BookTaggingRoute() {
  return (
    <AppShell activeTab="book-tagging" hideFooter={true} hideBreadcrumb={true}>
      <BookTaggingStudio embeddedInAppShell={true} />
    </AppShell>
  );
}
