#!/usr/bin/env node
// Production smoke test. Builds the app exactly as Docker does (basePath
// /proofreader, production mode), starts it, and exercises the real HTTP paths
// the browser uses. Local `npm run dev` has no basePath, so bugs like a missing
// /proofreader prefix only appear here. `npm run deploy` refuses to ship if this fails.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "/proofreader";
const PORT = Number(process.env.SMOKE_PORT || 3197);
const BUILD_DIR = ".next-smoke";
const ORIGIN = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, NODE_ENV: "production", NEXT_PUBLIC_BASE_PATH: BASE, PROOFREADER_BUILD_DIR: BUILD_DIR,
  PROOFREADER_STORAGE_DIR: path.join(root, ".data", "smoke-uploads"), NEXT_TELEMETRY_DISABLED: "1" };

const failures = [];
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "  \x1b[32m✔\x1b[0m" : "  \x1b[31m✖\x1b[0m"} ${name}${ok ? "" : `  ${detail}`}`);
  if (!ok) failures.push(name);
};

if (!process.argv.includes("--no-build")) {
  console.log(`Building production bundle with basePath ${BASE}...`);
  const build = spawnSync("npx", ["next", "build"], { cwd: root, env, stdio: ["ignore", "inherit", "inherit"] });
  if (build.status !== 0) { console.error("Build failed"); process.exit(1); }
}

const server = spawn("npx", ["next", "start", "-p", String(PORT)], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
let serverLog = "";
server.stdout.on("data", (d) => { serverLog += d; });
server.stderr.on("data", (d) => { serverLog += d; });
const stop = () => { try { process.kill(-server.pid, "SIGTERM"); } catch {} };
process.on("exit", stop);

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { await fetch(`${ORIGIN}${BASE}`); return; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  throw new Error(`Server did not start:\n${serverLog}`);
}

const post = (p, body, headers = {}) => fetch(`${ORIGIN}${p}`, { method: "POST", body, headers: { origin: ORIGIN, ...headers } });

try {
  await waitForServer();
  console.log("Running production checks:");

  const home = await fetch(`${ORIGIN}${BASE}`);
  const html = await home.text();
  check("app loads under basePath", home.status === 200, `HTTP ${home.status}`);
  const assets = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
  const unprefixed = assets.filter((a) => !a.startsWith(`${BASE}/`));
  check("every page asset uses basePath", unprefixed.length === 0, unprefixed.join(", "));
  for (const asset of assets.filter((a) => a.includes("/_next/static/")).slice(0, 5)) {
    const r = await fetch(`${ORIGIN}${asset}`);
    check(`asset reachable ${asset.slice(0, 60)}`, r.ok, `HTTP ${r.status}`);
  }

  const worker = await fetch(`${ORIGIN}${BASE}/pdf.worker.min.js`);
  check("pdf.js worker reachable", worker.ok, `HTTP ${worker.status}`);

  // Full chunked upload flow, exactly as ProofreaderFlow.tsx performs it.
  const pdf = Buffer.from("%PDF-1.4\n% proofreader smoke test\n");
  const ticketRes = await post(`${BASE}/api/upload-url`,
    JSON.stringify({ filename: "smoke.pdf", contentType: "application/pdf", fileSize: pdf.length, baseId: "smoke", partIndex: 0 }),
    { "Content-Type": "application/json" });
  const ticket = await ticketRes.json().catch(() => ({}));
  check("upload ticket issued", ticketRes.ok, `HTTP ${ticketRes.status} ${JSON.stringify(ticket)}`);
  check("upload ticket URL includes basePath", ticket.uploadUrl === `${BASE}/api/upload-local`, `got ${ticket.uploadUrl}`);

  const form = new FormData();
  form.append("file", new Blob([pdf], { type: "application/pdf" }), "smoke.pdf");
  form.append("public_id", ticket.publicId || "");
  const up = await post(`${BASE}/api/upload-local`, form);
  check("chunk upload accepted", up.ok, `HTTP ${up.status} ${(await up.text()).slice(0, 200)}`);
  const stored = ticket.publicId && fs.existsSync(path.join(env.PROOFREADER_STORAGE_DIR, ticket.publicId));
  check("chunk written to storage", Boolean(stored));

  const badForm = new FormData();
  badForm.append("file", new Blob([pdf]), "x.pdf");
  badForm.append("public_id", "../../etc/passwd");
  const bad = await post(`${BASE}/api/upload-local`, badForm);
  check("path traversal rejected", bad.status === 400, `HTTP ${bad.status}`);

  // Test local-image route with a real stored image
  fs.writeFileSync(path.join(env.PROOFREADER_STORAGE_DIR, "smoke.jpg"), Buffer.from("fake-jpeg"));
  const imgRes = await fetch(`${ORIGIN}${BASE}/api/local-image?id=smoke.jpg`);
  check("local-image serves stored images", imgRes.status === 200 && imgRes.headers.get("content-type") === "image/jpeg", `HTTP ${imgRes.status}`);

  // Test job endpoint route mapping (missing id returns 400 from route handler, not HTML 404)
  const jobRes = await fetch(`${ORIGIN}${BASE}/api/job`);
  check("job route mapped", jobRes.status === 400, `HTTP ${jobRes.status}`);

  // Every API route the client calls must exist under basePath (must never return unmapped HTML 404)
  for (const route of ["/api/books", "/api/health", "/api/worker"]) {
    const r = await fetch(`${ORIGIN}${BASE}${route}`);
    const isHtml404 = r.status === 404 && (r.headers.get("content-type") || "").includes("text/html");
    check(`route mapped ${route}`, !isHtml404, `got unmapped 404 HTML`);
  }
} catch (error) {
  failures.push(String(error?.message || error));
  console.error(error);
} finally {
  stop();
  fs.rmSync(env.PROOFREADER_STORAGE_DIR, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\n\x1b[31mProduction smoke test FAILED (${failures.length}). Do not deploy.\x1b[0m`);
  process.exit(1);
}
console.log("\n\x1b[32mProduction smoke test passed.\x1b[0m");
process.exit(0);
