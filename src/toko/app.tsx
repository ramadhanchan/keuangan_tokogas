import type { Database } from "bun:sqlite";
import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { join } from "node:path";
import { AppError } from "./errors";
import { NAMA_COOKIE_SESI, ambilPemilik, tokenSesiValid, type Pemilik } from "./services/auth";
import { daftarkanAuth } from "./routes/auth";
import { daftarkanPengaturan } from "./routes/pengaturan";
import { daftarkanPengaturanHarga } from "./routes/pengaturan-harga";
import { daftarkanPengaturanReferensi } from "./routes/pengaturan-referensi";
import { daftarkanPengaturanSupplier } from "./routes/pengaturan-supplier";
import { daftarkanPengaturanAkun } from "./routes/pengaturan-akun";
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

function pathKembali(referer: string | undefined, requestUrl: string): string {
  if (!referer) return "/";
  try {
    const tujuan = new URL(referer);
    const permintaan = new URL(requestUrl);
    if (
      (tujuan.protocol !== "http:" && tujuan.protocol !== "https:") ||
      tujuan.host !== permintaan.host
    ) {
      return "/";
    }
    const path = `${tujuan.pathname}${tujuan.search}`;
    if (path.startsWith("//") || path.includes("\\")) return "/";
    return path;
  } catch {
    return "/";
  }
}

export function createApp(deps: Deps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const { db } = deps;
  const secret = deps.secret ?? randomBytes(32).toString("hex");

  app.use("*", async (c, next) => {
    await next();
    const headers = c.res.headers;
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    headers.set("Referrer-Policy", "same-origin");
    headers.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'"
    );
    if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
  });

  app.use("*", async (c, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      const fetchSite = c.req.header("sec-fetch-site");
      if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
        return c.html(
          <HalamanError
            judul="Permintaan ditolak"
            pesan="Permintaan lintas situs ditolak."
            kembali="/"
            namaPemilik=""
          />,
          403
        );
      }
      const origin = c.req.header("origin");
      if (origin) {
        let cocok = false;
        try {
          const asal = new URL(origin);
          const permintaan = new URL(c.req.url);
          cocok =
            (asal.protocol === "http:" || asal.protocol === "https:") &&
            asal.host === permintaan.host;
        } catch {
          cocok = false;
        }
        if (!cocok) {
          return c.html(
            <HalamanError
              judul="Permintaan ditolak"
              pesan="Permintaan lintas situs ditolak."
              kembali="/"
              namaPemilik=""
            />,
            403
          );
        }
      }
    }
    return next();
  });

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
      if (tokenSesiValid(getCookie(c, NAMA_COOKIE_SESI), secret, pemilik.session_version)) {
        return c.redirect("/");
      }
      return c.redirect("/login", 303);
    }
    if (path === "/login") {
      if (tokenSesiValid(getCookie(c, NAMA_COOKIE_SESI), secret, pemilik.session_version)) {
        return c.redirect("/");
      }
      return next();
    }
    if (!tokenSesiValid(getCookie(c, NAMA_COOKIE_SESI), secret, pemilik.session_version)) {
      return c.redirect("/login", 303);
    }
    c.set("pemilik", pemilik);
    return next();
  });

  daftarkanAuth(app, { db, secret });
  daftarkanPengaturan(app, { db });
  daftarkanPengaturanHarga(app, { db });
  daftarkanPengaturanReferensi(app, { db });
  daftarkanPengaturanSupplier(app, { db });
  daftarkanPengaturanAkun(app, { db });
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
          kembali={pathKembali(c.req.header("referer"), c.req.url)}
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
