import { DB_PATH, migrate, openDb } from "../src/toko/db";

const db = openDb(DB_PATH);
migrate(db);
console.log(`Migrasi selesai: ${DB_PATH}`);
db.close();
