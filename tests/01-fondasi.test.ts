import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb, migrate } from "../src/toko/db";
import { seed } from "../src/toko/seed";
import { ambil, ambilCookie, buatApp, buatPemilikDanLogin, kirimForm } from "./helpers";

describe("Fondasi aplikasi dan autentikasi Pemilik", () => {
  test("kunjungan pertama diarahkan ke setup", async () => {
    const { app } = buatApp();
    const res = await ambil(app, "/");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/setup");
  });

  test("halaman setup menampilkan formulir nama, username, password", async () => {
    const { app } = buatApp();
    const res = await ambil(app, "/setup");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('name="nama"');
    expect(html).toContain('name="username"');
    expect(html).toContain('name="password"');
  });

  test("setup menolak input kosong dengan pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const res = await kirimForm(app, "/setup", { nama: "", username: "", password: "" });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("wajib diisi");
  });

  test("setup membuat Pemilik lalu halaman setup tertutup dan diarahkan ke login", async () => {
    const { app, db } = buatApp();
    const res = await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/login");

    const row = db.query("SELECT * FROM pemilik WHERE id = 1").get() as {
      nama: string;
      password_hash: string;
    };
    expect(row.nama).toBe("Pak Budi");
    expect(row.password_hash.startsWith("$argon2id$")).toBe(true);

    const lagi = await ambil(app, "/setup");
    expect(lagi.status).toBe(303);
    expect(lagi.headers.get("location")).toBe("/login");
  });

  test("login salah menolak dengan pesan dan tidak membuat sesi", async () => {
    const { app } = buatApp();
    await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    const res = await kirimForm(app, "/login", {
      username: "pemilik",
      password: "salah"
    });
    expect(res.status).toBe(401);
    expect(await res.text()).toContain("Username atau password salah");
  });

  test("login benar membuat cookie sesi HttpOnly SameSite=Lax", async () => {
    const { app } = buatApp();
    await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    const res = await kirimForm(app, "/login", {
      username: "pemilik",
      password: "rahasia123"
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/");
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("sesi_toko=");
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
  });

  test("layout menampilkan navigasi utama dan nama Pemilik setelah login", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const res = await ambil(app, "/", cookie);
    expect(res.status).toBe(200);
    const html = await res.text();
    for (const label of [
      "Dashboard",
      "Transaksi",
      "Stok",
      "Pembelian",
      "Pelanggan",
      "Biaya",
      "Laporan",
      "Pengaturan"
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("Pak Budi");
    expect(html).toContain("/assets/app.css");
    expect(html).toContain("/assets/htmx.min.js");
  });

  test("route aplikasi mengarahkan ke login bila belum terautentikasi", async () => {
    const { app } = buatApp();
    await buatPemilikDanLogin(app);
    const res = await ambil(app, "/transaksi");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/login");
  });

  test("logout menghapus sesi dan route kembali terkunci", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const resLogout = await kirimForm(app, "/logout", {}, cookie);
    expect(resLogout.status).toBe(303);
    expect(resLogout.headers.get("location")).toBe("/login");
    const res = await ambil(app, "/", ambilCookie(resLogout));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/login");
  });

  test("database SQLite mengaktifkan foreign key dan WAL, migrasi serta seed idempoten", () => {
    const dir = mkdtempSync(join(tmpdir(), "toko-test-"));
    try {
      const path = join(dir, "toko.sqlite");
      const db = openDb(path);
      expect((db.query("PRAGMA foreign_keys").get() as { foreign_keys: number }).foreign_keys).toBe(1);
      expect(
        (db.query("PRAGMA journal_mode").get() as { journal_mode: string }).journal_mode.toLowerCase()
      ).toBe("wal");
      migrate(db);
      seed(db);
      seed(db);
      const jumlahGas = (db.query("SELECT COUNT(*) AS n FROM gas").get() as { n: number }).n;
      expect(jumlahGas).toBe(7);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("foreign key menolak referensi tidak valid", () => {
    const db = new Database(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db);
    expect(() =>
      db.run(
        "INSERT INTO ukuran_tabung (gas_id, label, satuan, urutan, aktif, created_at) VALUES (999, '5 kg', 'kg', 1, 1, '2026-01-01')"
      )
    ).toThrow();
  });
});
