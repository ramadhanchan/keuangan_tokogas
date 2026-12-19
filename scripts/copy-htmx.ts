import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const sumber = join(process.cwd(), "node_modules", "htmx.org", "dist", "htmx.min.js");
const tujuanDir = join(process.cwd(), "public");
mkdirSync(tujuanDir, { recursive: true });
copyFileSync(sumber, join(tujuanDir, "htmx.min.js"));
console.log("htmx.min.js disalin ke public/");
