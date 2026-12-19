import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DB_PATH, openDb } from "../src/toko/db";

if (!existsSync(DB_PATH)) {
  console.error(`Database tidak ditemukan: ${DB_PATH}`);
  process.exit(1);
}

const capWaktu = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+$/, "");
const tujuan =
  process.argv[2] ?? join(dirname(DB_PATH), "backup", `toko-${capWaktu}.sqlite`);

if (existsSync(tujuan)) {
  console.error(`File tujuan sudah ada: ${tujuan}`);
  process.exit(1);
}

mkdirSync(dirname(tujuan), { recursive: true, mode: 0o700 });
const db = openDb(DB_PATH);
try {
  db.query("VACUUM INTO ?").run(tujuan);
} finally {
  db.close();
}
try {
  chmodSync(tujuan, 0o600);
} catch {
  // abaikan bila filesystem tidak mendukung permission POSIX
}
console.log(`Backup selesai: ${tujuan}`);
