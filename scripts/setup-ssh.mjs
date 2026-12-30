#!/usr/bin/env node
import { execSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const HOST = process.env.DEPLOY_HOST || "192.168.1.100";
const USER = process.env.DEPLOY_USER || "otto";

console.log("\x1b[1m\x1b[36m🔑 Proofreader SSH Key Setup for Passwordless Deploys\x1b[0m\n");

const sshDir = path.join(os.homedir(), ".ssh");
const keyPath = path.join(sshDir, "id_ed25519");
const pubKeyPath = `${keyPath}.pub`;

if (!fs.existsSync(sshDir)) {
  fs.mkdirSync(sshDir, { mode: 0o700, recursive: true });
}

if (!fs.existsSync(keyPath)) {
  console.log("Generating new SSH key (~/.ssh/id_ed25519)...");
  execSync(`ssh-keygen -t ed25519 -N "" -f "${keyPath}"`, { stdio: "inherit" });
  console.log("\x1b[32m✔ SSH key generated.\x1b[0m\n");
} else {
  console.log("\x1b[32m✔ Existing SSH key found at " + keyPath + "\x1b[0m\n");
}

console.log(`Copying public key to ${USER}@${HOST}...`);
console.log("\x1b[33m(You will be asked for Otto's password ONCE now to authorize this Mac):\x1b[0m\n");

const copyProcess = spawnSync("ssh-copy-id", ["-i", pubKeyPath, `${USER}@${HOST}`], {
  stdio: "inherit",
});

if (copyProcess.status !== 0) {
  // If ssh-copy-id is not found or fails, fallback to cat pubkey | ssh ...
  console.log("Fallback: appending public key over standard ssh...");
  const pubKey = fs.readFileSync(pubKeyPath, "utf8").trim();
  const remoteCmd = `mkdir -p ~/.ssh && chmod 700 ~/.ssh && echo "${pubKey}" >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys`;
  spawnSync("ssh", [`${USER}@${HOST}`, remoteCmd], { stdio: "inherit" });
}

console.log("\nTesting passwordless connection...");
try {
  execSync(`ssh -o BatchMode=yes -o ConnectTimeout=5 ${USER}@${HOST} "echo Connected successfully!"`, {
    stdio: "inherit",
  });
  console.log("\n\x1b[1m\x1b[32m🎉 Success! Passwordless deployment is now configured.\x1b[0m");
  console.log("You can now run \x1b[1m\x1b[33mnpm run deploy\x1b[0m at any time without entering passwords!\n");
} catch {
  console.log("\n\x1b[31m✖ Passwordless check failed. Please check credentials.\x1b[0m");
}
