import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DB_PATH, migrate, openDb } from "./db";
import { seed } from "./seed";
import { createApp } from "./app";

function muatRahasiaSesi(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const dir = dirname(DB_PATH === ":memory:" ? join(process.cwd(), "data", "toko.sqlite") : DB_PATH);
  mkdirSync(dir, { recursive: true });
  const berkas = join(dir, "session-secret");
  if (existsSync(berkas)) {
    const isi = readFileSync(berkas, "utf8").trim();
    if (isi) return isi;
  }
  const rahasia = randomBytes(32).toString("hex");
  writeFileSync(berkas, rahasia, { mode: 0o600 });
  return rahasia;
}

const db = openDb(DB_PATH);
migrate(db);
seed(db);

const app = createApp({ db, secret: muatRahasiaSesi() });
const port = Number(process.env.PORT ?? 3000);

console.log(`Toko Gas berjalan di http://localhost:${port}`);
console.log(`Database: ${DB_PATH}`);

export default {
  port,
  fetch: app.fetch
};
