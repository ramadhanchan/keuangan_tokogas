import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import type { Pemilik } from "../services/auth";
import { hitungLaporan } from "../services/laporan";
import {
  bulanBerjalan,
  formatTanggal,
  rentangBulan,
  tanggalHariIni,
  validBulan,
  validTanggal
} from "../lib/format";
import { Layout } from "../views/layout";
import { KartuPiutangStok, RincianLaporan, RingkasanMetrik } from "../views/laporan";

export function tentukanPeriodeLaporan(query: {
  jenis?: string;
  tanggal?: string;
  bulan?: string;
}): { jenis: "harian" | "bulanan"; tanggal: string; bulan: string; dari: string; sampai: string } {
  const jenis = query.jenis === "bulanan" ? "bulanan" : "harian";
  const tanggal =
    query.tanggal && validTanggal(query.tanggal) ? query.tanggal : tanggalHariIni();
  const bulan =
    query.bulan && validBulan(query.bulan) ? query.bulan : bulanBerjalan();
  if (jenis === "bulanan") {
    const { dari, sampai } = rentangBulan(bulan);
    return { jenis, tanggal, bulan, dari, sampai };
  }
  return { jenis, tanggal, bulan, dari: tanggal, sampai: tanggal };
}

export function daftarkanLaporan(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/laporan", (c) => {
    const periode = tentukanPeriodeLaporan({
      jenis: c.req.query("jenis"),
      tanggal: c.req.query("tanggal"),
      bulan: c.req.query("bulan")
    });
    const laporan = hitungLaporan(db, { dari: periode.dari, sampai: periode.sampai });
    return c.html(
      <Layout judul="Laporan" aktif="laporan" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <div>
            <h1>Laporan</h1>
            <p class="mt-1 text-sm text-tinta/70">
              {periode.jenis === "bulanan"
                ? `Periode ${formatTanggal(periode.dari)} – ${formatTanggal(periode.sampai)} (WIB)`
                : `Periode ${formatTanggal(periode.dari)} (WIB)`}
            </p>
          </div>

          <div class="flex flex-wrap gap-2">
            <a
              class={periode.jenis === "harian" ? "btn-primary text-xs" : "btn text-xs"}
              href={`/laporan?jenis=harian&tanggal=${periode.tanggal}`}
            >
              Harian
            </a>
            <a
              class={periode.jenis === "bulanan" ? "btn-primary text-xs" : "btn text-xs"}
              href={`/laporan?jenis=bulanan&bulan=${periode.bulan}`}
            >
              Bulanan
            </a>
          </div>

          {periode.jenis === "harian" ? (
            <form method="get" action="/laporan" class="card flex flex-wrap items-end gap-3">
              <input type="hidden" name="jenis" value="harian" />
              <div>
                <label class="label" for="laporan-tanggal">
                  Pilih Tanggal
                </label>
                <input
                  class="input"
                  id="laporan-tanggal"
                  name="tanggal"
                  type="date"
                  value={periode.tanggal}
                />
              </div>
              <button class="btn" type="submit">
                Tampilkan
              </button>
            </form>
          ) : (
            <form method="get" action="/laporan" class="card flex flex-wrap items-end gap-3">
              <input type="hidden" name="jenis" value="bulanan" />
              <div>
                <label class="label" for="laporan-bulan">
                  Pilih Bulan
                </label>
                <input
                  class="input"
                  id="laporan-bulan"
                  name="bulan"
                  type="month"
                  value={periode.bulan}
                />
              </div>
              <button class="btn" type="submit">
                Tampilkan
              </button>
            </form>
          )}

          <RingkasanMetrik laporan={laporan} />
          <KartuPiutangStok piutang={laporan.piutangTotal} nilaiStokIsi={laporan.nilaiStokIsi} />
          <RincianLaporan laporan={laporan} />
        </div>
      </Layout>
    );
  });
}
