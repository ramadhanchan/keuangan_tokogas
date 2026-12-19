import { DB_PATH, migrate, openDb } from "./db";
import { seed } from "./seed";
import { createApp } from "./app";

const db = openDb(DB_PATH);
migrate(db);
seed(db);

const app = createApp({ db, secret: process.env.SESSION_SECRET });
const port = Number(process.env.PORT ?? 3000);

console.log(`Toko Gas berjalan di http://localhost:${port}`);
console.log(`Database: ${DB_PATH}`);

export default {
  port,
  fetch: app.fetch
};
