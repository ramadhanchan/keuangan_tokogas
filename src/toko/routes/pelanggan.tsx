import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { parseDengan, teksWajib } from "../lib/validation";
import {
  aturAktifPelanggan,
  ambilPelanggan,
  daftarPelanggan,
  hapusPelanggan,
  tambahPelanggan,
  ubahPelanggan
} from "../services/pelanggan";
import {
  daftarTransaksiPelanggan,
  totalPiutangPelanggan
} from "../services/transaksi";
import { formatRupiah, formatTanggal } from "../lib/format";
import { Layout, PesanSukses } from "../views/layout";

const skemaPelanggan = z.object({
  nama: teksWajib("Nama Pelanggan", 100),
  no_hp: z.string().trim().max(50, "No HP maksimal 50 karakter").optional(),
  alamat: z.string().trim().max(300, "Alamat maksimal 300 karakter").optional(),
  catatan: z.string().trim().max(500, "Catatan maksimal 500 karakter").optional()
});

function bersihkanOpsional(v: string | undefined): string | null {
  return v && v.length > 0 ? v : null;
}

export function daftarkanPelanggan(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  const formPelanggan = (props: {
    aksi: string;
    judul: string;
    nilai?: { nama?: string; no_hp?: string | null; alamat?: string | null; catatan?: string | null };
  }) => (
    <form method="post" action={props.aksi} class="card max-w-xl space-y-4">
      <h2>{props.judul}</h2>
      <div>
        <label class="label" for="pelanggan-nama">
          Nama
        </label>
        <input
          class="input"
          id="pelanggan-nama"
          name="nama"
          type="text"
          value={props.nilai?.nama ?? ""}
          required
        />
      </div>
      <div>
        <label class="label" for="pelanggan-hp">
          No HP
        </label>
        <input
          class="input"
          id="pelanggan-hp"
          name="no_hp"
          type="text"
          value={props.nilai?.no_hp ?? ""}
        />
      </div>
      <div>
        <label class="label" for="pelanggan-alamat">
          Alamat
        </label>
        <input
          class="input"
          id="pelanggan-alamat"
          name="alamat"
          type="text"
          value={props.nilai?.alamat ?? ""}
        />
      </div>
      <div>
        <label class="label" for="pelanggan-catatan">
          Catatan
        </label>
        <input
          class="input"
          id="pelanggan-catatan"
          name="catatan"
          type="text"
          value={props.nilai?.catatan ?? ""}
        />
      </div>
      <div class="flex gap-2">
        <button class="btn-primary" type="submit">
          Simpan Pelanggan
        </button>
        <a class="btn" href="/pelanggan">
          Batal
        </a>
      </div>
    </form>
  );

  app.get("/pelanggan", (c) => {
    const pesan = c.req.query("pesan");
    const daftar = daftarPelanggan(db);
    return c.html(
      <Layout judul="Pelanggan" aktif="pelanggan" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1>Pelanggan</h1>
              <p class="mt-1 text-sm text-tinta/70">Daftar pelanggan toko.</p>
            </div>
            <a class="btn-primary" href="/pelanggan/baru">
              Tambah Pelanggan
            </a>
          </div>
          <PesanSukses pesan={pesan} />
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>No HP</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((p) => (
                  <tr
                    data-pelanggan-id={String(p.id)}
                    data-nama={p.nama}
                    data-umum={String(p.umum)}
                    data-aktif={String(p.aktif)}
                  >
                    <td>
                      <a href={`/pelanggan/${p.id}`} class="font-medium underline">
                        {p.nama}
                      </a>
                      {p.umum ? (
                        <span class="ml-2 rounded bg-krem px-2 py-0.5 text-xs text-tinta/70">
                          Bawaan
                        </span>
                      ) : null}
                    </td>
                    <td>{p.no_hp || "-"}</td>
                    <td>{p.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <div class="flex flex-wrap gap-2">
                        <a class="btn text-xs" href={`/pelanggan/${p.id}/ubah`}>
                          Ubah
                        </a>
                        {!p.umum ? (
                          <>
                            <form
                              method="post"
                              action={`/pelanggan/${p.id}/${p.aktif ? "nonaktifkan" : "aktifkan"}`}
                            >
                              <button class="btn text-xs" type="submit">
                                {p.aktif ? "Nonaktifkan" : "Aktifkan"}
                              </button>
                            </form>
                            <form method="post" action={`/pelanggan/${p.id}/hapus`}>
                              <button class="btn-danger text-xs" type="submit">
                                Hapus
                              </button>
                            </form>
                          </>
                        ) : (
                          <span class="text-xs text-tinta/50">Tidak dapat dihapus</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Layout>
    );
  });

  app.get("/pelanggan/baru", (c) => {
    return c.html(
      <Layout judul="Tambah Pelanggan" aktif="pelanggan" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <h1>Tambah Pelanggan</h1>
          {formPelanggan({ aksi: "/pelanggan", judul: "Data Pelanggan" })}
        </div>
      </Layout>
    );
  });

  app.post("/pelanggan", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaPelanggan, body);
    const id = tambahPelanggan(db, {
      nama: input.nama,
      no_hp: bersihkanOpsional(input.no_hp),
      alamat: bersihkanOpsional(input.alamat),
      catatan: bersihkanOpsional(input.catatan)
    });
    return c.redirect(`/pelanggan/${id}?pesan=Pelanggan+berhasil+ditambahkan`, 303);
  });

  app.get("/pelanggan/:id", (c) => {
    const pelanggan = ambilPelanggan(db, Number(c.req.param("id")));
    const pesan = c.req.query("pesan");
    const transaksi = daftarTransaksiPelanggan(db, pelanggan.id);
    const totalPiutang = totalPiutangPelanggan(db, pelanggan.id);
    return c.html(
      <Layout judul={pelanggan.nama} aktif="pelanggan" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <PesanSukses pesan={pesan} />
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1>{pelanggan.nama}</h1>
              <p class="mt-1 text-sm text-tinta/70">
                {pelanggan.umum ? "Pelanggan bawaan" : pelanggan.aktif ? "Aktif" : "Nonaktif"}
              </p>
            </div>
            <div class="flex gap-2">
              <a class="btn" href={`/pelanggan/${pelanggan.id}/ubah`}>
                Ubah
              </a>
              <a class="btn" href="/pelanggan">
                Kembali
              </a>
            </div>
          </div>
          <div class="card grid gap-2 text-sm sm:grid-cols-3">
            <p>
              <span class="text-tinta/60">No HP:</span> {pelanggan.no_hp || "-"}
            </p>
            <p>
              <span class="text-tinta/60">Alamat:</span> {pelanggan.alamat || "-"}
            </p>
            <p>
              <span class="text-tinta/60">Catatan:</span> {pelanggan.catatan || "-"}
            </p>
          </div>
          <div class="card">
            <h2>Total Piutang</h2>
            <p class="mt-2 text-2xl font-semibold">{formatRupiah(totalPiutang)}</p>
          </div>
          <div class="space-y-3">
            <h2>Transaksi</h2>
            {transaksi.length === 0 ? (
              <p class="text-sm text-tinta/60">Belum ada transaksi untuk pelanggan ini.</p>
            ) : (
              <div class="table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>Total</th>
                      <th>Dibayar</th>
                      <th>Sisa Piutang</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transaksi.map((t) => (
                      <tr
                        data-transaksi-id={String(t.id)}
                        data-status-bayar={t.status_bayar}
                        data-total={String(t.total)}
                        data-sisa={String(t.sisa)}
                      >
                        <td>
                          <a href={`/transaksi/${t.id}`} class="underline">
                            {formatTanggal(t.tanggal)}
                          </a>
                        </td>
                        <td>{formatRupiah(t.total)}</td>
                        <td>{formatRupiah(t.dibayar)}</td>
                        <td>{formatRupiah(t.sisa)}</td>
                        <td>{t.status_bayar === "lunas" ? "Lunas" : "Piutang"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Layout>
    );
  });

  app.get("/pelanggan/:id/ubah", (c) => {
    const pelanggan = ambilPelanggan(db, Number(c.req.param("id")));
    return c.html(
      <Layout judul="Ubah Pelanggan" aktif="pelanggan" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <h1>Ubah Pelanggan</h1>
          {formPelanggan({
            aksi: `/pelanggan/${pelanggan.id}`,
            judul: pelanggan.nama,
            nilai: pelanggan
          })}
        </div>
      </Layout>
    );
  });

  app.post("/pelanggan/:id", async (c) => {
    const id = Number(c.req.param("id"));
    ambilPelanggan(db, id);
    const body = await c.req.parseBody();
    const input = parseDengan(skemaPelanggan, body);
    ubahPelanggan(db, id, {
      nama: input.nama,
      no_hp: bersihkanOpsional(input.no_hp),
      alamat: bersihkanOpsional(input.alamat),
      catatan: bersihkanOpsional(input.catatan)
    });
    return c.redirect(`/pelanggan/${id}?pesan=Pelanggan+berhasil+diubah`, 303);
  });

  app.post("/pelanggan/:id/nonaktifkan", (c) => {
    aturAktifPelanggan(db, Number(c.req.param("id")), false);
    return c.redirect("/pelanggan?pesan=Pelanggan+dinonaktifkan", 303);
  });

  app.post("/pelanggan/:id/aktifkan", (c) => {
    aturAktifPelanggan(db, Number(c.req.param("id")), true);
    return c.redirect("/pelanggan?pesan=Pelanggan+diaktifkan", 303);
  });

  app.post("/pelanggan/:id/hapus", (c) => {
    hapusPelanggan(db, Number(c.req.param("id")));
    return c.redirect("/pelanggan?pesan=Pelanggan+dihapus", 303);
  });
}
