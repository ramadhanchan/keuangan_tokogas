import { Database } from "bun:sqlite";
import type { Hono } from "hono";
import { createApp, type AppEnv } from "../src/toko/app";
import { migrate } from "../src/toko/db";
import { seed } from "../src/toko/seed";

export function buatApp(): { app: Hono<AppEnv>; db: Database } {
  const db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  migrate(db);
  seed(db);
  const app = createApp({ db });
  return { app, db };
}

export function ambilCookie(res: Response): string {
  const daftar = res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""];
  const pertama = daftar.find((x) => x && x.includes("=")) ?? "";
  return pertama.split(";")[0] ?? "";
}

export async function kirimForm(
  app: Hono<any>,
  path: string,
  data: Record<string, string | string[]>,
  cookie?: string
): Promise<Response> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) {
    if (Array.isArray(v)) {
      for (const x of v) params.append(k, x);
    } else {
      params.append(k, v);
    }
  }
  return app.request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: params.toString()
  });
}

export async function ambil(app: Hono<any>, path: string, cookie?: string): Promise<Response> {
  return app.request(path, {
    headers: cookie ? { Cookie: cookie } : undefined
  });
}

export async function buatPemilikDanLogin(
  app: Hono<any>,
  data: { nama: string; username: string; password: string } = {
    nama: "Pak Budi",
    username: "pemilik",
    password: "rahasia123"
  }
): Promise<string> {
  const resSetup = await kirimForm(app, "/setup", data);
  if (resSetup.status >= 400) {
    throw new Error(`Setup gagal: ${resSetup.status} ${await resSetup.text()}`);
  }
  const resLogin = await kirimForm(app, "/login", {
    username: data.username,
    password: data.password
  });
  if (resLogin.status >= 400) {
    throw new Error(`Login gagal: ${resLogin.status} ${await resLogin.text()}`);
  }
  return ambilCookie(resLogin);
}

export function cariIdGas(db: Database, nama: string): number {
  const row = db.query("SELECT id FROM gas WHERE nama = ?").get(nama) as { id: number } | null;
  if (!row) throw new Error(`Gas ${nama} tidak ditemukan`);
  return row.id;
}

export function cariIdMetodeBayar(db: Database, nama = "Tunai"): number {
  const row = db.query("SELECT id FROM metode_bayar WHERE nama = ?").get(nama) as {
    id: number;
  } | null;
  if (!row) throw new Error(`Metode bayar ${nama} tidak ditemukan`);
  return row.id;
}

export function cariIdKategori(db: Database, nama: string): number {
  const row = db.query("SELECT id FROM kategori_biaya WHERE nama = ?").get(nama) as {
    id: number;
  } | null;
  if (!row) throw new Error(`Kategori ${nama} tidak ditemukan`);
  return row.id;
}

export function cariIdPelangganUmum(db: Database): number {
  const row = db.query("SELECT id FROM pelanggan WHERE umum = 1").get() as {
    id: number;
  } | null;
  if (!row) throw new Error("Pelanggan Umum tidak ditemukan");
  return row.id;
}

export function cariIdDariHtml(html: string, nama: string): number {
  const m = html.match(new RegExp(`value="(\\d+)"[^>]*>${nama}<`));
  if (!m) throw new Error(`ID untuk ${nama} tidak ditemukan di HTML`);
  return Number(m[1]);
}
