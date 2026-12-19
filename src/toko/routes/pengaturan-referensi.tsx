import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { parseDengan, teksWajib } from "../lib/validation";
import { layananNamaMaster, type LayananNamaMaster, type MasterNama } from "../services/referensi";
import { Layout, PesanSukses } from "../views/layout";
import { JudulPengaturan } from "../views/pengaturan";

const skemaNama = z.object({ nama: teksWajib("Nama", 100) });

interface KonfigurasiNamaMaster {
  path: string;
  tab: string;
  tombolTambah: string;
  inputId: string;
  atributId: string;
  layanan: LayananNamaMaster;
}

export function daftarkanPengaturanReferensi(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  const daftar: KonfigurasiNamaMaster[] = [
    {
      path: "metode-bayar",
      tab: "metode-bayar",
      tombolTambah: "Tambah Metode",
      inputId: "metode-baru",
      atributId: "data-metode-bayar-id",
      layanan: layananNamaMaster(db, "metode_bayar")
    },
    {
      path: "kategori-biaya",
      tab: "kategori-biaya",
      tombolTambah: "Tambah Kategori",
      inputId: "kategori-baru",
      atributId: "data-kategori-biaya-id",
      layanan: layananNamaMaster(db, "kategori_biaya")
    }
  ];

  for (const cfg of daftar) {
    const { path, tab, tombolTambah, inputId, atributId, layanan } = cfg;
    const atributBaris = (m: MasterNama) => ({
      [atributId]: String(m.id),
      "data-nama": m.nama,
      "data-aktif": String(m.aktif)
    });

    app.get(`/pengaturan/${path}`, (c) => {
      const pesan = c.req.query("pesan");
      const daftarBaris = layanan.daftar();
      return c.html(
        <Layout
          judul={`Pengaturan ${layanan.label}`}
          aktif="pengaturan"
          namaPemilik={pemilikDari(c).nama}
        >
          <JudulPengaturan judul={layanan.label} aktif={tab}>
            <PesanSukses pesan={pesan} />
            <form
              method="post"
              action={`/pengaturan/${path}`}
              class="card mb-5 flex flex-wrap items-end gap-3"
            >
              <div class="min-w-52 flex-1">
                <label class="label" for={inputId}>
                  Nama {layanan.label}
                </label>
                <input class="input" id={inputId} name="nama" type="text" required />
              </div>
              <button class="btn-primary" type="submit">
                {tombolTambah}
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
                  {daftarBaris.map((m) => (
                    <tr {...atributBaris(m)}>
                      <td>
                        <form
                          method="post"
                          action={`/pengaturan/${path}/${m.id}`}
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
                            action={`/pengaturan/${path}/${m.id}/${m.aktif ? "nonaktifkan" : "aktifkan"}`}
                          >
                            <button class="btn text-xs" type="submit">
                              {m.aktif ? "Nonaktifkan" : "Aktifkan"}
                            </button>
                          </form>
                          <form method="post" action={`/pengaturan/${path}/${m.id}/hapus`}>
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

    const pesanRedirect = (keterangan: string) =>
      `/pengaturan/${path}?pesan=${encodeURIComponent(`${layanan.label} ${keterangan}`)}`;

    app.post(`/pengaturan/${path}`, async (c) => {
      const body = await c.req.parseBody();
      const { nama } = parseDengan(skemaNama, body);
      layanan.tambah(nama);
      return c.redirect(pesanRedirect("berhasil ditambahkan"), 303);
    });

    app.post(`/pengaturan/${path}/:id`, async (c) => {
      const body = await c.req.parseBody();
      const { nama } = parseDengan(skemaNama, body);
      layanan.ubah(Number(c.req.param("id")), nama);
      return c.redirect(pesanRedirect("berhasil diubah"), 303);
    });

    app.post(`/pengaturan/${path}/:id/nonaktifkan`, (c) => {
      layanan.aturAktif(Number(c.req.param("id")), false);
      return c.redirect(pesanRedirect("dinonaktifkan"), 303);
    });

    app.post(`/pengaturan/${path}/:id/aktifkan`, (c) => {
      layanan.aturAktif(Number(c.req.param("id")), true);
      return c.redirect(pesanRedirect("diaktifkan"), 303);
    });

    app.post(`/pengaturan/${path}/:id/hapus`, (c) => {
      layanan.hapus(Number(c.req.param("id")));
      return c.redirect(pesanRedirect("dihapus"), 303);
    });
  }
}
