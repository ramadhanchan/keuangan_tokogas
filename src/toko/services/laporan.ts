import type { Database } from "bun:sqlite";
import { daftarSaldo, totalNilaiStokIsi, type SaldoStok } from "./stok";

export interface RingkasanTransaksi {
  id: number;
  pelanggan_id: number;
  pelanggan_nama?: string;
  tanggal: string;
  catatan: string | null;
  total: number;
  dibayar: number;
  sisa: number;
  status_bayar: "lunas" | "piutang";
}

export function daftarTransaksiPelanggan(
  db: Database,
  pelangganId: number
): RingkasanTransaksi[] {
  const rows = db
    .query(
      `SELECT t.id, t.pelanggan_id, t.tanggal, t.catatan, t.total,
              COALESCE((SELECT SUM(p.nominal) FROM pembayaran p WHERE p.transaksi_id = t.id), 0) AS dibayar
       FROM transaksi t
       WHERE t.pelanggan_id = ?
       ORDER BY t.tanggal DESC, t.id DESC`
    )
    .all(pelangganId) as Omit<RingkasanTransaksi, "sisa" | "status_bayar">[];
  return rows.map((r) => {
    const sisa = Math.max(0, r.total - r.dibayar);
    return { ...r, sisa, status_bayar: sisa === 0 ? "lunas" : "piutang" };
  });
}

export function totalPiutangPelanggan(db: Database, pelangganId: number): number {
  return daftarTransaksiPelanggan(db, pelangganId).reduce((a, t) => a + t.sisa, 0);
}

export function piutangPerPelanggan(
  db: Database
): { pelanggan_id: number; nama: string; total: number }[] {
  return db
    .query(
      `SELECT pel.id AS pelanggan_id, pel.nama,
              SUM(t.total - COALESCE((SELECT SUM(p.nominal) FROM pembayaran p WHERE p.transaksi_id = t.id), 0)) AS total
       FROM transaksi t
       JOIN pelanggan pel ON pel.id = t.pelanggan_id
       WHERE t.total > COALESCE((SELECT SUM(p.nominal) FROM pembayaran p WHERE p.transaksi_id = t.id), 0)
       GROUP BY pel.id, pel.nama
       ORDER BY total DESC, pel.id`
    )
    .all() as { pelanggan_id: number; nama: string; total: number }[];
}

export function totalPiutang(db: Database): number {
  return piutangPerPelanggan(db).reduce((a, p) => a + p.total, 0);
}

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
  isiUlangDiterima: {
    id: number;
    transaksi_id: number;
    tanggal: string;
    pelanggan_nama: string;
    gas_nama: string;
    ukuran_label: string;
    qty: number;
  }[];
  piutangPerPelanggan: { pelanggan_id: number; nama: string; total: number }[];
  stok: SaldoStok[];
}

export function hitungLaporan(db: Database, periodo: { dari: string; sampai: string }): Laporan {
  const { dari, sampai } = periodo;
  const omzet = (db
    .query(
      `SELECT COALESCE(SUM(ti.qty * ti.harga_satuan), 0) AS total
       FROM transaksi_item ti JOIN transaksi t ON t.id = ti.transaksi_id
       WHERE t.tanggal BETWEEN ? AND ?`
    )
    .get(dari, sampai) as { total: number }).total;
  const hpp = (db
    .query(
      `SELECT COALESCE(SUM(ti.qty * ti.hpp_satuan), 0) AS total
       FROM transaksi_item ti JOIN transaksi t ON t.id = ti.transaksi_id
       WHERE t.tanggal BETWEEN ? AND ?`
    )
    .get(dari, sampai) as { total: number }).total;
  const penerimaan = (db
    .query("SELECT COALESCE(SUM(nominal), 0) AS total FROM pembayaran WHERE tanggal BETWEEN ? AND ?")
    .get(dari, sampai) as { total: number }).total;
  const biayaOperasional = (db
    .query(
      "SELECT COALESCE(SUM(nominal), 0) AS total FROM biaya_operasional WHERE tanggal BETWEEN ? AND ?"
    )
    .get(dari, sampai) as { total: number }).total;
  const pembelianSupplier = (db
    .query(
      "SELECT COALESCE(SUM(total), 0) AS total FROM pembelian_supplier WHERE tanggal BETWEEN ? AND ?"
    )
    .get(dari, sampai) as { total: number }).total;

  const omzetPerTipe = db
    .query(
      `SELECT ti.tipe_layanan, COALESCE(SUM(ti.qty * ti.harga_satuan), 0) AS total
       FROM transaksi_item ti JOIN transaksi t ON t.id = ti.transaksi_id
       WHERE t.tanggal BETWEEN ? AND ?
       GROUP BY ti.tipe_layanan
       ORDER BY ti.tipe_layanan`
    )
    .all(dari, sampai) as { tipe_layanan: string; total: number }[];

  const omzetPerUkuran = db
    .query(
      `SELECT g.nama AS gas_nama, u.label AS ukuran_label, u.satuan,
              COALESCE(SUM(ti.qty * ti.harga_satuan), 0) AS total
       FROM transaksi_item ti
       JOIN transaksi t ON t.id = ti.transaksi_id
       JOIN ukuran_tabung u ON u.id = ti.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       WHERE t.tanggal BETWEEN ? AND ?
       GROUP BY u.id
       ORDER BY g.id, u.urutan, u.id`
    )
    .all(dari, sampai) as Laporan["omzetPerUkuran"];

  const hppPerUkuran = db
    .query(
      `SELECT g.nama AS gas_nama, u.label AS ukuran_label, u.satuan,
              COALESCE(SUM(ti.qty * ti.hpp_satuan), 0) AS total
       FROM transaksi_item ti
       JOIN transaksi t ON t.id = ti.transaksi_id
       JOIN ukuran_tabung u ON u.id = ti.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       WHERE t.tanggal BETWEEN ? AND ?
       GROUP BY u.id
       ORDER BY g.id, u.urutan, u.id`
    )
    .all(dari, sampai) as Laporan["hppPerUkuran"];

  const biayaPerKategori = db
    .query(
      `SELECT k.nama AS kategori_nama, COALESCE(SUM(b.nominal), 0) AS total
       FROM biaya_operasional b
       JOIN kategori_biaya k ON k.id = b.kategori_biaya_id
       WHERE b.tanggal BETWEEN ? AND ?
       GROUP BY k.id
       ORDER BY total DESC, k.id`
    )
    .all(dari, sampai) as Laporan["biayaPerKategori"];

  const isiUlangDiterima = db
    .query(
      `SELECT ti.id, ti.transaksi_id, t.tanggal, pel.nama AS pelanggan_nama,
              g.nama AS gas_nama, u.label AS ukuran_label, ti.qty
       FROM transaksi_item ti
       JOIN transaksi t ON t.id = ti.transaksi_id
       JOIN pelanggan pel ON pel.id = t.pelanggan_id
       JOIN ukuran_tabung u ON u.id = ti.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       WHERE ti.tipe_layanan = 'isi_ulang' AND ti.status = 'diterima'
       ORDER BY t.tanggal DESC, ti.id DESC`
    )
    .all() as Laporan["isiUlangDiterima"];

  const piutang = piutangPerPelanggan(db);
  const piutangTotal = piutang.reduce((a, p) => a + p.total, 0);

  return {
    dari,
    sampai,
    omzet,
    penerimaan,
    hpp,
    biayaOperasional,
    pembelianSupplier,
    labaKotor: omzet - hpp,
    labaBersih: omzet - hpp - biayaOperasional,
    arusKasBersih: penerimaan - biayaOperasional - pembelianSupplier,
    piutangTotal,
    nilaiStokIsi: totalNilaiStokIsi(db),
    omzetPerTipe,
    omzetPerUkuran,
    hppPerUkuran,
    biayaPerKategori,
    isiUlangDiterima,
    piutangPerPelanggan: piutang,
    stok: daftarSaldo(db)
  };
}
