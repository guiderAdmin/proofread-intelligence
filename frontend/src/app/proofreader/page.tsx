import { Metadata } from "next";
import { ProofreaderFlow } from "@features/proofreader";

export const metadata: Metadata = {
  title: "Proofreading Studio | Editorial AI Studio",
  description: "Multilingual PDF Proofreading Studio with SAGE AI Assistant",
};

export default function ProofreaderRoute() {
  return (
    <main className="min-h-screen w-full flex">
      <ProofreaderFlow />
    </main>
  );
}
