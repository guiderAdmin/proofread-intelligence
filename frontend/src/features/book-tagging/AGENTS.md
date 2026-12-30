# Book Tagging Studio — Agent Guide

Provides verified NCF 2023 Curricular Goals (CG), Competencies (C), 21st Century Skills, and UN SDG tagging across both the standalone studio and the automated proofreading pipeline.

- Client route: `/tagging` (also embedded as a zero-unmount sidebar tab inside `ProofreaderFlow`)
- API endpoints:
  - `POST /api/tagging` (`mode: "audit" | "chat" | "import-proofreader-book"`)
  - `GET / POST /api/tagging/sessions`
  - `GET / PUT / DELETE /api/tagging/sessions/[id]`
  - `GET /api/tagging/knowledge?stage=...&subject=...`
- Shared Proofreading Bridge: `server/proofreaderTaggingBridge.js` (called by `queue.js` inside the single-call per-page proofreading request) and `server/printedTagLinter.js` (zero-cost deterministic verification of printed CG/C/SDG tags).
- Anti-hallucination invariant: never accept a competency code outside the official NCF knowledge base or segment shortlist, never accept an ungrounded `sourceExcerpt`, and never substitute heuristic fallback tags when the model fails.
