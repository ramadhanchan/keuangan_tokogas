import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { parseDengan, uangSchema } from "../lib/validation";
import {
  aturAktifHarga,
  daftarHarga,
  daftarUkuran,
  tetapkanHarga,
  ubahNominalHarga
} from "../services/katalog";
import { hppSemua } from "../services/pembelian";
import { LABEL_TIPE_LAYANAN, TIPE_LAYANAN } from "../lib/domain";
import { formatRupiah, labelTipeLayanan } from "../lib/format";
import { Layout, PesanSukses } from "../views/layout";
import { JudulPengaturan } from "../views/pengaturan";

const skemaHarga = z.object({
  ukuran_tabung_id: z
    .coerce.number({ error: "Ukuran Tabung wajib dipilih" })
    .int()
    .min(1, "Ukuran Tabung wajib dipilih"),
  tipe_layanan: z.enum([...TIPE_LAYANAN], { error: "Tipe layanan tidak valid" }),
  nominal: uangSchema("Harga", 0)
});
const skemaNominal = z.object({ nominal: uangSchema("Harga", 0) });

export function daftarkanPengaturanHarga(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/pengaturan/harga", (c) => {
    const pesan = c.req.query("pesan");
    const daftar = daftarHarga(db);
    const hpp = hppSemua(db);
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
                {TIPE_LAYANAN.map((tipe) => (
                  <option value={tipe}>{LABEL_TIPE_LAYANAN[tipe]}</option>
                ))}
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
                    data-hpp={String(hpp.get(h.ukuran_tabung_id) ?? 0)}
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
                    <td>{formatRupiah(hpp.get(h.ukuran_tabung_id) ?? 0)}</td>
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
}
