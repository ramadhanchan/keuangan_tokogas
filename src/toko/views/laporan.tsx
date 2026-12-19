import type { Child } from "hono/jsx";
import { formatRupiah, formatTanggal, labelTipeLayanan } from "../lib/format";
import type { Laporan } from "../services/laporan";

export function KartuMetrik(props: {
  kunci: string;
  label: string;
  nilai: number;
}) {
  return (
    <div class="rounded-xl border border-tinta/10 bg-white p-4" data-metrik={props.kunci}>
      <p class="text-xs font-medium uppercase tracking-wide text-tinta/55">{props.label}</p>
      <p class="mt-1 text-lg font-semibold">{formatRupiah(props.nilai)}</p>
    </div>
  );
}

export function RingkasanMetrik(props: { laporan: Laporan }) {
  const l = props.laporan;
  return (
    <div class="space-y-6">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KartuMetrik kunci="omzet" label="Omzet" nilai={l.omzet} />
        <KartuMetrik kunci="penerimaan" label="Penerimaan" nilai={l.penerimaan} />
        <KartuMetrik kunci="hpp" label="HPP" nilai={l.hpp} />
        <KartuMetrik kunci="biaya_operasional" label="Biaya Operasional" nilai={l.biayaOperasional} />
        <KartuMetrik kunci="pembelian_supplier" label="Pembelian Supplier" nilai={l.pembelianSupplier} />
        <KartuMetrik kunci="laba_kotor" label="Laba Kotor" nilai={l.labaKotor} />
        <KartuMetrik kunci="laba_bersih" label="Laba Bersih" nilai={l.labaBersih} />
        <KartuMetrik kunci="arus_kas_bersih" label="Arus Kas Bersih" nilai={l.arusKasBersih} />
      </div>
    </div>
  );
}

export function RincianLaporan(props: { laporan: Laporan }) {
  const l = props.laporan;
  return (
    <div class="space-y-6">
      <div class="grid gap-4 lg:grid-cols-2">
        <section class="card space-y-3">
          <h2>Rincian Omzet per Tipe Layanan</h2>
          {l.omzetPerTipe.length === 0 ? (
            <p class="text-sm text-tinta/60">Belum ada Omzet pada periode ini.</p>
          ) : (
            <table class="table">
              <tbody>
                {l.omzetPerTipe.map((r) => (
                  <tr>
                    <td>{labelTipeLayanan(r.tipe_layanan)}</td>
                    <td class="text-right">{formatRupiah(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section class="card space-y-3">
          <h2>Rincian Omzet per Gas / Ukuran Tabung</h2>
          {l.omzetPerUkuran.length === 0 ? (
            <p class="text-sm text-tinta/60">Belum ada Omzet pada periode ini.</p>
          ) : (
            <table class="table">
              <tbody>
                {l.omzetPerUkuran.map((r) => (
                  <tr>
                    <td>
                      {r.gas_nama} — {r.ukuran_label} ({r.satuan})
                    </td>
                    <td class="text-right">{formatRupiah(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section class="card space-y-3">
          <h2>Rincian HPP per Ukuran Tabung</h2>
          {l.hppPerUkuran.length === 0 ? (
            <p class="text-sm text-tinta/60">Belum ada HPP pada periode ini.</p>
          ) : (
            <table class="table">
              <tbody>
                {l.hppPerUkuran.map((r) => (
                  <tr>
                    <td>
                      {r.gas_nama} — {r.ukuran_label} ({r.satuan})
                    </td>
                    <td class="text-right">{formatRupiah(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section class="card space-y-3">
          <h2>Rincian Biaya Operasional per Kategori</h2>
          {l.biayaPerKategori.length === 0 ? (
            <p class="text-sm text-tinta/60">Belum ada Biaya Operasional pada periode ini.</p>
          ) : (
            <table class="table">
              <tbody>
                {l.biayaPerKategori.map((r) => (
                  <tr>
                    <td>{r.kategori_nama}</td>
                    <td class="text-right">{formatRupiah(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section class="card space-y-3">
        <h2>Item Isi Ulang Belum Selesai</h2>
        {l.isiUlangDiterima.length === 0 ? (
          <p class="text-sm text-tinta/60">Semua item Isi Ulang sudah selesai.</p>
        ) : (
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Pelanggan</th>
                  <th>Gas / Ukuran</th>
                  <th class="text-right">Qty</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {l.isiUlangDiterima.map((i) => (
                  <tr>
                    <td>{formatTanggal(i.tanggal)}</td>
                    <td>{i.pelanggan_nama}</td>
                    <td>
                      {i.gas_nama} — {i.ukuran_label}
                    </td>
                    <td class="text-right">{i.qty}</td>
                    <td>
                      <a class="btn text-xs" href={`/transaksi/${i.transaksi_id}`}>
                        Buka Transaksi
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div class="grid gap-4 lg:grid-cols-2">
        <section class="card space-y-3">
          <h2>Piutang per Pelanggan</h2>
          {l.piutangPerPelanggan.length === 0 ? (
            <p class="text-sm text-tinta/60">Tidak ada Piutang.</p>
          ) : (
            <table class="table">
              <tbody>
                {l.piutangPerPelanggan.map((p) => (
                  <tr>
                    <td>
                      <a class="underline" href={`/pelanggan/${p.pelanggan_id}`}>
                        {p.nama}
                      </a>
                    </td>
                    <td class="text-right">{formatRupiah(p.total)}</td>
                  </tr>
                ))}
                <tr>
                  <td class="font-semibold">Total Piutang</td>
                  <td class="text-right font-semibold">{formatRupiah(l.piutangTotal)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </section>
        <section class="card space-y-3">
          <h2>Ringkasan Stok Saat Ini</h2>
          <p class="text-sm">
            Nilai Stok Isi: <span class="font-semibold">{formatRupiah(l.nilaiStokIsi)}</span>
          </p>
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
                {l.stok.map((s) => (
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
    </div>
  );
}

export function KartuPiutangStok(props: { piutang: number; nilaiStokIsi: number; title?: string }) {
  return (
    <div class="space-y-6">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KartuMetrik kunci="piutang" label="Total Piutang" nilai={props.piutang} />
        <KartuMetrik kunci="nilai_stok_isi" label="Nilai Stok Isi" nilai={props.nilaiStokIsi} />
      </div>
    </div>
  );
}

export function Section(props: { judul: string; children: Child }) {
  return (
    <section class="card space-y-3">
      <h2>{props.judul}</h2>
      {props.children}
    </section>
  );
}
