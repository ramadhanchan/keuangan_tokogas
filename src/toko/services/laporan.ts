import type { Database } from "bun:sqlite";
import { daftarSaldo, type SaldoStok } from "./stok";
import {
  itemIsiUlangTerbuka,
  piutangPerPelanggan,
  ringkasanPembayaranPeriode,
  ringkasanTransaksiPeriode,
  type ItemIsiUlangTerbuka
} from "./transaksi";
import { biayaPerKategoriPeriode, totalBiayaPeriode } from "./biaya";
import { hppSemua, totalPembelianPeriode } from "./pembelian";

export interface Laporan {
  dari: string;
  sampai: string;
  omzet: number;
  penerimaan: number;
  hpp: number;
  biayaOperasional: number;
  pembelianSupplier: number;
  labaKotor: number;
  labaBersih: number;
  arusKasBersih: number;
  piutangTotal: number;
  nilaiStokIsi: number;
  omzetPerTipe: { tipe_layanan: string; total: number }[];
  omzetPerUkuran: {
    gas_nama: string;
    ukuran_label: string;
    satuan: string;
    total: number;
  }[];
  hppPerUkuran: {
    gas_nama: string;
    ukuran_label: string;
    satuan: string;
    total: number;
  }[];
  biayaPerKategori: { kategori_nama: string; total: number }[];
  isiUlangDiterima: ItemIsiUlangTerbuka[];
  piutangPerPelanggan: { pelanggan_id: number; nama: string; total: number }[];
  stok: SaldoStok[];
}

export function hitungLaporan(db: Database, periode: { dari: string; sampai: string }): Laporan {
  const { dari, sampai } = periode;
  const transaksi = ringkasanTransaksiPeriode(db, dari, sampai);
  const penerimaan = ringkasanPembayaranPeriode(db, dari, sampai);
  const biayaOperasional = totalBiayaPeriode(db, dari, sampai);
  const pembelianSupplier = totalPembelianPeriode(db, dari, sampai);
  const piutang = piutangPerPelanggan(db);
  const piutangTotal = piutang.reduce((a, p) => a + p.total, 0);
  const stok = daftarSaldo(db);
  const hpp = hppSemua(db);
  const nilaiStokIsi = stok.reduce(
    (total, s) => total + s.qty_isi * (hpp.get(s.ukuran_tabung_id) ?? 0),
    0
  );

  return {
    dari,
    sampai,
    omzet: transaksi.omzet,
    penerimaan,
    hpp: transaksi.hpp,
    biayaOperasional,
    pembelianSupplier,
    labaKotor: transaksi.omzet - transaksi.hpp,
    labaBersih: transaksi.omzet - transaksi.hpp - biayaOperasional,
    arusKasBersih: penerimaan - biayaOperasional - pembelianSupplier,
    piutangTotal,
    nilaiStokIsi,
    omzetPerTipe: transaksi.omzetPerTipe,
    omzetPerUkuran: transaksi.omzetPerUkuran,
    hppPerUkuran: transaksi.hppPerUkuran,
    biayaPerKategori: biayaPerKategoriPeriode(db, dari, sampai),
    isiUlangDiterima: itemIsiUlangTerbuka(db),
    piutangPerPelanggan: piutang,
    stok
  };
}
