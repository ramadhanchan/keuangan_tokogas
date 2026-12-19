import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import { ambilUkuran } from "./katalog";
import { ambilHargaAktif, ambilPelanggan, ambilMetodeBayar, type TipeLayanan } from "./master";
import { ambilHpp } from "./pembelian";
import { catatPergerakan, ambilSaldo } from "./stok";
import { sisipkanPembayaran } from "./pembayaran";
import type { RingkasanTransaksi } from "./laporan";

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
    const gas = db.query("SELECT aktif FROM gas WHERE id = ?").get(ukuran.gas_id) as {
      aktif: number;
    } | null;
    if (!ukuran.aktif || !gas?.aktif) {
      throw new AppError(
        `Ukuran Tabung "${ukuran.gas_nama} — ${ukuran.label}" sudah nonaktif`
      );
    }
    if (item.qty <= 0) throw new AppError("Qty harus lebih dari 0");
    const harga = ambilHargaAktif(db, ukuran.id, item.tipe_layanan);
    if (!harga) {
      throw new AppError(
        `Harga aktif untuk ${ukuran.gas_nama} — ${ukuran.label} dengan layanan tersebut belum tersedia`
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
      throw new AppError("Transaksi dengan Pelanggan Umum wajib lunas saat dibuat");
    }
    if (input.pembayaran.nominal !== total) {
      throw new AppError(
        "Transaksi dengan Pelanggan Umum wajib lunas saat dibuat: nominal pembayaran harus sama dengan total Transaksi"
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
  const syarat: string[] = [];
  const params: string[] = [];
  if (opsi.dari) {
    syarat.push("t.tanggal >= ?");
    params.push(opsi.dari);
  }
  if (opsi.sampai) {
    syarat.push("t.tanggal <= ?");
    params.push(opsi.sampai);
  }
  const where = syarat.length ? `WHERE ${syarat.join(" AND ")}` : "";
  const rows = db
    .query(
      `SELECT t.id, t.pelanggan_id, pel.nama AS pelanggan_nama, t.tanggal, t.catatan, t.total,
              COALESCE((SELECT SUM(p.nominal) FROM pembayaran p WHERE p.transaksi_id = t.id), 0) AS dibayar
       FROM transaksi t
       JOIN pelanggan pel ON pel.id = t.pelanggan_id
       ${where}
       ORDER BY t.tanggal DESC, t.id DESC`
    )
    .all(...params) as Omit<RingkasanTransaksi, "sisa" | "status_bayar">[];
  let hasil = rows.map((r) => {
    const sisa = Math.max(0, r.total - r.dibayar);
    return { ...r, sisa, status_bayar: sisa === 0 ? ("lunas" as const) : ("piutang" as const) };
  });
  if (opsi.status === "lunas" || opsi.status === "piutang") {
    hasil = hasil.filter((t) => t.status_bayar === opsi.status);
  }
  return hasil;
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
    throw new AppError("Item Isi Ulang sudah selesai");
  }
  db.query(
    "UPDATE transaksi_item SET status = 'selesai', selesai_at = ? WHERE id = ?"
  ).run(nowIso(), itemId);
}

export function stokCukupUntukTransaksi(
  db: Database,
  items: ItemTransaksiInput[]
): boolean {
  const kebutuhan = new Map<number, number>();
  for (const item of items) {
    if (item.tipe_layanan === "isi_ulang") continue;
    kebutuhan.set(
      item.ukuran_tabung_id,
      (kebutuhan.get(item.ukuran_tabung_id) ?? 0) + item.qty
    );
  }
  for (const [ukuranId, qty] of kebutuhan) {
    if (ambilSaldo(db, ukuranId).qty_isi < qty) return false;
  }
  return true;
}
