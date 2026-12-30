# Proofreader Next.js

Proofreader is a chapter-aware PDF proofreading workspace for educational books with page-level visual review and annotations. It combines the Next.js review interface with MongoDB, PDF rendering, deterministic linting, cached chapter memory, Gemini analysis, queue, retry, and review workflows.

## What works

- Multipart local streaming PDF ingestion with chunk validation and atomic storage.
- MongoDB-backed books, pages, progress, failures, issues, and review decisions.
- Backend-owned page queue with pause, resume, stale-job recovery, bounded retries, and free-tier-safe default concurrency of one.
- Deterministic text checks before AI visual analysis.
- Versioned chapter indexing and cached whole-chapter context for story continuity, activities, concepts, terminology, and topic alignment without resending the full chapter for every page.
- Real progress based on saved page state—no simulated progress timer.
- PDF review canvas with evidence boxes, manual marks, keyboard navigation, accepted/dismissed decisions, and annotated PDF/CSV/JSON export.
- Optional application-wide Basic authentication for private deployments.

## Local setup

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Configure MongoDB and a Gemini API key in `.env.local`. For scanned documents, install the Tesseract executable and the trained data for your document language. Open `http://localhost:3000`.

## Production (Node Service)

Build and run as a long-lived Node service:

```bash
cd frontend
npm run build
npm start
```

## Production (Docker Compose on Local Server / Otto)

The easiest and most reliable way to deploy Proofreader to a local server (e.g. Otto server, mini-PC, or home lab) is using Docker Compose. This stack automatically provides:
- **`web`**: Next.js user interface and REST APIs (Port 3000)
- **`worker`**: Background queue worker processing PDF pages and Gemini analysis
- **`mongo`**: Self-contained MongoDB database with automatic persistence
- **`OCR`**: Pre-installed Tesseract engine inside the container for scanned books

### Quick Start

1. Copy the environment configuration:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` and set your Google Gemini API key:
   ```bash
   nano .env
   # Set GEMINI_API_KEY=your_actual_key_here
   ```
3. Build and launch all services in background:
   ```bash
   docker compose up -d --build
   ```
4. Access the web interface:
   - Directly in your browser: `http://<server-ip>/proofreader` (e.g. `http://192.168.1.100/proofreader` or `http://localhost/proofreader`)
   - Visiting `http://<server-ip>/` will automatically redirect to `http://<server-ip>/proofreader`.
   - If you set `PORT=3000` in `.env`: `http://<server-ip>:3000/proofreader`

### Useful Docker Commands

- **Check status of containers:**
  ```bash
  docker compose ps
  ```
- **View live logs:**
  ```bash
  docker compose logs -f
  # Or view worker only:
  docker compose logs -f worker
  ```
- **Restart services:**
  ```bash
  docker compose restart
  ```
- **Stop services:**
  ```bash
  docker compose down
  ```
## 1-Click Automated Production Deployment (`npm run deploy`)

Deploy all code updates from your development machine to your Otto server in a single command:

```bash
npm run deploy
```

### Setup (One-time only):
Enable passwordless SSH between your development machine and your server:
```bash
npm run deploy:setup-ssh
```

### What `npm run deploy` does:
1. **Pushes to GitHub:** Syncs your local `dev` and `main` branches to the GitHub repository.
2. **Executes on Server:** Connects to the Otto server (`192.168.1.100`), pulls latest code, and rebuilds containers (`docker compose up -d --build`).
3. **Verifies Health:** Continuously polls `/proofreader/api/health` until the application is confirmed live, displaying storage quota, MongoDB connection status, and AI model readiness.

See [the architecture notes](frontend/docs/ARCHITECTURE.md) for detailed workflow, storage mechanics, and security controls.
