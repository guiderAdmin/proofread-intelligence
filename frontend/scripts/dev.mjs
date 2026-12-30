import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import { spawn, execSync } from "node:child_process";
import path from "node:path";

function getLanIpv4Addresses() {
  const ifaces = os.networkInterfaces();
  const ips = [];
  for (const list of Object.values(ifaces)) {
    for (const addr of list || []) {
      if (addr.family === "IPv4" && !addr.internal) {
        ips.push(addr.address);
      }
    }
  }
  return ips;
}

function loadLocalMongoUri() {
  if (process.env.MONGODB_URI) return process.env.MONGODB_URI;
  try {
    const envPath = path.join(process.cwd(), ".env.local");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf8");
      const match = content.match(/^MONGODB_URI=(.+)$/m);
      if (match) return match[1].trim().replace(/^["']|["']$/g, "");
    }
  } catch {}
  return "mongodb://127.0.0.1:27017/proofreader";
}

function isPortOpen(host, port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (result) => {
      if (!settled) {
        settled = true;
        socket.destroy();
        resolve(result);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
    socket.connect(port, host);
  });
}

function findMongodBinary() {
  const candidates = ["/opt/homebrew/bin/mongod", "/usr/local/bin/mongod"];
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  try {
    return execSync("which mongod", { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function findMongodConfig() {
  const configs = ["/opt/homebrew/etc/mongod.conf", "/usr/local/etc/mongod.conf"];
  for (const cfg of configs) {
    if (fs.existsSync(cfg)) return cfg;
  }
  return null;
}

async function ensureLocalMongo() {
  const uri = loadLocalMongoUri();
  const match = uri.match(/^mongodb:\/\/(?:[^@]+@)?(127\.0\.0\.1|localhost)(?::(\d+))?/i);
  if (!match) return;

  const host = match[1];
  const port = Number(match[2] || 27017);

  if (await isPortOpen(host, port)) {
    console.log(`[dev] MongoDB is already running on ${host}:${port}`);
    return;
  }

  const mongodBin = findMongodBinary();
  if (!mongodBin) {
    console.warn("[dev] Warning: mongod binary not found. Please start MongoDB manually.");
    return;
  }

  const configPath = findMongodConfig();
  const args = configPath ? ["--config", configPath] : ["--port", String(port)];

  console.log(`[dev] Starting MongoDB (${mongodBin} ${args.join(" ")})...`);
  const mongoProc = spawn(mongodBin, args, {
    detached: true,
    stdio: "ignore",
  });
  mongoProc.unref();

  for (let i = 0; i < 25; i++) {
    if (await isPortOpen(host, port, 300)) {
      console.log(`[dev] MongoDB is ready on ${host}:${port}`);
      return;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  console.warn(`[dev] MongoDB did not respond on ${host}:${port} within 5s; continuing anyway.`);
}

async function main() {
  await ensureLocalMongo();

  const port = process.env.PORT || "3000";
  const lanIps = getLanIpv4Addresses();
  if (lanIps.length > 0) {
    console.log("[dev] Accessible from other systems on your network:");
    for (const ip of lanIps) {
      console.log(`      http://${ip}:${port}`);
    }
  }

  const nextBin = path.join(process.cwd(), "node_modules", ".bin", "next");
  const child = spawn(nextBin, ["dev", "-H", "0.0.0.0", "-p", port], {
    stdio: "inherit",
    env: process.env,
  });

  const forwardSignal = (signal) => {
    if (!child.killed) child.kill(signal);
  };
  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error("[dev] Failed to start:", err);
  process.exit(1);
});

