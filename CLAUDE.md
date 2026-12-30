# CLAUDE.md - Project Standards & Instructions

> **Unified Agent Protocol**: The master specification is in [AGENTS.md](file:///Users/guider/Desktop/Proofreader%20Agent/AGENTS.md).
> **On-Demand Skills Rule**: Do NOT read all skill files at once. Only read the specific individual `.agents/skills/<name>/SKILL.md` required for the active task.

## Technical Standards
- **Framework**: Next.js 14+ (App Router)
- **Styling**: Tailwind CSS
- **Database**: MongoDB (Mongoose)
- **AI**: Google Gemini API (`@google/genai`)
- **PDF**: PDF.js / React-PDF

## Skills Directory (`.agents/skills/` and `.claude/skills/`)
The project contains the exact 18 Agent-Native skills:
- `actions`, `adding-a-feature`, `agent-native-docs`, `agent-native-toolkit`, `build-an-app`, `client-side-routing`
- `context-awareness`, `customizing-agent-native`, `delegate-to-agent`, `frontend-design`, `performance`, `real-time-sync`
- `reliable-mutations`, `secrets`, `security`, `shadcn-ui`, `sharing`, `storing-data`

## Commands
- `npm run dev`: Start development server (in `frontend/` or root)
- `npm test`: Run the full 110-test unit and integration suite
- `npm run build`: Build for production
- `npm run worker`: Start the background processing worker
- `npm run deploy`: Deploy to production via Docker Compose
