import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { parseDengan, tanggalSchema, teksOpsional, uangSchema } from "../lib/validation";
import { daftarKategoriBiaya } from "../services/referensi";
import { catatBiaya, daftarBiaya } from "../services/biaya";
import { formatRupiah, formatTanggal, tanggalHariIni, validTanggal } from "../lib/format";
import { Layout, PesanSukses } from "../views/layout";

const skemaBiaya = z.object({
  tanggal: tanggalSchema("Tanggal"),
  kategori_biaya_id: z
    .coerce.number({ error: "Kategori Biaya wajib dipilih" })
    .int()
    .min(1, "Kategori Biaya wajib dipilih"),
  nominal: uangSchema("Nominal", 1),
  catatan: teksOpsional("Catatan", 500)
});

export function daftarkanBiaya(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/biaya", (c) => {
    const pesan = c.req.query("pesan");
    const dari = c.req.query("dari") ?? "";
    const sampai = c.req.query("sampai") ?? "";
    const daftar = daftarBiaya(db, {
      dari: validTanggal(dari) ? dari : undefined,
      sampai: validTanggal(sampai) ? sampai : undefined
    });
    const kategoriAktif = daftarKategoriBiaya(db, { aktifSaja: true });
    const total = daftar.reduce((a, b) => a + b.nominal, 0);
    return c.html(
      <Layout judul="Biaya Operasional" aktif="biaya" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <div>
            <h1>Biaya Operasional</h1>
            <p class="mt-1 text-sm text-tinta/70">
              Pengeluaran toko di luar pembelian stok.
            </p>
          </div>
          <PesanSukses pesan={pesan} />

          <div class="card">
            <h2 class="mb-4">Catat Biaya Operasional</h2>
            <form
              method="post"
              action="/biaya"
              class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
            >
              <div>
                <label class="label" for="biaya-tanggal">
                  Tanggal
                </label>
                <input
                  class="input"
                  id="biaya-tanggal"
                  name="tanggal"
                  type="date"
                  value={tanggalHariIni()}
                  required
                />
              </div>
              <div>
                <label class="label" for="biaya-kategori">
                  Kategori
                </label>
                <select class="input" id="biaya-kategori" name="kategori_biaya_id" required>
                  {kategoriAktif.map((k) => (
                    <option value={String(k.id)}>{k.nama}</option>
                  ))}
                </select>
              </div>
              <div>
                <label class="label" for="biaya-nominal">
                  Nominal (Rp)
                </label>
                <input class="input" id="biaya-nominal" name="nominal" type="number" min="1" required />
              </div>
              <div>
                <label class="label" for="biaya-catatan">
                  Catatan (opsional)
                </label>
                <input class="input" id="biaya-catatan" name="catatan" type="text" />
              </div>
              <div class="sm:col-span-2 lg:col-span-4">
                <button class="btn-primary" type="submit">
                  Simpan Biaya
                </button>
              </div>
            </form>
          </div>

          <form method="get" action="/biaya" class="card flex flex-wrap items-end gap-3">
            <div>
              <label class="label" for="biaya-dari">
                Dari Tanggal
              </label>
              <input class="input" id="biaya-dari" name="dari" type="date" value={dari} />
            </div>
            <div>
              <label class="label" for="biaya-sampai">
                Sampai Tanggal
              </label>
              <input class="input" id="biaya-sampai" name="sampai" type="date" value={sampai} />
            </div>
            <button class="btn" type="submit">
              Terapkan Filter
            </button>
          </form>

          {daftar.length === 0 ? (
            <p class="text-sm text-tinta/60">Belum ada Biaya Operasional pada periode ini.</p>
          ) : (
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Kategori</th>
                    <th class="text-right">Nominal</th>
                    <th>Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {daftar.map((b) => (
                    <tr
                      data-biaya-id={String(b.id)}
                      data-kategori-biaya-id={String(b.kategori_biaya_id)}
                      data-nominal={String(b.nominal)}
                      data-tanggal={b.tanggal}
                    >
                      <td>{formatTanggal(b.tanggal)}</td>
                      <td>{b.kategori_nama}</td>
                      <td class="text-right">{formatRupiah(b.nominal)}</td>
                      <td>{b.catatan || "-"}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={2} class="font-semibold">
                      Total
                    </td>
                    <td class="text-right font-semibold">{formatRupiah(total)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Layout>
    );
  });

  app.post("/biaya", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaBiaya, body);
    catatBiaya(db, {
      tanggal: input.tanggal,
      kategori_biaya_id: input.kategori_biaya_id,
      nominal: input.nominal,
      catatan: input.catatan
    });
    return c.redirect("/biaya?pesan=Biaya+Operasional+berhasil+disimpan", 303);
  });
}
