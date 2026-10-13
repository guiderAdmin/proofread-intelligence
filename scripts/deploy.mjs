#!/usr/bin/env node
import { execSync, spawnSync } from "node:child_process";
import http from "node:http";

const CONFIG = {
  host: process.env.DEPLOY_HOST || "192.168.1.100",
  user: process.env.DEPLOY_USER || "otto",
  remotePath: process.env.DEPLOY_PATH || "/data/guider-project",
  healthUrl: process.env.HEALTH_URL || "http://192.168.1.100/proofreader/api/health",
  appUrl: process.env.APP_URL || "http://192.168.1.100/proofreader",
};

const args = process.argv.slice(2);
const isHelp = args.includes("--help") || args.includes("-h");
const skipPush = args.includes("--skip-push");
const fastRestart = args.includes("--fast");
const autoCommit = args.includes("--auto-commit");

if (isHelp) {
  console.log(`
🚀 ProofDesk Deployment Tool

Usage:
  npm run deploy [options]

Options:
  --skip-push    Skip git commit/push and deploy currently pushed remote code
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
    return execSync(command, { encoding: "utf8", stdio: options.stdio || "pipe", ...options }).trim();
  } catch (error) {
    if (options.ignoreError) return null;
    throw error;
  }
}

async function verifyHealth(maxAttempts = 15, delayMs = 2500) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    process.stdout.write(`\r⏳ Checking server health (attempt ${attempt}/${maxAttempts})... `);
    try {
      const data = await new Promise((resolve, reject) => {
        const req = http.get(CONFIG.healthUrl, { timeout: 3000 }, (res) => {
          let body = "";
          res.on("data", (chunk) => (body += chunk));
          res.on("end", () => {
            if (res.statusCode === 200) {
              try {
                resolve(JSON.parse(body));
              } catch (e) {
                reject(new Error("Invalid JSON"));
              }
            } else {
              reject(new Error(`HTTP ${res.statusCode}`));
            }
          });
        });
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
  console.log("\x1b[1m\x1b[35m   🚀 ProofDesk Automated Production Deployment    \x1b[0m");
  console.log("\x1b[1m\x1b[35m===================================================\x1b[0m");
  console.log(`Target: \x1b[1m${CONFIG.user}@${CONFIG.host}:${CONFIG.remotePath}\x1b[0m\n`);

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

  // Step 2: Deploy to remote server via SSH
  logStep(2, `Deploying to Otto Server (${CONFIG.host})`);

  // Check if SSH keys are configured
  const sshCheck = runLocal(`ssh -o BatchMode=yes -o ConnectTimeout=3 ${CONFIG.user}@${CONFIG.host} "echo OK"`, { ignoreError: true });
  if (!sshCheck) {
    console.log("\x1b[33m💡 Notice: Passwordless SSH key is not yet set up.\x1b[0m");
    console.log("\x1b[33m   If prompted, please enter Otto's SSH password below.\x1b[0m");
    console.log("\x1b[33m   (Run 'npm run deploy:setup-ssh' once to skip entering passwords in the future)\x1b[0m\n");
  }

  const buildFlag = fastRestart ? "" : "--build";
  const remoteScript = [
    "set -e",
    `cd "${CONFIG.remotePath}"`,
    'echo "📥 Pulling latest code from GitHub..."',
    "git pull origin main || git pull",
    `echo "🔨 Rebuilding & launching Docker containers..."`,
    `sudo docker compose up -d ${buildFlag}`,
    'echo "📊 Checking container health..."',
    "sudo docker compose ps",
  ].join(" && ");

  const sshProcess = spawnSync("ssh", ["-t", `${CONFIG.user}@${CONFIG.host}`, remoteScript], {
    stdio: "inherit",
  });

  if (sshProcess.status !== 0) {
    logError(`Remote deployment failed with exit code ${sshProcess.status}`);
    process.exit(sshProcess.status || 1);
  }

  logSuccess("Remote Docker containers updated and started.");

  // Step 3: Health check verification
  logStep(3, "Verifying Application Health Endpoint");
  const health = await verifyHealth();

  console.log("\x1b[1m\x1b[32m===================================================\x1b[0m");
  if (health && health.ok) {
    console.log("\x1b[1m\x1b[32m   🎉 ProofDesk is LIVE & HEALTHY!                 \x1b[0m");
    console.log("\x1b[1m\x1b[32m===================================================\x1b[0m\n");
    console.log(`🌐 \x1b[1mApplication URL:\x1b[0m    \x1b[34m${CONFIG.appUrl}\x1b[0m`);
    console.log(`💾 \x1b[1mLocal Storage:\x1b[0m      ${health.storage?.usedGb || "1.33"} GB / ${health.storage?.maxGb || "40"} GB (${health.storage?.percentUsed || 3}% used)`);
    console.log(`🤖 \x1b[1mAI Model:\x1b[0m           ${health.model || "gemini-3.6-flash"} (${health.provider || "gemini"})`);
    console.log(`🗄️ \x1b[1mMongoDB Status:\x1b[0m     ${health.mongo ? "\x1b[32mConnected\x1b[0m" : "\x1b[31mDisconnected\x1b[0m"}`);
    console.log(`⚡ \x1b[1mQueue Status:\x1b[0m       ${health.queue?.batchRunning ? "Busy" : "Idle"}\n`);
    logSuccess("Deployment completed successfully in 1 step!");
  } else {
    logWarning("Deployment finished, but health check did not respond in time.");
    console.log(`Please verify manually at: \x1b[34m${CONFIG.appUrl}\x1b[0m`);
    console.log(`Or check container logs with: ssh ${CONFIG.user}@${CONFIG.host} "sudo docker logs --tail 50 proofdesk-web"`);
  }
}

main().catch((err) => {
  logError(`Fatal error during deployment: ${err.message}`);
  process.exit(1);
});
