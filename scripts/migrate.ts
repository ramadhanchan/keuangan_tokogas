import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DB_PATH, migrate, openDb } from "../src/toko/db";

if (DB_PATH !== ":memory:") mkdirSync(dirname(DB_PATH), { recursive: true });
const db = openDb(DB_PATH);
migrate(db);
console.log(`Migrasi selesai: ${DB_PATH}`);
db.close();
