import type { Database } from "bun:sqlite";
import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { join } from "node:path";
import { AppError } from "./errors";
import { NAMA_COOKIE_SESI, ambilPemilik, tokenSesiValid, type Pemilik } from "./services/auth";
import { daftarkanAuth } from "./routes/auth";
import { daftarkanPengaturan } from "./routes/pengaturan";
import { daftarkanPengaturanMaster } from "./routes/pengaturan-master";
import { daftarkanPelanggan } from "./routes/pelanggan";
import { daftarkanStok } from "./routes/stok";
import { daftarkanPembelian } from "./routes/pembelian";
import { daftarkanTransaksi } from "./routes/transaksi";
import { daftarkanBiaya } from "./routes/biaya";
import { daftarkanLaporan } from "./routes/laporan";
import { daftarkanDashboard } from "./routes/dashboard";
import { HalamanError } from "./views/layout";

export interface Deps {
  db: Database;
  secret?: string;
}

export type AppEnv = { Variables: { pemilik: Pemilik } };

export function createApp(deps: Deps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const { db } = deps;
  const secret = deps.secret ?? randomBytes(32).toString("hex");

  app.get("/assets/:file", async (c) => {
    const file = c.req.param("file");
    if (file !== "app.css" && file !== "htmx.min.js") return c.notFound();
    const berkas = Bun.file(join(process.cwd(), "public", file));
    if (!(await berkas.exists())) {
      return new Response("Aset belum dibangun. Jalankan: bun run css:build", { status: 404 });
    }
    return new Response(berkas, {
      headers: {
        "Content-Type":
          file.endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8",
        "Cache-Control": "no-cache"
      }
    });
  });

  app.use("*", async (c, next) => {
    const path = c.req.path;
    if (path.startsWith("/assets/")) return next();
    const pemilik = ambilPemilik(db);
    if (!pemilik) {
      if (path === "/setup") return next();
      return c.redirect("/setup", 303);
    }
    if (path === "/setup") {
      if (tokenSesiValid(getCookie(c, NAMA_COOKIE_SESI), secret)) return c.redirect("/");
      return c.redirect("/login", 303);
    }
    if (path === "/login") {
      if (tokenSesiValid(getCookie(c, NAMA_COOKIE_SESI), secret)) return c.redirect("/");
      return next();
    }
    if (!tokenSesiValid(getCookie(c, NAMA_COOKIE_SESI), secret)) {
      return c.redirect("/login", 303);
    }
    c.set("pemilik", pemilik);
    return next();
  });

  daftarkanAuth(app, { db, secret });
  daftarkanPengaturan(app, { db });
  daftarkanPengaturanMaster(app, { db });
  daftarkanPelanggan(app, { db });
  daftarkanStok(app, { db });
  daftarkanPembelian(app, { db });
  daftarkanTransaksi(app, { db });
  daftarkanBiaya(app, { db });
  daftarkanLaporan(app, { db });
  daftarkanDashboard(app, { db });

  app.notFound((c) => {
    const pemilik = ambilPemilik(db);
    return c.html(
      <HalamanError
        judul="Halaman tidak ditemukan"
        pesan="Halaman yang Anda buka tidak tersedia."
        kembali="/"
        namaPemilik={pemilik?.nama ?? ""}
      />,
      404
    );
  });

  app.onError((err, c) => {
    if (err instanceof AppError) {
      const pemilik = ambilPemilik(db);
      return c.html(
        <HalamanError
          pesan={err.message}
          kembali={c.req.header("referer") ?? "/"}
          namaPemilik={pemilik?.nama ?? ""}
        />,
        err.status as any
      );
    }
    console.error(err);
    const pemilik = ambilPemilik(db);
    return c.html(
      <HalamanError
        judul="Terjadi kesalahan"
        pesan="Terjadi kesalahan pada server."
        kembali="/"
        namaPemilik={pemilik?.nama ?? ""}
      />,
      500
    );
  });

  return app;
}
