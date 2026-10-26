# CLAUDE.md - Project Standards & Instructions

## Project Context
ProofDesk is a chapter-aware PDF proofreading workspace built with Next.js, MongoDB, and Gemini AI.

## Technical Standards
- **Framework**: Next.js 14+ (App Router)
- **Styling**: Tailwind CSS
- **Database**: MongoDB (Mongoose)
- **AI**: Google Gemini API
- **PDF**: PDF.js / React-PDF

## Critical Guidelines (Loaded from .claude/skills/)
All development must adhere to the following project-specific skills:

1. **Isolation Work**: NEVER modify code outside the requested feature scope without explicit safety checks. Protect existing functionality at all costs.
2. **Architecture Integrity**: Follow the established PDF processing pipeline (Frontend -> API -> Worker -> DB).
3. **Design System**: Use the design tokens and component patterns defined in `.claude/skills/design-system-skill.md`.

## Commands
- `npm run dev`: Start development server (in `frontend/`)
- `npm run build`: Build for production
- `npm run worker`: Start the background processing worker
- `npm run deploy`: Deploy to production via Docker Compose

Refer to `.claude/README.md` for detailed skill documentation.
