import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import type { TipeLayanan } from "../lib/domain";
import { buatKondisiQuery, klausaWhere, tambahFilterRentangTanggal } from "../lib/filter";
import { ambilGas, ambilHargaAktif, ambilUkuran } from "./katalog";
import { ambilPelanggan } from "./pelanggan";
import { ambilMetodeBayar } from "./referensi";
import { ambilHpp } from "./pembelian";
import { catatPergerakan } from "./stok";
import { sisipkanPembayaran } from "./pembayaran";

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

const SQL_DIBAYAR =
  "COALESCE((SELECT SUM(p.nominal) FROM pembayaran p WHERE p.transaksi_id = t.id), 0)";

function lengkapiStatusPelunasan(
  rows: Omit<RingkasanTransaksi, "sisa" | "status_bayar">[]
): RingkasanTransaksi[] {
  return rows.map((r) => {
    const sisa = Math.max(0, r.total - r.dibayar);
    return { ...r, sisa, status_bayar: sisa === 0 ? "lunas" : "piutang" };
  });
}

export interface ItemTransaksiInput {
  ukuran_tabung_id: number;
  tipe_layanan: TipeLayanan;
  qty: number;
}

export interface PembayaranAwalInput {
  tanggal: string;
  metode_bayar_id: number;
  nominal: number;
  catatan?: string | null;
}

export interface TransaksiInput {
  pelanggan_id: number;
  tanggal: string;
  catatan?: string | null;
  items: ItemTransaksiInput[];
  pembayaran?: PembayaranAwalInput | null;
}

export interface Transaksi {
  id: number;
  pelanggan_id: number;
  pelanggan_nama?: string;
  pelanggan_umum?: number;
  tanggal: string;
  catatan: string | null;
  total: number;
  created_at: string;
}

export interface TransaksiItem {
  id: number;
  transaksi_id: number;
  ukuran_tabung_id: number;
  tipe_layanan: TipeLayanan;
  qty: number;
  harga_satuan: number;
  hpp_satuan: number;
  status: "diterima" | "selesai";
  selesai_at: string | null;
  ukuran_label?: string;
  satuan?: string;
  gas_nama?: string;
}

export interface Pembayaran {
  id: number;
  transaksi_id: number;
  tanggal: string;
  metode_bayar_id: number;
  nominal: number;
  catatan: string | null;
  created_at: string;
  metode_nama?: string;
}

export function catatTransaksi(db: Database, input: TransaksiInput): number {
  if (!input.items.length) throw new AppError("Minimal satu item Transaksi harus diisi");
  const pelanggan = ambilPelanggan(db, input.pelanggan_id);
  if (!pelanggan.aktif) throw new AppError("Pelanggan tidak aktif");

  const siap = input.items.map((item) => {
    const ukuran = ambilUkuran(db, item.ukuran_tabung_id);
    const gas = ambilGas(db, ukuran.gas_id);
    if (!ukuran.aktif || !gas.aktif) {
      throw new AppError(
        `Ukuran Tabung "${ukuran.gas_nama} — ${ukuran.label}" sudah nonaktif`
      );
    }
    if (item.qty <= 0) throw new AppError("Qty harus lebih dari 0");
    const harga = ambilHargaAktif(db, ukuran.id, item.tipe_layanan);
    if (!harga) {
      throw new AppError(
        `Harga aktif untuk ${ukuran.gas_nama} — ${ukuran.label} dengan layanan tersebut belum tersedia`,
        { status: 409, kode: "harga_tidak_aktif" }
      );
    }
    return {
      ukuran,
      tipe_layanan: item.tipe_layanan,
      qty: item.qty,
      harga_satuan: harga.nominal,
      hpp_satuan: ambilHpp(db, ukuran.id)
    };
  });

  const total = siap.reduce((a, i) => a + i.qty * i.harga_satuan, 0);

  if (input.pembayaran) {
    const metode = ambilMetodeBayar(db, input.pembayaran.metode_bayar_id);
    if (!metode.aktif) throw new AppError("Metode Bayar tidak aktif");
    if (!Number.isInteger(input.pembayaran.nominal) || input.pembayaran.nominal <= 0) {
      throw new AppError("Nominal pembayaran harus lebih dari 0");
    }
    if (input.pembayaran.nominal > total) {
      throw new AppError("Pembayaran melebihi total Transaksi");
    }
  }
  if (pelanggan.umum && total > 0) {
    if (!input.pembayaran) {
      throw new AppError("Transaksi dengan Pelanggan Umum wajib lunas saat dibuat", {
        status: 422,
        kode: "pelanggan_umum_terkunci"
      });
    }
    if (input.pembayaran.nominal !== total) {
      throw new AppError(
        "Transaksi dengan Pelanggan Umum wajib lunas saat dibuat: nominal pembayaran harus sama dengan total Transaksi",
        { status: 422, kode: "pelanggan_umum_terkunci" }
      );
    }
  }

  const jalankan = db.transaction(() => {
    const res = db
      .query(
        "INSERT INTO transaksi (pelanggan_id, tanggal, catatan, total, created_at) VALUES (?, ?, ?, ?, ?)"
      )
      .run(pelanggan.id, input.tanggal, input.catatan ?? null, total, nowIso());
    const transaksiId = Number(res.lastInsertRowid);

    for (const item of siap) {
      const isiUlang = item.tipe_layanan === "isi_ulang";
      db.query(
        `INSERT INTO transaksi_item
         (transaksi_id, ukuran_tabung_id, tipe_layanan, qty, harga_satuan, hpp_satuan, status, selesai_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        transaksiId,
        item.ukuran.id,
        item.tipe_layanan,
        item.qty,
        item.harga_satuan,
        item.hpp_satuan,
        isiUlang ? "diterima" : "selesai",
        isiUlang ? null : nowIso()
      );

      if (item.tipe_layanan === "tukar_tabung") {
        catatPergerakan(db, {
          ukuran_tabung_id: item.ukuran.id,
          tanggal: input.tanggal,
          delta_isi: -item.qty,
          delta_kosong: item.qty,
          sumber: "transaksi",
          referensi: `transaksi:${transaksiId}`,
          pesanGagal: `Stok Isi tidak mencukupi untuk ${item.ukuran.gas_nama} — ${item.ukuran.label}`
        });
      } else if (item.tipe_layanan === "jual_tabung") {
        catatPergerakan(db, {
          ukuran_tabung_id: item.ukuran.id,
          tanggal: input.tanggal,
          delta_isi: -item.qty,
          delta_kosong: 0,
          sumber: "transaksi",
          referensi: `transaksi:${transaksiId}`,
          pesanGagal: `Stok Isi tidak mencukupi untuk ${item.ukuran.gas_nama} — ${item.ukuran.label}`
        });
      }
    }

    if (input.pembayaran) {
      sisipkanPembayaran(db, {
        transaksi_id: transaksiId,
        tanggal: input.pembayaran.tanggal,
        metode_bayar_id: input.pembayaran.metode_bayar_id,
        nominal: input.pembayaran.nominal,
        catatan: input.pembayaran.catatan ?? null
      });
    }
    return transaksiId;
  });
  return jalankan();
}

export function daftarTransaksi(
  db: Database,
  opsi: { dari?: string; sampai?: string; status?: "lunas" | "piutang" | "" } = {}
): RingkasanTransaksi[] {
  const kondisi = buatKondisiQuery();
  tambahFilterRentangTanggal(kondisi, "t.tanggal", opsi);
  const rows = db
    .query(
      `SELECT t.id, t.pelanggan_id, pel.nama AS pelanggan_nama, t.tanggal, t.catatan, t.total,
              ${SQL_DIBAYAR} AS dibayar
       FROM transaksi t
       JOIN pelanggan pel ON pel.id = t.pelanggan_id
       ${klausaWhere(kondisi)}
       ORDER BY t.tanggal DESC, t.id DESC`
    )
    .all(...kondisi.params) as Omit<RingkasanTransaksi, "sisa" | "status_bayar">[];
  let hasil = lengkapiStatusPelunasan(rows);
  if (opsi.status === "lunas" || opsi.status === "piutang") {
    hasil = hasil.filter((t) => t.status_bayar === opsi.status);
  }
  return hasil;
}

export function daftarTransaksiPelanggan(
  db: Database,
  pelangganId: number
): RingkasanTransaksi[] {
  const rows = db
    .query(
      `SELECT t.id, t.pelanggan_id, t.tanggal, t.catatan, t.total,
              ${SQL_DIBAYAR} AS dibayar
       FROM transaksi t
       WHERE t.pelanggan_id = ?
       ORDER BY t.tanggal DESC, t.id DESC`
    )
    .all(pelangganId) as Omit<RingkasanTransaksi, "sisa" | "status_bayar">[];
  return lengkapiStatusPelunasan(rows);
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
              SUM(t.total - ${SQL_DIBAYAR}) AS total
       FROM transaksi t
       JOIN pelanggan pel ON pel.id = t.pelanggan_id
       WHERE t.total > ${SQL_DIBAYAR}
       GROUP BY pel.id, pel.nama
       ORDER BY total DESC, pel.id`
    )
    .all() as { pelanggan_id: number; nama: string; total: number }[];
}

export interface ItemIsiUlangTerbuka {
  id: number;
  transaksi_id: number;
  tanggal: string;
  pelanggan_nama: string;
  gas_nama: string;
  ukuran_label: string;
  qty: number;
}

export function itemIsiUlangTerbuka(db: Database): ItemIsiUlangTerbuka[] {
  return db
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
    .all() as ItemIsiUlangTerbuka[];
}

export interface RingkasanTransaksiPeriode {
  omzet: number;
  hpp: number;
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
}

export function ringkasanTransaksiPeriode(
  db: Database,
  dari: string,
  sampai: string
): RingkasanTransaksiPeriode {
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
    .all(dari, sampai) as RingkasanTransaksiPeriode["omzetPerUkuran"];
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
    .all(dari, sampai) as RingkasanTransaksiPeriode["hppPerUkuran"];
  return { omzet, hpp, omzetPerTipe, omzetPerUkuran, hppPerUkuran };
}

export function ringkasanPembayaranPeriode(db: Database, dari: string, sampai: string): number {
  return (db
    .query("SELECT COALESCE(SUM(nominal), 0) AS total FROM pembayaran WHERE tanggal BETWEEN ? AND ?")
    .get(dari, sampai) as { total: number }).total;
}

export function ambilTransaksi(
  db: Database,
  id: number
): {
  transaksi: Transaksi;
  items: TransaksiItem[];
  pembayaran: Pembayaran[];
  dibayar: number;
  sisa: number;
  status_bayar: "lunas" | "piutang";
} {
  const transaksi = db
    .query(
      `SELECT t.*, pel.nama AS pelanggan_nama, pel.umum AS pelanggan_umum
       FROM transaksi t
       JOIN pelanggan pel ON pel.id = t.pelanggan_id
       WHERE t.id = ?`
    )
    .get(id) as Transaksi | null;
  if (!transaksi) throw new AppError("Transaksi tidak ditemukan", 404);
  const items = db
    .query(
      `SELECT ti.*, u.label AS ukuran_label, u.satuan, g.nama AS gas_nama
       FROM transaksi_item ti
       JOIN ukuran_tabung u ON u.id = ti.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       WHERE ti.transaksi_id = ?
       ORDER BY ti.id`
    )
    .all(id) as TransaksiItem[];
  const pembayaran = db
    .query(
      `SELECT p.*, m.nama AS metode_nama
       FROM pembayaran p
       JOIN metode_bayar m ON m.id = p.metode_bayar_id
       WHERE p.transaksi_id = ?
       ORDER BY p.tanggal, p.id`
    )
    .all(id) as Pembayaran[];
  const dibayar = pembayaran.reduce((a, p) => a + p.nominal, 0);
  const sisa = Math.max(0, transaksi.total - dibayar);
  return {
    transaksi,
    items,
    pembayaran,
    dibayar,
    sisa,
    status_bayar: sisa === 0 ? "lunas" : "piutang"
  };
}

export function selesaikanItemIsiUlang(
  db: Database,
  transaksiId: number,
  itemId: number
): void {
  const item = db
    .query("SELECT * FROM transaksi_item WHERE id = ? AND transaksi_id = ?")
    .get(itemId, transaksiId) as TransaksiItem | null;
  if (!item) throw new AppError("Item Transaksi tidak ditemukan", 404);
  if (item.tipe_layanan !== "isi_ulang") {
    throw new AppError("Hanya item Isi Ulang yang dapat diselesaikan");
  }
  if (item.status === "selesai") {
    throw new AppError("Item Isi Ulang sudah selesai", {
      status: 409,
      kode: "item_sudah_selesai"
    });
  }
  db.query(
    "UPDATE transaksi_item SET status = 'selesai', selesai_at = ? WHERE id = ?"
  ).run(nowIso(), itemId);
}
