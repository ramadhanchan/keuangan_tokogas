import { Database } from "bun:sqlite";
import {
  chmodSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "migrations");

export const DB_PATH = process.env.TOKO_DB_PATH ?? join(process.cwd(), "data", "toko.sqlite");

function amankanBerkas(path: string): void {
  for (const f of [path, `${path}-wal`, `${path}-shm`]) {
    try {
      if (existsSync(f)) chmodSync(f, 0o600);
    } catch {
      // abaikan bila filesystem tidak mendukung permission POSIX
    }
  }
}

export function openDb(path = DB_PATH): Database {
  if (path !== ":memory:") {
    const dir = dirname(path);
    const dirBaru = !existsSync(dir);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (dirBaru) {
      try {
        chmodSync(dir, 0o700);
      } catch {
        // abaikan bila filesystem tidak mendukung permission POSIX
      }
    }
    if (!existsSync(path)) {
      const fd = openSync(path, "a", 0o600);
      closeSync(fd);
    }
    amankanBerkas(path);
  }
  const db = new Database(path, { create: true });
  db.exec("PRAGMA foreign_keys = ON");
  if (path !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL");
    amankanBerkas(path);
  }
  return db;
}

export function migrate(db: Database): void {
  db.exec(
    "CREATE TABLE IF NOT EXISTS _migrasi (nama TEXT PRIMARY KEY, dijalankan_at TEXT NOT NULL)"
  );
  const sudah = new Set(
    (db.query("SELECT nama FROM _migrasi").all() as { nama: string }[]).map((r) => r.nama)
  );
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    if (sudah.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    const run = db.transaction(() => {
      db.exec(sql);
      db.query("INSERT INTO _migrasi (nama, dijalankan_at) VALUES (?, ?)").run(
        file,
        new Date().toISOString()
      );
    });
    run();
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
