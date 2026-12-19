import type { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { parseDengan } from "../lib/validation";
import {
  NAMA_COOKIE_SESI,
  ambilPemilik,
  buatPemilik,
  buatTokenSesi,
  cabutSemuaSesi,
  tokenSesiValid,
  verifikasiLogin
} from "../services/auth";
import { AuthLayout } from "../views/layout";

const skemaSetup = z.object({
  nama: z
    .string({ error: "Nama wajib diisi" })
    .trim()
    .min(1, "Nama wajib diisi")
    .max(100, "Nama maksimal 100 karakter"),
  username: z
    .string({ error: "Username wajib diisi" })
    .trim()
    .min(1, "Username wajib diisi")
    .max(50, "Username maksimal 50 karakter")
    .regex(/^\S+$/, "Username tidak boleh mengandung spasi"),
  password: z
    .string({ error: "Password wajib diisi" })
    .min(6, "Password minimal 6 karakter")
    .max(200, "Password maksimal 200 karakter")
});

const skemaLogin = z.object({
  username: z.string({ error: "Username wajib diisi" }).trim().min(1, "Username wajib diisi"),
  password: z.string({ error: "Password wajib diisi" }).min(1, "Password wajib diisi")
});

const BATAS_GAGAL_LOGIN = 5;
const JENDELA_GAGAL_LOGIN_MS = 15 * 60_000;
const DURASI_BLOKIR_LOGIN_MS = 5 * 60_000;

export function daftarkanAuth(app: Hono<any>, deps: { db: Database; secret: string }) {
  const { db, secret } = deps;
  const pembatasanLogin = { jumlah: 0, mulai: 0, blokirSampai: 0 };

  const resetJendelaLogin = (sekarang: number) => {
    if (
      (pembatasanLogin.blokirSampai && sekarang >= pembatasanLogin.blokirSampai) ||
      (pembatasanLogin.mulai && sekarang - pembatasanLogin.mulai > JENDELA_GAGAL_LOGIN_MS)
    ) {
      pembatasanLogin.jumlah = 0;
      pembatasanLogin.mulai = 0;
      pembatasanLogin.blokirSampai = 0;
    }
  };

  const halamanLoginDenganPesan = (pesan: string) => {
    return (
      <AuthLayout judul="Masuk">
        <h1 class="mb-1">Masuk</h1>
        <div class="alert my-4">{pesan}</div>
        <form method="post" action="/login" class="space-y-4">
          <div>
            <label class="label" for="username">
              Username
            </label>
            <input class="input" id="username" name="username" type="text" required />
          </div>
          <div>
            <label class="label" for="password">
              Password
            </label>
            <input class="input" id="password" name="password" type="password" required />
          </div>
          <button class="btn-primary w-full" type="submit">
            Masuk
          </button>
        </form>
      </AuthLayout>
    );
  };

  app.get("/setup", (c) => {
    if (ambilPemilik(db)) return c.redirect("/login");
    return c.html(
      <AuthLayout judul="Setup Pemilik">
        <h1 class="mb-1">Setup Pemilik</h1>
        <p class="mb-5 text-sm text-tinta/70">
          Buat akun tunggal Pemilik toko untuk mulai memakai aplikasi.
        </p>
        <form method="post" action="/setup" class="space-y-4">
          <div>
            <label class="label" for="nama">
              Nama
            </label>
            <input class="input" id="nama" name="nama" type="text" required />
          </div>
          <div>
            <label class="label" for="username">
              Username
            </label>
            <input class="input" id="username" name="username" type="text" required />
          </div>
          <div>
            <label class="label" for="password">
              Password
            </label>
            <input class="input" id="password" name="password" type="password" required />
          </div>
          <button class="btn-primary w-full" type="submit">
            Simpan Akun Pemilik
          </button>
        </form>
      </AuthLayout>
    );
  });

  app.post("/setup", async (c) => {
    if (ambilPemilik(db)) throw new AppError("Akun Pemilik sudah dibuat", 400);
    const body = await c.req.parseBody();
    const input = parseDengan(skemaSetup, body);
    await buatPemilik(db, input);
    return c.redirect("/login", 303);
  });

  app.get("/login", (c) => {
    const pemilik = ambilPemilik(db);
    if (
      pemilik &&
      tokenSesiValid(getCookie(c, NAMA_COOKIE_SESI), secret, pemilik.session_version)
    ) {
      return c.redirect("/");
    }
    const pesan = c.req.query("pesan");
    return c.html(
      <AuthLayout judul="Masuk">
        <h1 class="mb-1">Masuk</h1>
        <p class="mb-5 text-sm text-tinta/70">Masuk sebagai Pemilik toko.</p>
        {pesan ? (
          <div class="mb-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
            {pesan}
          </div>
        ) : null}
        <form method="post" action="/login" class="space-y-4">
          <div>
            <label class="label" for="username">
              Username
            </label>
            <input class="input" id="username" name="username" type="text" required />
          </div>
          <div>
            <label class="label" for="password">
              Password
            </label>
            <input class="input" id="password" name="password" type="password" required />
          </div>
          <button class="btn-primary w-full" type="submit">
            Masuk
          </button>
        </form>
      </AuthLayout>
    );
  });

  app.post("/login", async (c) => {
    const sekarang = Date.now();
    resetJendelaLogin(sekarang);
    if (pembatasanLogin.blokirSampai > sekarang) {
      const menit = Math.max(
        1,
        Math.ceil((pembatasanLogin.blokirSampai - sekarang) / 60_000)
      );
      return c.html(
        halamanLoginDenganPesan(
          `Terlalu banyak percobaan login. Coba lagi dalam ${menit} menit.`
        ),
        429
      );
    }

    const body = await c.req.parseBody();
    const input = parseDengan(skemaLogin, body);
    const pemilik = await verifikasiLogin(db, input.username, input.password);
    if (!pemilik) {
      const waktuGagal = Date.now();
      if (pembatasanLogin.mulai === 0) pembatasanLogin.mulai = waktuGagal;
      pembatasanLogin.jumlah += 1;
      if (pembatasanLogin.jumlah >= BATAS_GAGAL_LOGIN) {
        pembatasanLogin.blokirSampai = waktuGagal + DURASI_BLOKIR_LOGIN_MS;
        const menit = Math.ceil(DURASI_BLOKIR_LOGIN_MS / 60_000);
        return c.html(
          halamanLoginDenganPesan(
            `Terlalu banyak percobaan login. Coba lagi dalam ${menit} menit.`
          ),
          429
        );
      }
      return c.html(halamanLoginDenganPesan("Username atau password salah"), 401);
    }

    pembatasanLogin.jumlah = 0;
    pembatasanLogin.mulai = 0;
    pembatasanLogin.blokirSampai = 0;
    setCookie(c, NAMA_COOKIE_SESI, buatTokenSesi(secret, pemilik.session_version), {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14
    });
    return c.redirect("/", 303);
  });

  app.post("/logout", (c) => {
    cabutSemuaSesi(db);
    deleteCookie(c, NAMA_COOKIE_SESI, { path: "/" });
    return c.redirect("/login", 303);
  });
}
