import { DB_PATH, migrate, openDb } from "../src/toko/db";
import { seed } from "../src/toko/seed";

const db = openDb(DB_PATH);
migrate(db);
seed(db);
console.log(`Seed selesai: ${DB_PATH}`);
db.close();
