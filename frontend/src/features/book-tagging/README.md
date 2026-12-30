# Book Tagging Feature Module (`book-tagging`)

Self-contained NCF 2023 curriculum tagging studio + shared proofreading verification engine.

## Knowledge Base (`knowledge/`)
Official NCF 2023 JSON definitions for:
- **Core:** 12 21st Century Skills, 17 UN SDGs
- **Foundational:** Integrated Curricular Goals & Competencies (Nursery–Class 2)
- **Preparatory:** 8 subjects (Class 3–5)
- **Middle:** 8 subjects (Class 6–8)

## Shared Proofreading Integration
`server/proofreaderTaggingBridge.js` runs locally before Gemini is called in `queue.js`:
1. Maps `classLevel` + `subject` via `stageSubjectMapper.js`.
2. Lints printed tags deterministically via `printedTagLinter.js`.
3. Segments student activities and retrieves top lexical candidates via `hybridAuditEngine.js`.
4. Injects compact shortlisted candidates into the existing single per-page Gemini call (`gemini.js`), then strictly validates returned `pageTags` and `ncf_tagging` findings.
