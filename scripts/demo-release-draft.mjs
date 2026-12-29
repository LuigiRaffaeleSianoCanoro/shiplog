#!/usr/bin/env node
/** Local release-draft demo. Fixtures only: no Cursor, GitHub, Blob, or Neon credentials. */
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, ".data");
const keyFile = path.join(dataDir, "demo-enc");
mkdirSync(dataDir, { recursive: true });
if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString("base64"), { mode: 0o600 });
const enc = readFileSync(keyFile, "utf8").trim();
const port = process.env.PORT ?? "3000";
const dataFile = process.env.SHIPLOG_DATA_FILE ?? path.join(dataDir, "release-draft-demo.json");

const env = { ...process.env };
for (const key of [
  "VERCEL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID",
  "ORIGIN_APP_ID", "ORIGIN_APP_PRIVATE_KEY", "GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY",
  "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "CURSOR_API_KEY",
  "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "NEON_AI_GATEWAY_TOKEN",
]) delete env[key];

const child = spawn("npx", ["next", "dev", "--port", port], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...env,
    SHIPLOG_DEMO_RELEASE_DRAFT: "1",
    SHIPLOG_DATA_FILE: dataFile,
    SHIPLOG_KEY_ENC: enc,
    SHIPLOG_LLM_PROVIDER: "cursor",
    SHIPLOG_BYOK_ENABLED: "false",
  },
});

const url = `http://127.0.0.1:${port}/dashboard/demo`;
console.log(`\nRelease draft demo: ${url}\nPublic changelog: http://127.0.0.1:${port}/acme/web\n`);

child.on("exit", (code) => process.exit(code ?? 0));
