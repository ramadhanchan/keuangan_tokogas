import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import type { Pemilik } from "../services/auth";
import { hitungLaporan } from "../services/laporan";
import {
  bulanBerjalan,
  formatRupiah,
  formatTanggal,
  rentangBulan,
  tanggalHariIni
} from "../lib/format";
import { Layout } from "../views/layout";
import { KartuMetrik } from "../views/laporan";

export function daftarkanDashboard(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/", (c) => {
    const hariIni = tanggalHariIni();
    const bulan = bulanBerjalan();
    const rentang = rentangBulan(bulan);
    const laporanHariIni = hitungLaporan(db, { dari: hariIni, sampai: hariIni });
    const laporanBulan = hitungLaporan(db, { dari: rentang.dari, sampai: rentang.sampai });
    const isiUlangBelumSelesai = laporanHariIni.isiUlangDiterima.length;
    return c.html(
      <Layout judul="Dashboard" aktif="dashboard" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-7">
          <div>
            <h1>Dashboard</h1>
            <p class="mt-1 text-sm text-tinta/70">
              Ringkasan toko · {formatTanggal(hariIni)} (WIB)
            </p>
          </div>

          <section class="space-y-3">
            <h2>Hari Ini</h2>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KartuMetrik kunci="hari_ini_omzet" label="Omzet" nilai={laporanHariIni.omzet} />
              <KartuMetrik
                kunci="hari_ini_penerimaan"
                label="Penerimaan"
                nilai={laporanHariIni.penerimaan}
              />
              <KartuMetrik
                kunci="hari_ini_biaya_operasional"
                label="Biaya Operasional"
                nilai={laporanHariIni.biayaOperasional}
              />
              <KartuMetrik
                kunci="hari_ini_laba_kotor"
                label="Laba Kotor"
                nilai={laporanHariIni.labaKotor}
              />
              <KartuMetrik
                kunci="hari_ini_laba_bersih"
                label="Laba Bersih"
                nilai={laporanHariIni.labaBersih}
              />
              <KartuMetrik
                kunci="hari_ini_arus_kas_bersih"
                label="Arus Kas Bersih"
                nilai={laporanHariIni.arusKasBersih}
              />
            </div>
          </section>

          <section class="space-y-3">
            <h2>Bulan Berjalan ({bulan})</h2>
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <KartuMetrik kunci="bulan_ini_omzet" label="Omzet" nilai={laporanBulan.omzet} />
              <KartuMetrik
                kunci="bulan_ini_penerimaan"
                label="Penerimaan"
                nilai={laporanBulan.penerimaan}
              />
              <KartuMetrik
                kunci="bulan_ini_biaya_operasional"
                label="Biaya Operasional"
                nilai={laporanBulan.biayaOperasional}
              />
              <KartuMetrik
                kunci="bulan_ini_laba_kotor"
                label="Laba Kotor"
                nilai={laporanBulan.labaKotor}
              />
              <KartuMetrik
                kunci="bulan_ini_laba_bersih"
                label="Laba Bersih"
                nilai={laporanBulan.labaBersih}
              />
              <KartuMetrik
                kunci="bulan_ini_arus_kas_bersih"
                label="Arus Kas Bersih"
                nilai={laporanBulan.arusKasBersih}
              />
            </div>
          </section>

          <section class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div class="card" data-stat="isi_ulang_belum_selesai">
              <p class="text-xs font-medium uppercase tracking-wide text-tinta/55">
                Isi Ulang Belum Selesai
              </p>
              <p class="mt-1 text-lg font-semibold">{isiUlangBelumSelesai} item</p>
            </div>
            <div class="card" data-stat="piutang">
              <p class="text-xs font-medium uppercase tracking-wide text-tinta/55">Total Piutang</p>
              <p class="mt-1 text-lg font-semibold">{formatRupiah(laporanHariIni.piutangTotal)}</p>
            </div>
            <div class="card" data-stat="nilai_stok_isi">
              <p class="text-xs font-medium uppercase tracking-wide text-tinta/55">
                Nilai Stok Isi
              </p>
              <p class="mt-1 text-lg font-semibold">{formatRupiah(laporanHariIni.nilaiStokIsi)}</p>
            </div>
          </section>

          <section class="card space-y-3">
            <h2>Ringkasan Stok</h2>
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Gas / Ukuran</th>
                    <th class="text-right">Stok Isi</th>
                    <th class="text-right">Stok Kosong</th>
                  </tr>
                </thead>
                <tbody>
                  {laporanHariIni.stok.map((s) => (
                    <tr>
                      <td>
                        {s.gas_nama} — {s.ukuran_label} ({s.satuan})
                      </td>
                      <td class="text-right">{s.qty_isi}</td>
                      <td class="text-right">{s.qty_kosong}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </Layout>
    );
  });
}
