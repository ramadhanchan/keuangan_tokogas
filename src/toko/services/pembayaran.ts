import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import { ambilMetodeBayar } from "./referensi";
import { formatRupiah } from "../lib/format";

export interface PembayaranInput {
  transaksi_id: number;
  tanggal: string;
  metode_bayar_id: number;
  nominal: number;
  catatan?: string | null;
}

export function totalDibayar(db: Database, transaksiId: number): number {
  return (db
    .query("SELECT COALESCE(SUM(nominal), 0) AS total FROM pembayaran WHERE transaksi_id = ?")
    .get(transaksiId) as { total: number }).total;
}

export function sisipkanPembayaran(
  db: Database,
  input: {
    transaksi_id: number;
    tanggal: string;
    metode_bayar_id: number;
    nominal: number;
    catatan?: string | null;
  }
): number {
  const metode = ambilMetodeBayar(db, input.metode_bayar_id);
  if (!metode.aktif) throw new AppError("Metode Bayar tidak aktif");
  if (!Number.isInteger(input.nominal) || input.nominal <= 0) {
    throw new AppError("Nominal pembayaran harus lebih dari 0");
  }
  const res = db
    .query(
      `INSERT INTO pembayaran (transaksi_id, tanggal, metode_bayar_id, nominal, catatan, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.transaksi_id,
      input.tanggal,
      metode.id,
      input.nominal,
      input.catatan ?? null,
      nowIso()
    );
  return Number(res.lastInsertRowid);
}

export function catatPembayaran(db: Database, input: PembayaranInput): number {
  const jalankan = db.transaction(() => {
    const transaksi = db
      .query("SELECT * FROM transaksi WHERE id = ?")
      .get(input.transaksi_id) as { id: number; total: number } | null;
    if (!transaksi) throw new AppError("Transaksi tidak ditemukan", 404);
    const metode = ambilMetodeBayar(db, input.metode_bayar_id);
    if (!metode.aktif) {
      throw new AppError("Metode Bayar tidak aktif", { status: 422, kode: "master_tidak_aktif" });
    }
    if (!Number.isInteger(input.nominal) || input.nominal <= 0) {
      throw new AppError("Nominal pembayaran harus lebih dari 0");
    }
    const dibayar = totalDibayar(db, transaksi.id);
    const sisa = transaksi.total - dibayar;
    if (input.nominal > sisa) {
      throw new AppError(
        `Pembayaran melebihi total Transaksi. Sisa Piutang saat ini ${formatRupiah(Math.max(0, sisa))}`,
        { status: 422, kode: "pembayaran_melebihi_total" }
      );
    }
    return sisipkanPembayaran(db, input);
  });
  return jalankan();
}
