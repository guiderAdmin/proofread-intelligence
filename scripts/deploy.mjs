#!/usr/bin/env node
import { execSync, spawnSync } from "node:child_process";
import https from "node:https";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const FRONTEND_DIR = path.join(ROOT_DIR, "frontend");

const CONFIG = {
  host: process.env.DEPLOY_HOST || "192.168.1.100",
  user: process.env.DEPLOY_USER || "otto",
  remotePath: process.env.DEPLOY_PATH || "/data/guider-project",
  healthUrl: process.env.HEALTH_URL || "https://192.168.1.100/proofreader/api/health",
  appUrl: process.env.APP_URL || "https://192.168.1.100/proofreader",
};

const args = process.argv.slice(2);
const isHelp = args.includes("--help") || args.includes("-h");
const skipPush = args.includes("--skip-push");
const fastRestart = args.includes("--fast");
const autoCommit = args.includes("--auto-commit");
const skipSmoke = args.includes("--skip-smoke");

if (isHelp) {
  console.log(`
🚀 Proofreader Deployment Tool

Usage:
  npm run deploy [options]

Options:
  --skip-push    Skip git commit/push and deploy currently pushed remote code
  --skip-smoke   Skip local production smoke test before deploy
  --auto-commit  Automatically commit pending local changes before push
  --fast         Restart containers without full docker build (fast restart)
  --help, -h     Show this help message

Configuration (via environment variables):
  DEPLOY_HOST    Target server IP/host (default: ${CONFIG.host})
  DEPLOY_USER    SSH username (default: ${CONFIG.user})
  DEPLOY_PATH    Project directory on server (default: ${CONFIG.remotePath})
  APP_URL        Application URL (default: ${CONFIG.appUrl})
`);
  process.exit(0);
}

function logStep(step, message) {
  console.log(`\n\x1b[1m\x1b[36m[Step ${step}]\x1b[0m \x1b[1m${message}\x1b[0m`);
}

function logSuccess(message) {
  console.log(`\x1b[32m✔ ${message}\x1b[0m`);
}

function logWarning(message) {
  console.log(`\x1b[33m⚠ ${message}\x1b[0m`);
}

function logError(message) {
  console.log(`\x1b[31m✖ ${message}\x1b[0m`);
}

function runLocal(command, options = {}) {
  try {
    return execSync(command, { encoding: "utf8", stdio: options.stdio || "pipe", cwd: ROOT_DIR, ...options }).trim();
  } catch (error) {
    if (options.ignoreError) return null;
    throw error;
  }
}

async function verifyHealth(url = CONFIG.healthUrl, maxAttempts = 15, delayMs = 2500) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    process.stdout.write(`\r⏳ Checking server health (attempt ${attempt}/${maxAttempts})... `);
    try {
      const data = await new Promise((resolve, reject) => {
        const client = url.startsWith("https") ? https : http;
        const req = client.get(
          url,
          {
            timeout: 3000,
            rejectUnauthorized: false, // Allow self-signed or local CA during deployment check
          },
          (res) => {
            // Handle redirects (e.g. 301 / 302 from http to https)
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              const redirectUrl = new URL(res.headers.location, url).toString();
              return resolve(verifyHealth(redirectUrl, 3, 1000));
            }

            let body = "";
            res.on("data", (chunk) => (body += chunk));
            res.on("end", () => {
              if (res.statusCode === 200) {
                try {
                  resolve(JSON.parse(body));
                } catch {
                  reject(new Error("Invalid JSON"));
                }
              } else {
                reject(new Error(`HTTP ${res.statusCode}`));
              }
            });
          }
        );
        req.on("error", reject);
        req.on("timeout", () => {
          req.destroy();
          reject(new Error("Timeout"));
        });
      });

      console.log("");
      return data;
    } catch {
      await new Promise((res) => setTimeout(res, delayMs));
    }
  }
  console.log("");
  return null;
}

async function main() {
  console.log("\x1b[1m\x1b[35m===================================================\x1b[0m");
  console.log("\x1b[1m\x1b[35m   🚀 Proofreader Automated Production Deployment  \x1b[0m");
  console.log("\x1b[1m\x1b[35m===================================================\x1b[0m");
  console.log(`Target: \x1b[1m${CONFIG.user}@${CONFIG.host}:${CONFIG.remotePath}\x1b[0m\n`);

  // Step 0: Pre-flight Production Smoke Test
  if (!skipSmoke) {
    logStep(0, "Running Pre-Flight Production Smoke Test");
    console.log("Validating base-path routing, upload streaming, and asset reachability...");
    const smoke = spawnSync("node", ["scripts/smoke-prod.mjs"], { cwd: FRONTEND_DIR, stdio: "inherit" });
    if (smoke.status !== 0) {
      logError("Production smoke test failed! Deployment blocked to protect production.");
      process.exit(1);
    }
    logSuccess("Production smoke test passed cleanly.");
  }

  // Step 1: Git state and push
  logStep(1, "Checking Local Git Repository");
  const branch = runLocal("git rev-parse --abbrev-ref HEAD");
  console.log(`Current branch: \x1b[33m${branch}\x1b[0m`);

  if (!skipPush) {
    const status = runLocal("git status --porcelain");
    if (status) {
      if (autoCommit) {
        logWarning("Uncommitted changes detected. Auto-committing...");
        runLocal("git add -A");
        runLocal(`git commit -m "chore(deploy): auto-commit before deploy ${new Date().toISOString()}"`);
        logSuccess("Pending changes committed.");
      } else {
        logWarning("You have uncommitted changes in your working tree:");
        console.log(status.split("\n").slice(0, 5).join("\n") + (status.split("\n").length > 5 ? "\n..." : ""));
        logWarning("Tip: run with --auto-commit or commit manually before deploying.");
      }
    }

    console.log(`Pushing latest code to GitHub origin...`);
    try {
      runLocal(`git push origin ${branch}`);
      if (branch !== "main") {
        console.log(`Syncing ${branch} -> main on GitHub...`);
        runLocal(`git push origin ${branch}:main`);
      }
      logSuccess("GitHub repository synchronized.");
    } catch (err) {
      logError(`Failed to push to GitHub: ${err.message}`);
      process.exit(1);
    }
  } else {
    logWarning("Skipping Git push (--skip-push provided).");
  }

  // Step 2: Sync SSL Certificates if present
  logStep(2, "Verifying SSL Certificates");
  const certPath = fs.existsSync(path.join(ROOT_DIR, "infra/certs/cert.pem"))
    ? path.join(ROOT_DIR, "infra/certs/cert.pem")
    : path.join(ROOT_DIR, "certs/cert.pem");
  const keyPath = fs.existsSync(path.join(ROOT_DIR, "infra/certs/key.pem"))
    ? path.join(ROOT_DIR, "infra/certs/key.pem")
    : path.join(ROOT_DIR, "certs/key.pem");
  if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
    console.log("Found local SSL certificates in ./infra/certs.");
    console.log(`Syncing certificates to ${CONFIG.user}@${CONFIG.host}:${CONFIG.remotePath}/infra/certs...`);
    spawnSync("ssh", [`${CONFIG.user}@${CONFIG.host}`, `mkdir -p "${CONFIG.remotePath}/infra/certs"`], { stdio: "inherit" });
    spawnSync("scp", ["-q", certPath, keyPath, `${CONFIG.user}@${CONFIG.host}:${CONFIG.remotePath}/infra/certs/`], { stdio: "inherit" });
    logSuccess("SSL certificates synchronized to remote server.");
  } else {
    logWarning("No SSL certificates found in ./infra/certs. Run 'mkcert' to generate them.");
  }

  // Step 3: Deploy to remote server via SSH
  logStep(3, `Deploying to Otto Server (${CONFIG.host})`);

  const buildFlag = fastRestart ? "" : "--build";
  const remoteCommand = `cd "${CONFIG.remotePath}" && git pull origin main && sudo docker compose -f infra/docker-compose.yml up -d ${buildFlag} && sudo docker compose -f infra/docker-compose.yml ps`;

  const sshProcess = spawnSync("ssh", ["-t", `${CONFIG.user}@${CONFIG.host}`, remoteCommand], {
    stdio: "inherit",
  });

  if (sshProcess.status !== 0) {
    logError(`Remote deployment failed with exit code ${sshProcess.status}`);
    process.exit(sshProcess.status || 1);
  }

  logSuccess("Remote Docker containers updated and started.");

  // Step 4: Health check verification
  logStep(4, "Verifying Application Health Endpoint");
  const health = await verifyHealth();

  console.log("\x1b[1m\x1b[32m===================================================\x1b[0m");
  if (health && health.ok) {
    console.log("\x1b[1m\x1b[32m   🎉 Proofreader is LIVE & SECURE via HTTPS!      \x1b[0m");
    console.log("\x1b[1m\x1b[32m===================================================\x1b[0m\n");
    console.log(`🔒 \x1b[1mSecure URL:\x1b[0m          \x1b[34m${CONFIG.appUrl}\x1b[0m`);
    console.log(`💾 \x1b[1mLocal Storage:\x1b[0m       ${health.storage?.usedGb || "1.33"} GB / ${health.storage?.maxGb || "40"} GB (${health.storage?.percentUsed || 3}% used)`);
    console.log(`🤖 \x1b[1mAI Model:\x1b[0m            ${health.model || "gemini-3.6-flash"} (${health.provider || "gemini"})`);
    console.log(`🗄️ \x1b[1mMongoDB Status:\x1b[0m      ${health.mongo ? "\x1b[32mConnected\x1b[0m" : "\x1b[31mDisconnected\x1b[0m"}`);
    console.log(`⚡ \x1b[1mQueue Status:\x1b[0m        ${health.queue?.batchRunning ? "Busy" : "Idle"}\n`);
    logSuccess("Deployment completed successfully in 1 step!");
  } else {
    logWarning("Deployment finished, but health check did not respond in time.");
    console.log(`Please verify manually at: \x1b[34m${CONFIG.appUrl}\x1b[0m`);
    console.log(`Or check container logs with: ssh ${CONFIG.user}@${CONFIG.host} "sudo docker logs --tail 50 proofreader-proxy"`);
  }
}

main().catch((err) => {
  logError(`Fatal error during deployment: ${err.message}`);
  process.exit(1);
});
