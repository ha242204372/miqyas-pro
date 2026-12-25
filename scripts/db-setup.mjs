#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";
import { spawn } from "node:child_process";

dotenv.config({ path: ".env" });
dotenv.config({ path: ".env.local" });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const databaseUrl =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/miqyas_pro";

async function ensureDatabase() {
  const url = new URL(databaseUrl);
  const dbName = url.pathname.replace(/^\//, "") || "miqyas_pro";
  const adminUrl = new URL(databaseUrl);
  adminUrl.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  const exists = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [
    dbName,
  ]);
  if (exists.rowCount === 0) {
    const safeName = dbName.replace(/"/g, "");
    await admin.query(`CREATE DATABASE "${safeName}"`);
    console.log(`Created database ${dbName}`);
  }
  await admin.end();
}

async function applyMigrations(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const dir = path.join(root, "drizzle");
  const files = (await readdir(dir))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const applied = await client.query(
      "SELECT 1 FROM schema_migrations WHERE id = $1",
      [file],
    );
    if (applied.rowCount) {
      console.log(`Already applied migration ${file}`);
      continue;
    }
    const sql = await readFile(path.join(dir, file), "utf8");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`Applied migration ${file}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
}

function runSeed() {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["tsx", "src/db/seed.ts"], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
      shell: process.platform === "win32",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Seed exited with code ${code}`));
    });
  });
}

async function main() {
  console.log("Miqyas Pro database setup");
  await ensureDatabase();
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await applyMigrations(client);
  } finally {
    await client.end();
  }
  await runSeed();
  console.log("Database setup complete.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
