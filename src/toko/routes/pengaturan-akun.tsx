import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import type { Pemilik } from "../services/auth";
import { Layout } from "../views/layout";
import { JudulPengaturan } from "../views/pengaturan";

export function daftarkanPengaturanAkun(app: Hono<any>, _deps: { db: Database }) {
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/pengaturan/akun", (c) => {
    const pemilik = pemilikDari(c);
    return c.html(
      <Layout judul="Pengaturan Akun Pemilik" aktif="pengaturan" namaPemilik={pemilik.nama}>
        <JudulPengaturan judul="Akun Pemilik" aktif="akun">
          <div class="card max-w-md space-y-2 text-sm">
            <p>
              <span class="text-tinta/60">Nama:</span> {pemilik.nama}
            </p>
            <p>
              <span class="text-tinta/60">Username:</span> {pemilik.username}
            </p>
            <p class="text-tinta/60">
              Aplikasi memakai satu akun Pemilik. Tidak ada registrasi atau reset password.
            </p>
          </div>
        </JudulPengaturan>
      </Layout>
    );
  });
}
