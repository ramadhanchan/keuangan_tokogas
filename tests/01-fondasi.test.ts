import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openDb } from "../src/toko/db";
import {
  ambil,
  ambilCookie,
  buatApp,
  buatPemilikDanLogin,
  cariIdGas,
  cariIdKategori,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  htmlHalaman,
  idDariTagDenganAtribut,
  kirimForm,
  tagsDenganAtribut
} from "./helpers";

function jalankanSkrip(skrip: string, dbPath: string): void {
  const hasil = Bun.spawnSync({
    cmd: ["bun", skrip],
    cwd: process.cwd(),
    env: { ...process.env, TOKO_DB_PATH: dbPath },
    stdout: "pipe",
    stderr: "pipe"
  });
  if (hasil.exitCode !== 0) {
    throw new Error(`Skrip ${skrip} gagal: ${hasil.stderr.toString()}`);
  }
}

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
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("wajib diisi");
  });

  test("setup membuat Pemilik lalu halaman setup tertutup dan diarahkan ke login", async () => {
    const { app } = buatApp();
    const res = await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/login");

    const loginSalah = await kirimForm(app, "/login", {
      username: "pemilik",
      password: "rahasia123"
    });
    expect(loginSalah.status).toBe(303);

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

  test("skrip migrasi dan seed idempoten, seed tahan rename, FK dan WAL aktif", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toko-test-"));
    try {
      const dbPath = join(dir, "toko.sqlite");
      jalankanSkrip("scripts/migrate.ts", dbPath);
      jalankanSkrip("scripts/seed.ts", dbPath);
      jalankanSkrip("scripts/seed.ts", dbPath);

      const db = openDb(dbPath);
      expect(
        (db.query("PRAGMA foreign_keys").get() as { foreign_keys: number }).foreign_keys
      ).toBe(1);
      expect(
        (db.query("PRAGMA journal_mode").get() as { journal_mode: string }).journal_mode.toLowerCase()
      ).toBe("wal");

      const { app } = buatApp(db);
      const cookie = await buatPemilikDanLogin(app);

      // Seed mentah: 7 Gas, 3 Metode Bayar, 5 Kategori Biaya, 1 Pelanggan Umum
      const htmlGas = await htmlHalaman(app, "/pengaturan/gas", cookie);
      expect(tagsDenganAtribut(htmlGas, "data-gas-id").length).toBe(7);
      const htmlMetode = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
      expect(tagsDenganAtribut(htmlMetode, "data-metode-bayar-id").length).toBe(3);
      const htmlKategori = await htmlHalaman(app, "/pengaturan/kategori-biaya", cookie);
      expect(tagsDenganAtribut(htmlKategori, "data-kategori-biaya-id").length).toBe(5);
      const htmlPelanggan = await htmlHalaman(app, "/pelanggan", cookie);
      expect(
        tagsDenganAtribut(htmlPelanggan, "data-pelanggan-id").filter(
          (tag) => tag.includes('data-umum="1"')
        ).length
      ).toBe(1);

      // Rename gas seed lalu jalankan seed lagi: gas lama tidak boleh muncul kembali
      const idO2 = await cariIdGas(app, cookie, "O2");
      const ubah = await kirimForm(app, `/pengaturan/gas/${idO2}`, { nama: "Oksigen" }, cookie);
      expect(ubah.status).toBe(303);
      jalankanSkrip("scripts/seed.ts", dbPath);
      const htmlSetelah = await htmlHalaman(app, "/pengaturan/gas", cookie);
      expect(htmlSetelah).toContain("Oksigen");
      expect(htmlSetelah).not.toContain('data-nama="O2"');
      expect(tagsDenganAtribut(htmlSetelah, "data-gas-id").length).toBe(7);

      // ID seed tetap dapat ditemukan lewat halaman
      expect(await cariIdMetodeBayar(app, cookie, "Tunai")).toBeGreaterThan(0);
      expect(await cariIdKategori(app, cookie, "Lain-lain")).toBeGreaterThan(0);
      expect(await cariIdPelangganUmum(app, cookie)).toBeGreaterThan(0);
      expect(idDariTagDenganAtribut(htmlSetelah, "data-nama", "Oksigen", "data-gas-id")).toBe(
        idO2
      );
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
