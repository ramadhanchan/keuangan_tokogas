import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { bulatSchema, parseDengan, tanggalSchema, teksWajib } from "../lib/validation";
import { daftarUkuran } from "../services/katalog";
import { daftarPergerakan, daftarSaldo, sesuaikanStok } from "../services/stok";
import {
  formatTanggal,
  labelSumber,
  tanggalHariIni,
  validTanggal
} from "../lib/format";
import { Layout, PesanSukses } from "../views/layout";

const skemaPenyesuaian = z.object({
  tanggal: tanggalSchema("Tanggal"),
  ukuran_tabung_id: z
    .coerce.number({ error: "Ukuran Tabung wajib dipilih" })
    .int()
    .min(1, "Ukuran Tabung wajib dipilih"),
  delta_isi: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s && s.length > 0 ? s : "0"))
    .pipe(bulatSchema("Delta Stok Isi")),
  delta_kosong: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s && s.length > 0 ? s : "0"))
    .pipe(bulatSchema("Delta Stok Kosong")),
  alasan: teksWajib("Alasan", 300),
  catatan: z.string().trim().max(500, "Catatan maksimal 500 karakter").optional()
});

function formatDelta(n: number): string {
  if (n === 0) return "0";
  return n > 0 ? `+${n}` : String(n);
}

export function daftarkanStok(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/stok", (c) => {
    const pesan = c.req.query("pesan");
    const dari = c.req.query("dari") ?? "";
    const sampai = c.req.query("sampai") ?? "";
    const ukuranParam = c.req.query("ukuran_tabung_id") ?? "";
    const ukuranId = /^\d+$/.test(ukuranParam) ? Number(ukuranParam) : undefined;
    const daftar = daftarSaldo(db);
    const semuaUkuran = daftarUkuran(db);
    const ukuranAktif = daftarUkuran(db, { aktifSaja: true });
    const pergerakan = daftarPergerakan(db, {
      dari: validTanggal(dari) ? dari : undefined,
      sampai: validTanggal(sampai) ? sampai : undefined,
      ukuranId
    });
    return c.html(
      <Layout judul="Stok" aktif="stok" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-6">
          <div>
            <h1>Stok</h1>
            <p class="mt-1 text-sm text-tinta/70">
              Saldo Stok Isi dan Stok Kosong per Gas dan Ukuran Tabung.
            </p>
          </div>
          <PesanSukses pesan={pesan} />

          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Gas</th>
                  <th>Ukuran Tabung</th>
                  <th class="text-right">Stok Isi</th>
                  <th class="text-right">Stok Kosong</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((s) => (
                  <tr
                    data-stok-ukuran-id={String(s.ukuran_tabung_id)}
                    data-qty-isi={String(s.qty_isi)}
                    data-qty-kosong={String(s.qty_kosong)}
                  >
                    <td>{s.gas_nama}</td>
                    <td>
                      {s.ukuran_label} ({s.satuan})
                    </td>
                    <td class="text-right font-medium">{s.qty_isi}</td>
                    <td class="text-right font-medium">{s.qty_kosong}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div class="card">
            <h2 class="mb-4">Penyesuaian Stok</h2>
            <form
              method="post"
              action="/stok/penyesuaian"
              class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:items-end"
            >
              <div>
                <label class="label" for="sesuaikan-tanggal">
                  Tanggal
                </label>
                <input
                  class="input"
                  id="sesuaikan-tanggal"
                  name="tanggal"
                  type="date"
                  value={tanggalHariIni()}
                  required
                />
              </div>
              <div>
                <label class="label" for="sesuaikan-ukuran">
                  Ukuran Tabung
                </label>
                <select class="input" id="sesuaikan-ukuran" name="ukuran_tabung_id" required>
                  {ukuranAktif.map((u) => (
                    <option value={String(u.id)}>
                      {u.gas_nama} — {u.label} ({u.satuan})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label class="label" for="sesuaikan-isi">
                  Delta Stok Isi
                </label>
                <input
                  class="input"
                  id="sesuaikan-isi"
                  name="delta_isi"
                  type="number"
                  value="0"
                />
              </div>
              <div>
                <label class="label" for="sesuaikan-kosong">
                  Delta Stok Kosong
                </label>
                <input
                  class="input"
                  id="sesuaikan-kosong"
                  name="delta_kosong"
                  type="number"
                  value="0"
                />
              </div>
              <div>
                <label class="label" for="sesuaikan-alasan">
                  Alasan
                </label>
                <input class="input" id="sesuaikan-alasan" name="alasan" type="text" required />
              </div>
              <div>
                <label class="label" for="sesuaikan-catatan">
                  Catatan (opsional)
                </label>
                <input class="input" id="sesuaikan-catatan" name="catatan" type="text" />
              </div>
              <div class="sm:col-span-2 lg:col-span-3">
                <button class="btn-primary" type="submit">
                  Simpan Penyesuaian
                </button>
              </div>
            </form>
          </div>

          <div class="space-y-3">
            <h2>Riwayat Pergerakan Stok</h2>
            <form method="get" action="/stok" class="card flex flex-wrap items-end gap-3">
              <div>
                <label class="label" for="filter-dari">
                  Dari Tanggal
                </label>
                <input class="input" id="filter-dari" name="dari" type="date" value={dari} />
              </div>
              <div>
                <label class="label" for="filter-sampai">
                  Sampai Tanggal
                </label>
                <input class="input" id="filter-sampai" name="sampai" type="date" value={sampai} />
              </div>
              <div>
                <label class="label" for="filter-ukuran">
                  Ukuran Tabung
                </label>
                <select class="input" id="filter-ukuran" name="ukuran_tabung_id">
                  <option value="">Semua Ukuran</option>
                  {semuaUkuran.map((u) => (
                    <option
                      value={String(u.id)}
                      selected={ukuranId === u.id}
                    >
                      {u.gas_nama} — {u.label}
                    </option>
                  ))}
                </select>
              </div>
              <button class="btn" type="submit">
                Terapkan Filter
              </button>
            </form>
            {pergerakan.length === 0 ? (
              <p class="text-sm text-tinta/60">Belum ada pergerakan stok pada filter ini.</p>
            ) : (
              <div class="table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>Gas / Ukuran</th>
                      <th class="text-right">Δ Isi</th>
                      <th class="text-right">Δ Kosong</th>
                      <th>Sumber</th>
                      <th>Referensi / Alasan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pergerakan.map((m) => (
                      <tr
                        data-movement-id={String(m.id)}
                        data-ukuran-id={String(m.ukuran_tabung_id)}
                        data-sumber={m.sumber}
                        data-delta-isi={String(m.delta_isi)}
                        data-delta-kosong={String(m.delta_kosong)}
                        data-tanggal={m.tanggal}
                      >
                        <td>{formatTanggal(m.tanggal)}</td>
                        <td>
                          {m.gas_nama} — {m.ukuran_label}
                        </td>
                        <td class="text-right">{formatDelta(m.delta_isi)}</td>
                        <td class="text-right">{formatDelta(m.delta_kosong)}</td>
                        <td>{labelSumber(m.sumber)}</td>
                        <td>
                          {m.alasan ?? ""}
                          {m.alasan && m.catatan ? " — " : ""}
                          {m.catatan ?? ""}
                          {!m.alasan && m.referensi ? m.referensi : ""}
                        </td>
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

  app.post("/stok/penyesuaian", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaPenyesuaian, body);
    sesuaikanStok(db, {
      tanggal: input.tanggal,
      ukuran_tabung_id: input.ukuran_tabung_id,
      delta_isi: input.delta_isi,
      delta_kosong: input.delta_kosong,
      alasan: input.alasan,
      catatan: input.catatan && input.catatan.length > 0 ? input.catatan : null
    });
    return c.redirect("/stok?pesan=Penyesuaian+Stok+berhasil+disimpan", 303);
  });
}
