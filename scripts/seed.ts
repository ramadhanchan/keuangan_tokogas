import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DB_PATH, migrate, openDb } from "../src/toko/db";
import { seed } from "../src/toko/seed";

if (DB_PATH !== ":memory:") mkdirSync(dirname(DB_PATH), { recursive: true });
const db = openDb(DB_PATH);
migrate(db);
seed(db);
console.log(`Seed selesai: ${DB_PATH}`);
db.close();
