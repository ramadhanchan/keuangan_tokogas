import { describe, expect, setSystemTime, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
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

function jalankanSkrip(skrip: string, dbPath: string, args: string[] = []): void {
  const hasil = Bun.spawnSync({
    cmd: ["bun", skrip, ...args],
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

    const loginBerhasil = await kirimForm(app, "/login", {
      username: "pemilik",
      password: "rahasia123"
    });
    expect(loginBerhasil.status).toBe(303);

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

  test("logout menghapus sesi, cookie lama tidak berlaku, dan bisa login lagi", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const resLogout = await kirimForm(app, "/logout", {}, cookie);
    expect(resLogout.status).toBe(303);
    expect(resLogout.headers.get("location")).toBe("/login");

    const replayCookieLama = await ambil(app, "/", cookie);
    expect(replayCookieLama.status).toBe(303);
    expect(replayCookieLama.headers.get("location")).toBe("/login");

    const res = await ambil(app, "/", ambilCookie(resLogout));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/login");

    const loginLagi = await kirimForm(app, "/login", {
      username: "pemilik",
      password: "rahasia123"
    });
    expect(loginLagi.status).toBe(303);
    const cookieBaru = ambilCookie(loginLagi);
    expect((await ambil(app, "/", cookieBaru)).status).toBe(200);
  });

  test("login diblokir sementara setelah lima percobaan gagal", async () => {
    const { app } = buatApp();
    await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    try {
      setSystemTime(new Date("2026-12-19T10:00:00.000Z"));
      for (let i = 0; i < 4; i++) {
        const res = await kirimForm(app, "/login", { username: "pemilik", password: "salah" });
        expect(res.status).toBe(401);
      }
      const kelima = await kirimForm(app, "/login", { username: "pemilik", password: "salah" });
      expect(kelima.status).toBe(429);
      expect(await kelima.text()).toContain("Terlalu banyak percobaan login");

      const saatBlokir = await kirimForm(app, "/login", {
        username: "pemilik",
        password: "rahasia123"
      });
      expect(saatBlokir.status).toBe(429);

      setSystemTime(new Date("2026-12-19T10:06:00.000Z"));
      const setelahBlokir = await kirimForm(app, "/login", {
        username: "pemilik",
        password: "rahasia123"
      });
      expect(setelahBlokir.status).toBe(303);
    } finally {
      setSystemTime();
    }
  });

  test("blokir login tidak terangkat hanya karena jendela gagal 15 menit lewat", async () => {
    const { app } = buatApp();
    await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    try {
      const awal = new Date("2026-12-19T10:00:00.000Z").getTime();
      setSystemTime(awal);
      for (let i = 0; i < 4; i++) {
        const res = await kirimForm(app, "/login", { username: "pemilik", password: "salah" });
        expect(res.status).toBe(401);
      }
      // Percobaan ke-5 masih dalam jendela 15 menit dari percobaan pertama
      setSystemTime(awal + 14 * 60_000);
      const kelima = await kirimForm(app, "/login", { username: "pemilik", password: "salah" });
      expect(kelima.status).toBe(429);

      // 16 menit setelah percobaan pertama: jendela lewat, tetapi blokir (sampai 19 menit) masih aktif
      setSystemTime(awal + 16 * 60_000);
      const masihBlokir = await kirimForm(app, "/login", {
        username: "pemilik",
        password: "rahasia123"
      });
      expect(masihBlokir.status).toBe(429);

      setSystemTime(awal + 19 * 60_000 + 1000);
      const setelahBlokir = await kirimForm(app, "/login", {
        username: "pemilik",
        password: "rahasia123"
      });
      expect(setelahBlokir.status).toBe(303);
    } finally {
      setSystemTime();
    }
  });

  test("password Pemilik tersimpan sebagai hash argon2id dan foreign key menolak referensi tidak valid", async () => {
    const db = openDb(":memory:");
    const { app } = buatApp(db);
    await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    const baris = db.query("SELECT password_hash FROM pemilik WHERE id = 1").get() as {
      password_hash: string;
    };
    expect(baris.password_hash.startsWith("$argon2id$")).toBe(true);
    expect(() =>
      db.run(
        "INSERT INTO ukuran_tabung (gas_id, label, satuan, urutan, aktif, created_at) VALUES (999, '5 kg', 'kg', 1, 1, '2026-01-01')"
      )
    ).toThrow();
    db.close();
  });

  test("openDb tidak mengubah permission direktori induk yang sudah ada", () => {
    const dir = mkdtempSync(join(tmpdir(), "toko-parent-"));
    try {
      const induk = join(dir, "induk");
      mkdirSync(induk, { mode: 0o755 });
      chmodSync(induk, 0o755);
      const db = openDb(join(induk, "toko.sqlite"));
      expect(statSync(induk).mode & 0o777).toBe(0o755);
      expect(statSync(join(induk, "toko.sqlite")).mode & 0o777).toBe(0o600);
      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("skrip migrasi dan seed idempoten, seed tahan rename, FK dan WAL aktif", async () => {
    const dir = mkdtempSync(join(tmpdir(), "toko-test-"));
    try {
      const dataDir = join(dir, "data");
      const dbPath = join(dataDir, "toko.sqlite");
      jalankanSkrip("scripts/migrate.ts", dbPath);
      jalankanSkrip("scripts/seed.ts", dbPath);
      jalankanSkrip("scripts/seed.ts", dbPath);

      expect(statSync(dataDir).mode & 0o777).toBe(0o700);
      expect(statSync(dbPath).mode & 0o777).toBe(0o600);
      for (const suffix of ["-wal", "-shm"]) {
        if (existsSync(dbPath + suffix)) {
          expect(statSync(dbPath + suffix).mode & 0o777).toBe(0o600);
        }
      }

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
      for (const suffix of ["", "-wal", "-shm"]) {
        if (existsSync(dbPath + suffix)) {
          expect(statSync(dbPath + suffix).mode & 0o777).toBe(0o600);
        }
      }

      // Backup konsisten lewat skrip dapat dibuka dan berisi data terbaru
      const targetBackup = join(dir, "backup-tujuan", "toko-backup.sqlite");
      jalankanSkrip("scripts/backup.ts", dbPath, [targetBackup]);
      expect(existsSync(targetBackup)).toBe(true);
      expect(statSync(targetBackup).mode & 0o777).toBe(0o600);
      const dbBackup = openDb(targetBackup);
      const { app: appBackup } = buatApp(dbBackup);
      const cookieBackup = await buatPemilikDanLogin(appBackup);
      const htmlBackup = await htmlHalaman(appBackup, "/pengaturan/gas", cookieBackup);
      expect(htmlBackup).toContain("Oksigen");
      expect(htmlBackup).not.toContain('data-nama="O2"');
      dbBackup.close();

      db.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("setup menolak field kepanjangan dengan pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const usernamePanjang = await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "u".repeat(60),
      password: "rahasia123"
    });
    expect(usernamePanjang.status).toBe(422);
    const teksUser = await usernamePanjang.text();
    expect(teksUser).toContain("Username maksimal 50 karakter");
    expect(teksUser).not.toContain("Too big");

    const passwordPanjang = await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "a".repeat(201)
    });
    expect(passwordPanjang.status).toBe(422);
    const teksPass = await passwordPanjang.text();
    expect(teksPass).toContain("Password maksimal 200 karakter");
    expect(teksPass).not.toContain("Too big");
  });

  test("POST lintas situs ditolak dan halaman terautentikasi memakai header keamanan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const kirim = (headers: Record<string, string> = {}) =>
      app.request("/biaya", {
        method: "POST",
        headers: {
          Cookie: cookie,
          "Content-Type": "application/x-www-form-urlencoded",
          ...headers
        },
        body: "tanggal=2026-12-19&kategori_biaya_id=1&nominal=1000"
      });

    const cross = await kirim({ Origin: "http://localhost:9999" });
    expect(cross.status).toBe(403);
    expect(await cross.text()).toContain("lintas situs");

    const sameSite = await kirim({ "Sec-Fetch-Site": "same-site" });
    expect(sameSite.status).toBe(403);

    const htmlKosong = await htmlHalaman(app, "/biaya", cookie);
    expect(tagsDenganAtribut(htmlKosong, "data-biaya-id").length).toBe(0);

    const sameOrigin = await kirim({ Origin: "http://localhost", "Sec-Fetch-Site": "same-origin" });
    expect(sameOrigin.status).toBe(303);

    const halaman = await ambil(app, "/", cookie);
    expect(halaman.headers.get("cache-control")).toBe("no-store");
    expect(halaman.headers.get("x-frame-options")).toBe("DENY");
    expect(halaman.headers.get("x-content-type-options")).toBe("nosniff");
    expect(halaman.headers.get("referrer-policy")).toBe("same-origin");
    expect(halaman.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  test("Referer tidak aman pada halaman error dinetralkan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const jahat = await app.request("/transaksi/999", {
      headers: { Cookie: cookie, Referer: "javascript:alert(1)" }
    });
    expect(jahat.status).toBe(404);
    const htmlJahat = await jahat.text();
    expect(htmlJahat).not.toContain("javascript:alert");
    expect(htmlJahat).toContain('href="/"');

    const sama = await app.request("/transaksi/999", {
      headers: { Cookie: cookie, Referer: "http://localhost/biaya?dari=2026-12-19" }
    });
    expect(await sama.text()).toContain('href="/biaya?dari=2026-12-19"');

    for (const referer of [
      "http://localhost//evil.example",
      "http://localhost/\\evil.example"
    ]) {
      const res = await app.request("/transaksi/999", {
        headers: { Cookie: cookie, Referer: referer }
      });
      const html = await res.text();
      expect(html).not.toContain("evil.example");
      expect(html).toContain('href="/"');
    }
  });
});
