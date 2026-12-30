# Proofreader — Agent Guide & Operational Protocol

Proofreader is an enterprise-grade, chapter-aware, multilingual PDF proofreading studio. It integrates Next.js 14+ (App Router), MongoDB (Mongoose), Google Gemini Multimodal AI (`@google/genai`), and deterministic linting engines with real-time UI state synchronization.

---

## Skills Index & On-Demand Loading Protocol

> **CRITICAL RULE FOR AGENTS**: Do NOT read all skill files into context at once. Read ONLY the specific, individual `SKILL.md` file required for your active task.

Search with `rg --hidden --follow`; read the exact linked guide only before deeper work in that specific domain:

- **Features, App & Scaffolding:**
  - [`.agents/skills/adding-a-feature/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/adding-a-feature/SKILL.md) — 4-area checklist (API, DB, UI, Agent visibility).
  - [`.agents/skills/build-an-app/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/build-an-app/SKILL.md) — Starting and scaffolding app workflows.
  - [`.agents/skills/actions/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/actions/SKILL.md) — Deterministic actions as single source of truth.
  - [`.agents/skills/delegate-to-agent/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/delegate-to-agent/SKILL.md) — Routing workflows to Agent chat / SAGE drawer.
- **Framework & Toolkit:**
  - [`.agents/skills/agent-native-docs/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/agent-native-docs/SKILL.md) — Framework documentation and search.
  - [`.agents/skills/agent-native-toolkit/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/agent-native-toolkit/SKILL.md) — Shared app chrome and workspace components.
  - [`.agents/skills/customizing-agent-native/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/customizing-agent-native/SKILL.md) — Customizing and ejecting framework internals.
- **Data, Storage & Mutations:**
  - [`.agents/skills/reliable-mutations/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/reliable-mutations/SKILL.md) — Atomic writes, verification before reporting, and decision preservation.
  - [`.agents/skills/storing-data/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/storing-data/SKILL.md) — Storing application data, SQL/state persistence, and blob separation.
- **UI, State & Sync:**
  - [`.agents/skills/context-awareness/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/context-awareness/SKILL.md) — Resolving active book, page, and issue from `<current-screen>`.
  - [`.agents/skills/frontend-design/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/frontend-design/SKILL.md) — 100–400ms UI latency budgets and layout tokens.
  - [`.agents/skills/shadcn-ui/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/shadcn-ui/SKILL.md) — Component primitives and styling guidelines.
  - [`.agents/skills/client-side-routing/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/client-side-routing/SKILL.md) — Deep-linking contracts and URL synchronization.
  - [`.agents/skills/real-time-sync/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/real-time-sync/SKILL.md) — Non-destructive polling and worker synchronization.
  - [`.agents/skills/performance/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/performance/SKILL.md) — Canvas virtualization, query shaping, and memory management.
- **Security & Sharing:**
  - [`.agents/skills/security/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/security/SKILL.md) — PDF validation, path traversal prevention, and upload bounds.
  - [`.agents/skills/secrets/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/secrets/SKILL.md) — Credential protection (`GEMINI_API_KEY`, `MONGODB_URI`).
  - [`.agents/skills/sharing/SKILL.md`](file:///Users/guider/Desktop/Proofreader%20Agent/.agents/skills/sharing/SKILL.md) — Annotated PDF streaming and editorial exports.

---

## Architecture & Data Flow

```
PDF Upload (Multipart / Stream) 
  ──> /api/upload-url (Chunk Assembly & Validation)
  ──> Page Rendering & Text Extraction (PDF.js + Unicode stream)
  ──> Background Queue Worker (frontend/src/features/proofreader/server/services/queue.js)
        ├── Deterministic Rule Engine (linter.js)
        ├── Indic & Unit Heading Rules (unit-label-checks.js)
        └── Multimodal AI Analysis (gemini.js via Google Gemini API)
  ──> Deduplication, Grounding & Spatial Refinement
  ──> MongoDB Persistence (Book, Page, SystemSetting models)
  ──> Live Studio UI (/proofreader) with optimistic updates
```

---

## Core Application Routes & Navigation

- **Studio Workspace:** `/` or `/proofreader`
  - Split-view interface: PDF viewport with bounding-box issue overlays + interactive issue inspector list + SAGE (Sovereign Agentic Guidance Engine) conversational drawer.
- **Book Tagging Studio:** `/tagging` (and persistent sidebar tab in `/`)
  - Verified NCF 2023 Curricular Goals, Competencies, 21st Century Skills, and UN SDG tagging & audit with interactive NCF Auditor chat.
- **Answer Key Studio:** `/answer-key`
  - Automated question-answer extraction, verification, and cross-chapter alignment.
- **Settings & Config:** `/settings`
  - System configuration: Gemini API keys, model tier selection (`gemini-2.5-pro`, `gemini-2.5-flash`), OCR language toggles (`hin`, `san`, `eng`), and custom editorial prompts.

### Navigation Context Contract (`<current-screen>`)
When an agent or assistant inspects the application state, the `<current-screen>` payload contains:
```json
{
  "screen": "proofreader",
  "bookId": "6732f91...",
  "pageNumber": 4,
  "activeIssueUid": "iss_a89f21",
  "stage": "review",
  "filter": { "category": "all", "severity": "all" }
}
```
**Zero-Blindness Rule:** When the user refers to *"this book"*, *"this page"*, or *"this issue"*, immediately resolve the target from `<current-screen>`. Never ask the user to re-specify IDs or page numbers that are already active in the UI state.

---

## Deterministic Actions & API Specifications

Normal application state mutations must flow through dedicated, deterministic API endpoints:

| Action | Method & Endpoint | Payload / Params | Description |
| :--- | :--- | :--- | :--- |
| `list-books` | `GET /api/books` | `?page=1&limit=20` | Returns catalog of books, processing statuses, page counts, and issue statistics. |
| `get-book` | `GET /api/books/[id]` | `?compact=true` | Returns full book details, page-level status, and issues. |
| `review-issue` | `PATCH /api/books/[id]/pages/[pageNumber]/issues/[uid]` | `{ "status": "accepted" \| "ignored" \| "fixed" \| "reopened" }` | Updates a human review decision. Preserves existing decisions across subsequent re-analyses. |
| `control-job` | `POST /api/books/[id]/pause`<br>`POST /api/books/[id]/resume` | None | Pauses or resumes background worker queue processing for a book. |
| `reanalyze-page` | `POST /api/books/[id]/pages/[pageNumber]/reanalyze` | `{ "clearManual": false }` | Re-queues a specific page for fresh deterministic + multimodal AI analysis without discarding prior human decisions. |
| `sage-chat` | `POST /api/books/[id]/chat` | `{ "query": "...", "pageNumber": 4, "context": { ... } }` | Communicates with the SAGE agent, grounded in page evidence and OCR text. |
| `book-tagging-audit` | `POST /api/tagging` | `{ "mode": "audit" \| "chat" \| "import-proofreader-book" \| "extract", ... }` | Extracts activity blocks + Tag Memory matches (`extract`), or runs NCF/CG/Skill/SDG audit & Q&A grounded in official NCF 2023 JSONs. |
| `tagging-sessions` | `GET / POST /api/tagging/sessions`<br>`GET / PUT / DELETE /api/tagging/sessions/[id]` | `{ "activityDecision": ... } \| { "activityEdit": ... }` | Manages saved tagging sessions and author approve/edit/dismiss feedback that teaches Tag Memory. |
| `tagging-memory` | `GET / POST /api/tagging/memory`<br>`PATCH / DELETE /api/tagging/memory/[id]` | `{ "stage", "subject", "competencyCode", ... }` | Lists, teaches, toggles auto-apply, and calibrates supervised Tag Memory rules shared across Book Tagging & Proofreading. |
| `tagging-activity-labels` | `GET / POST /api/tagging/activity-labels`<br>`PATCH / DELETE /api/tagging/activity-labels/[id]` | `{ "title", "labelKind", "sampleBox", "mappedBlock", ... }` | Stores supervised PDF activity boundary labels (`include_activity` / `exclude_noise`) mapped in Step 1 for automatic reuse across uploads. |
| `agent-graph` | `GET / POST /api/agent-graph` | `{ "goal": "coverage_gap_audit" \| "memory_health_audit" \| "page_quality_triage", ... }` | Executes the LangGraph workspace orchestrator and inspects persisted multi-agent decision traces (`AgentGraphRun`). |
| `tagging-knowledge` | `GET /api/tagging/knowledge` | `?stage=Middle&subject=Science` | Returns official NCF 2023 Curricular Goals, Competencies, 21st Century Skills, and SDGs. |

---

## Token Optimization: Compact Issue Protocol

Raw page payloads contain full SVG paths, coordinate transformations, and dense spatial bounding boxes. When transmitting issue data to AI agents or LLMs, agents **MUST** use the compact payload structure unless visual coordinate debugging is explicitly required:

```typescript
// Compact issue payload for agent context
interface CompactIssue {
  uid: string;            // Stable unique issue ID (e.g. "iss_4b9a1")
  pageNumber: number;     // Physical PDF page number
  category: string;       // "spelling" | "grammar" | "punctuation" | "formatting" | "heading"
  severity: "critical" | "warning" | "suggestion";
  originalText: string;   // Exact text observed on the page
  suggestion: string;     // Recommended replacement or correction
  explanation: string;    // Linguistic or formatting rationale
  status: "pending" | "accepted" | "ignored" | "fixed";
}
```
*Rule:* Strip `box`, `polygon`, `ocrCoordinates`, and `svgPath` before passing issues to conversational context to keep prompt latency under 300ms.

---

## Multilingual & Indic (Hindi / Sanskrit) Grounding Standards

Indic scripts (Devanagari) require specialized handling. Agents and models must adhere strictly to the following linguistic rules:

1. **Chhoti 'इ' Matra (`\u093F`) Invariance:**
   - In Devanagari typography, the Chhoti 'इ' matra (`ि`) visually renders to the *left* of the preceding consonant (e.g., `कि` = `क` + `ि`).
   - In Unicode storage order, the vowel sign follows the consonant (`U+0915` followed by `U+093F`).
   - **Anti-Hallucination Rule:** Never report standard Devanagari Chhoti 'इ' placement as a spelling or layout error.
2. **Samyuktakshar (Conjuncts & Ligatures):**
   - Pure consonants combined with Virama/Halant (`\u094D`) form complex ligatures (e.g., `क्ष`, `त्र`, `ज्ञ`, `श्र`, `द्ध`, `द्य`, `द्ग`, `ह्य`, `ह्न`).
   - Do not flag conjuncts as missing spaces or fragmented words.
3. **NCERT Permissible Dual Orthography:**
   - In modern Hindi editorial standards (NCERT / Central Hindi Directorate), both vowel endings and semi-vowel endings are permissible:
     - `गए` ↔ `गये`
     - `नई` ↔ `नयी`
     - `हुए` ↔ `हुये`
     - `आए` ↔ `आये`
   - Mark these as *optional suggestions* or *neutral variants*, never as *critical spelling errors*.
4. **Punctuation Disambiguation:**
   - **Visarga (`ः`, `\u0903`):** Phonetic aspiration in Sanskrit/Hindi words (e.g., `अतः`, `पुनः`, `दुःख`). Must NEVER be confused with or replaced by the Latin colon (`:`).
   - **Purna Viram (`।`, `\u0964`):** Traditional full stop. Do not replace with English period (`.`) unless in code or formula contexts.
   - **Avagraha (`ऽ`, `\u093D`):** Indicates elision of the short vowel 'अ' in Sanskrit shlokas. Must NEVER be flagged as the English letter 'S' or an apostrophe.
5. **Hybrid Verification (Zero Blindness):**
   - Never rely solely on raw OCR text for Indic verification. Always correlate the PDF's native extracted Unicode text stream with the Gemini Vision image crop before asserting a defect.

---

## Core Operational Rules

1. **UI Response Budget:**
   - Aim for optimistic UI updates within 100 ms; acknowledge user actions within 400 ms.
2. **Never Fabricate:**
   - Never report an issue as resolved, fixed, or reanalyzed without reading the updated record from MongoDB or receiving a successful API response (`200 OK`).
3. **Preserve Human Decisions:**
   - Automated re-runs or polling updates must never revert or overwrite a reviewer's explicit `accepted` or `ignored` decision.
4. **Isolated Mutations:**
   - Protect existing functionality at all times. Do not modify unaffected services, database schemas, or API routes when resolving a scoped task.
5. **Testing & Verification:**
   - Run `cd frontend && npm test -- --run` to verify that all 110 unit and integration tests pass before landing changes.

