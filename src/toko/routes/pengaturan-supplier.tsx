import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { parseDengan, teksWajib } from "../lib/validation";
import {
  aturAktifSupplier,
  daftarSupplier,
  hapusSupplier,
  tambahSupplier,
  ubahSupplier
} from "../services/referensi";
import { Layout, PesanSukses } from "../views/layout";
import { JudulPengaturan } from "../views/pengaturan";

const skemaSupplier = z.object({
  nama: teksWajib("Nama Supplier", 100),
  no_hp: z.string().trim().max(50, "No HP maksimal 50 karakter").optional(),
  catatan: z.string().trim().max(500, "Catatan maksimal 500 karakter").optional()
});

export function daftarkanPengaturanSupplier(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/pengaturan/supplier", (c) => {
    const pesan = c.req.query("pesan");
    const daftar = daftarSupplier(db);
    return c.html(
      <Layout judul="Pengaturan Supplier" aktif="pengaturan" namaPemilik={pemilikDari(c).nama}>
        <JudulPengaturan judul="Supplier" aktif="supplier">
          <PesanSukses pesan={pesan} />
          <form
            method="post"
            action="/pengaturan/supplier"
            class="card mb-5 grid gap-3 sm:grid-cols-3 sm:items-end"
          >
            <div>
              <label class="label" for="supplier-nama">
                Nama Supplier
              </label>
              <input class="input" id="supplier-nama" name="nama" type="text" required />
            </div>
            <div>
              <label class="label" for="supplier-hp">
                No HP
              </label>
              <input class="input" id="supplier-hp" name="no_hp" type="text" />
            </div>
            <div>
              <label class="label" for="supplier-catatan">
                Catatan
              </label>
              <input class="input" id="supplier-catatan" name="catatan" type="text" />
            </div>
            <div class="sm:col-span-3">
              <button class="btn-primary" type="submit">
                Tambah Supplier
              </button>
            </div>
          </form>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>No HP</th>
                  <th>Catatan</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((s) => (
                  <tr data-supplier-id={String(s.id)} data-nama={s.nama} data-aktif={String(s.aktif)}>
                    <td>
                      <form
                        method="post"
                        action={`/pengaturan/supplier/${s.id}`}
                        class="flex flex-wrap items-center gap-2"
                      >
                        <input class="input max-w-44" name="nama" type="text" value={s.nama} />
                        <input
                          class="input max-w-32"
                          name="no_hp"
                          type="text"
                          value={s.no_hp ?? ""}
                        />
                        <input
                          class="input max-w-44"
                          name="catatan"
                          type="text"
                          value={s.catatan ?? ""}
                        />
                        <button class="btn text-xs" type="submit">
                          Simpan
                        </button>
                      </form>
                    </td>
                    <td>{s.no_hp || "-"}</td>
                    <td>{s.catatan || "-"}</td>
                    <td>{s.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <div class="flex flex-wrap gap-2">
                        <form
                          method="post"
                          action={`/pengaturan/supplier/${s.id}/${s.aktif ? "nonaktifkan" : "aktifkan"}`}
                        >
                          <button class="btn text-xs" type="submit">
                            {s.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </form>
                        <form method="post" action={`/pengaturan/supplier/${s.id}/hapus`}>
                          <button class="btn-danger text-xs" type="submit">
                            Hapus
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </JudulPengaturan>
      </Layout>
    );
  });

  app.post("/pengaturan/supplier", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaSupplier, body);
    tambahSupplier(db, {
      nama: input.nama,
      no_hp: input.no_hp ? input.no_hp : null,
      catatan: input.catatan ? input.catatan : null
    });
    return c.redirect("/pengaturan/supplier?pesan=Supplier+berhasil+ditambahkan", 303);
  });

  app.post("/pengaturan/supplier/:id", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaSupplier, body);
    ubahSupplier(db, Number(c.req.param("id")), {
      nama: input.nama,
      no_hp: input.no_hp ? input.no_hp : null,
      catatan: input.catatan ? input.catatan : null
    });
    return c.redirect("/pengaturan/supplier?pesan=Supplier+berhasil+diubah", 303);
  });

  app.post("/pengaturan/supplier/:id/nonaktifkan", (c) => {
    aturAktifSupplier(db, Number(c.req.param("id")), false);
    return c.redirect("/pengaturan/supplier?pesan=Supplier+dinonaktifkan", 303);
  });

  app.post("/pengaturan/supplier/:id/aktifkan", (c) => {
    aturAktifSupplier(db, Number(c.req.param("id")), true);
    return c.redirect("/pengaturan/supplier?pesan=Supplier+diaktifkan", 303);
  });

  app.post("/pengaturan/supplier/:id/hapus", (c) => {
    hapusSupplier(db, Number(c.req.param("id")));
    return c.redirect("/pengaturan/supplier?pesan=Supplier+dihapus", 303);
  });
}
