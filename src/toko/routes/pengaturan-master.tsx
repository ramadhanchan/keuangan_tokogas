import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { parseDengan, teksWajib, uangSchema } from "../lib/validation";
import { daftarUkuran } from "../services/katalog";
import {
  aturAktifHarga,
  aturAktifKategoriBiaya,
  aturAktifMetodeBayar,
  aturAktifSupplier,
  daftarHarga,
  daftarKategoriBiaya,
  daftarMetodeBayar,
  daftarSupplier,
  hapusKategoriBiaya,
  hapusMetodeBayar,
  hapusSupplier,
  tambahKategoriBiaya,
  tambahMetodeBayar,
  tambahSupplier,
  tetapkanHarga,
  ubahKategoriBiaya,
  ubahMetodeBayar,
  ubahNominalHarga,
  ubahSupplier
} from "../services/master";
import { labelTipeLayanan, formatRupiah } from "../lib/format";
import { Layout, PesanSukses } from "../views/layout";
import { JudulPengaturan } from "../views/pengaturan";

export function daftarkanPengaturanMaster(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  const skemaHarga = z.object({
    ukuran_tabung_id: z
      .coerce.number({ error: "Ukuran Tabung wajib dipilih" })
      .int()
      .min(1, "Ukuran Tabung wajib dipilih"),
    tipe_layanan: z.enum(["isi_ulang", "tukar_tabung", "jual_tabung"], {
      error: "Tipe layanan tidak valid"
    }),
    nominal: uangSchema("Harga", 0)
  });
  const skemaNominal = z.object({ nominal: uangSchema("Harga", 0) });
  const skemaNama = z.object({ nama: teksWajib("Nama", 100) });
  const skemaSupplier = z.object({
    nama: teksWajib("Nama Supplier", 100),
    no_hp: z.string().trim().max(50, "No HP maksimal 50 karakter").optional(),
    catatan: z.string().trim().max(500, "Catatan maksimal 500 karakter").optional()
  });

  app.get("/pengaturan/harga", (c) => {
    const pesan = c.req.query("pesan");
    const daftar = daftarHarga(db);
    const ukuranAktif = daftarUkuran(db, { aktifSaja: true });
    return c.html(
      <Layout judul="Pengaturan Harga" aktif="pengaturan" namaPemilik={pemilikDari(c).nama}>
        <JudulPengaturan judul="Harga Layanan" aktif="harga">
          <PesanSukses pesan={pesan} />
          <form
            method="post"
            action="/pengaturan/harga"
            class="card mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
          >
            <div>
              <label class="label" for="harga-ukuran">
                Ukuran Tabung
              </label>
              <select class="input" id="harga-ukuran" name="ukuran_tabung_id" required>
                {ukuranAktif.map((u) => (
                  <option value={String(u.id)}>
                    {u.gas_nama} — {u.label} ({u.satuan})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label class="label" for="harga-tipe">
                Tipe Layanan
              </label>
              <select class="input" id="harga-tipe" name="tipe_layanan">
                <option value="isi_ulang">Isi Ulang</option>
                <option value="tukar_tabung">Tukar Tabung</option>
                <option value="jual_tabung">Jual Tabung</option>
              </select>
            </div>
            <div>
              <label class="label" for="harga-nominal">
                Nominal (Rp)
              </label>
              <input class="input" id="harga-nominal" name="nominal" type="number" min="0" required />
            </div>
            <button class="btn-primary" type="submit">
              Simpan Harga
            </button>
          </form>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Gas / Ukuran</th>
                  <th>Layanan</th>
                  <th>Harga</th>
                  <th>HPP Rata-rata</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((h) => (
                  <tr
                    data-harga-id={String(h.id)}
                    data-ukuran-id={String(h.ukuran_tabung_id)}
                    data-tipe-layanan={h.tipe_layanan}
                    data-nominal={String(h.nominal)}
                    data-aktif={String(h.aktif)}
                    data-hpp={String(h.hpp_rata ?? 0)}
                  >
                    <td>
                      {h.gas_nama} — {h.ukuran_label}
                    </td>
                    <td>{labelTipeLayanan(h.tipe_layanan)}</td>
                    <td>
                      <form
                        method="post"
                        action={`/pengaturan/harga/${h.id}`}
                        class="flex flex-wrap items-center gap-2"
                      >
                        <input
                          class="input max-w-32"
                          name="nominal"
                          type="number"
                          min="0"
                          value={String(h.nominal)}
                        />
                        <button class="btn text-xs" type="submit">
                          Simpan
                        </button>
                      </form>
                      <span class="text-xs text-tinta/50">{formatRupiah(h.nominal)}</span>
                    </td>
                    <td>{formatRupiah(h.hpp_rata ?? 0)}</td>
                    <td>{h.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <form
                        method="post"
                        action={`/pengaturan/harga/${h.id}/${h.aktif ? "nonaktifkan" : "aktifkan"}`}
                      >
                        <button class="btn text-xs" type="submit">
                          {h.aktif ? "Nonaktifkan" : "Aktifkan"}
                        </button>
                      </form>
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

  app.post("/pengaturan/harga", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaHarga, body);
    tetapkanHarga(db, input);
    return c.redirect("/pengaturan/harga?pesan=Harga+berhasil+disimpan", 303);
  });

  app.post("/pengaturan/harga/:id", async (c) => {
    const body = await c.req.parseBody();
    const { nominal } = parseDengan(skemaNominal, body);
    ubahNominalHarga(db, Number(c.req.param("id")), nominal);
    return c.redirect("/pengaturan/harga?pesan=Harga+berhasil+diubah", 303);
  });

  app.post("/pengaturan/harga/:id/nonaktifkan", (c) => {
    aturAktifHarga(db, Number(c.req.param("id")), false);
    return c.redirect("/pengaturan/harga?pesan=Harga+dinonaktifkan", 303);
  });

  app.post("/pengaturan/harga/:id/aktifkan", (c) => {
    aturAktifHarga(db, Number(c.req.param("id")), true);
    return c.redirect("/pengaturan/harga?pesan=Harga+diaktifkan", 303);
  });

  app.get("/pengaturan/metode-bayar", (c) => {
    const pesan = c.req.query("pesan");
    const daftar = daftarMetodeBayar(db);
    return c.html(
      <Layout judul="Pengaturan Metode Bayar" aktif="pengaturan" namaPemilik={pemilikDari(c).nama}>
        <JudulPengaturan judul="Metode Bayar" aktif="metode-bayar">
          <PesanSukses pesan={pesan} />
          <form method="post" action="/pengaturan/metode-bayar" class="card mb-5 flex flex-wrap items-end gap-3">
            <div class="min-w-52 flex-1">
              <label class="label" for="metode-baru">
                Nama Metode Bayar
              </label>
              <input class="input" id="metode-baru" name="nama" type="text" required />
            </div>
            <button class="btn-primary" type="submit">
              Tambah Metode
            </button>
          </form>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((m) => (
                  <tr data-metode-bayar-id={String(m.id)} data-nama={m.nama} data-aktif={String(m.aktif)}>
                    <td>
                      <form
                        method="post"
                        action={`/pengaturan/metode-bayar/${m.id}`}
                        class="flex flex-wrap items-center gap-2"
                      >
                        <input class="input max-w-52" name="nama" type="text" value={m.nama} />
                        <button class="btn text-xs" type="submit">
                          Simpan
                        </button>
                      </form>
                    </td>
                    <td>{m.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <div class="flex flex-wrap gap-2">
                        <form
                          method="post"
                          action={`/pengaturan/metode-bayar/${m.id}/${m.aktif ? "nonaktifkan" : "aktifkan"}`}
                        >
                          <button class="btn text-xs" type="submit">
                            {m.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </form>
                        <form method="post" action={`/pengaturan/metode-bayar/${m.id}/hapus`}>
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

  app.post("/pengaturan/metode-bayar", async (c) => {
    const body = await c.req.parseBody();
    const { nama } = parseDengan(skemaNama, body);
    tambahMetodeBayar(db, nama);
    return c.redirect("/pengaturan/metode-bayar?pesan=Metode+Bayar+berhasil+ditambahkan", 303);
  });

  app.post("/pengaturan/metode-bayar/:id", async (c) => {
    const body = await c.req.parseBody();
    const { nama } = parseDengan(skemaNama, body);
    ubahMetodeBayar(db, Number(c.req.param("id")), nama);
    return c.redirect("/pengaturan/metode-bayar?pesan=Metode+Bayar+berhasil+diubah", 303);
  });

  app.post("/pengaturan/metode-bayar/:id/nonaktifkan", (c) => {
    aturAktifMetodeBayar(db, Number(c.req.param("id")), false);
    return c.redirect("/pengaturan/metode-bayar?pesan=Metode+Bayar+dinonaktifkan", 303);
  });

  app.post("/pengaturan/metode-bayar/:id/aktifkan", (c) => {
    aturAktifMetodeBayar(db, Number(c.req.param("id")), true);
    return c.redirect("/pengaturan/metode-bayar?pesan=Metode+Bayar+diaktifkan", 303);
  });

  app.post("/pengaturan/metode-bayar/:id/hapus", (c) => {
    hapusMetodeBayar(db, Number(c.req.param("id")));
    return c.redirect("/pengaturan/metode-bayar?pesan=Metode+Bayar+dihapus", 303);
  });

  app.get("/pengaturan/kategori-biaya", (c) => {
    const pesan = c.req.query("pesan");
    const daftar = daftarKategoriBiaya(db);
    return c.html(
      <Layout judul="Pengaturan Kategori Biaya" aktif="pengaturan" namaPemilik={pemilikDari(c).nama}>
        <JudulPengaturan judul="Kategori Biaya" aktif="kategori-biaya">
          <PesanSukses pesan={pesan} />
          <form method="post" action="/pengaturan/kategori-biaya" class="card mb-5 flex flex-wrap items-end gap-3">
            <div class="min-w-52 flex-1">
              <label class="label" for="kategori-baru">
                Nama Kategori Biaya
              </label>
              <input class="input" id="kategori-baru" name="nama" type="text" required />
            </div>
            <button class="btn-primary" type="submit">
              Tambah Kategori
            </button>
          </form>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((k) => (
                  <tr data-kategori-biaya-id={String(k.id)} data-nama={k.nama} data-aktif={String(k.aktif)}>
                    <td>
                      <form
                        method="post"
                        action={`/pengaturan/kategori-biaya/${k.id}`}
                        class="flex flex-wrap items-center gap-2"
                      >
                        <input class="input max-w-52" name="nama" type="text" value={k.nama} />
                        <button class="btn text-xs" type="submit">
                          Simpan
                        </button>
                      </form>
                    </td>
                    <td>{k.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <div class="flex flex-wrap gap-2">
                        <form
                          method="post"
                          action={`/pengaturan/kategori-biaya/${k.id}/${k.aktif ? "nonaktifkan" : "aktifkan"}`}
                        >
                          <button class="btn text-xs" type="submit">
                            {k.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </form>
                        <form method="post" action={`/pengaturan/kategori-biaya/${k.id}/hapus`}>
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

  app.post("/pengaturan/kategori-biaya", async (c) => {
    const body = await c.req.parseBody();
    const { nama } = parseDengan(skemaNama, body);
    tambahKategoriBiaya(db, nama);
    return c.redirect("/pengaturan/kategori-biaya?pesan=Kategori+Biaya+berhasil+ditambahkan", 303);
  });

  app.post("/pengaturan/kategori-biaya/:id", async (c) => {
    const body = await c.req.parseBody();
    const { nama } = parseDengan(skemaNama, body);
    ubahKategoriBiaya(db, Number(c.req.param("id")), nama);
    return c.redirect("/pengaturan/kategori-biaya?pesan=Kategori+Biaya+berhasil+diubah", 303);
  });

  app.post("/pengaturan/kategori-biaya/:id/nonaktifkan", (c) => {
    aturAktifKategoriBiaya(db, Number(c.req.param("id")), false);
    return c.redirect("/pengaturan/kategori-biaya?pesan=Kategori+Biaya+dinonaktifkan", 303);
  });

  app.post("/pengaturan/kategori-biaya/:id/aktifkan", (c) => {
    aturAktifKategoriBiaya(db, Number(c.req.param("id")), true);
    return c.redirect("/pengaturan/kategori-biaya?pesan=Kategori+Biaya+diaktifkan", 303);
  });

  app.post("/pengaturan/kategori-biaya/:id/hapus", (c) => {
    hapusKategoriBiaya(db, Number(c.req.param("id")));
    return c.redirect("/pengaturan/kategori-biaya?pesan=Kategori+Biaya+dihapus", 303);
  });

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
