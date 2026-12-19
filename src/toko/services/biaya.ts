import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import { buatKondisiQuery, klausaWhere, tambahFilterRentangTanggal } from "../lib/filter";
import { ambilKategoriBiaya } from "./referensi";

export interface BiayaOperasional {
  id: number;
  tanggal: string;
  kategori_biaya_id: number;
  nominal: number;
  catatan: string | null;
  created_at: string;
  kategori_nama?: string;
}

export function catatBiaya(
  db: Database,
  input: {
    tanggal: string;
    kategori_biaya_id: number;
    nominal: number;
    catatan?: string | null;
  }
): number {
  const kategori = ambilKategoriBiaya(db, input.kategori_biaya_id);
  if (!kategori.aktif) throw new AppError("Kategori Biaya tidak aktif");
  if (!Number.isInteger(input.nominal) || input.nominal <= 0) {
    throw new AppError("Nominal Biaya Operasional harus lebih dari 0");
  }
  const res = db
    .query(
      "INSERT INTO biaya_operasional (tanggal, kategori_biaya_id, nominal, catatan, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(input.tanggal, kategori.id, input.nominal, input.catatan ?? null, nowIso());
  return Number(res.lastInsertRowid);
}

export function daftarBiaya(
  db: Database,
  opsi: { dari?: string; sampai?: string } = {}
): BiayaOperasional[] {
  const kondisi = buatKondisiQuery();
  tambahFilterRentangTanggal(kondisi, "b.tanggal", opsi);
  return db
    .query(
      `SELECT b.*, k.nama AS kategori_nama
       FROM biaya_operasional b
       JOIN kategori_biaya k ON k.id = b.kategori_biaya_id
       ${klausaWhere(kondisi)}
       ORDER BY b.tanggal DESC, b.id DESC`
    )
    .all(...kondisi.params) as BiayaOperasional[];
}

export function totalBiayaPeriode(db: Database, dari: string, sampai: string): number {
  return (db
    .query(
      "SELECT COALESCE(SUM(nominal), 0) AS total FROM biaya_operasional WHERE tanggal BETWEEN ? AND ?"
    )
    .get(dari, sampai) as { total: number }).total;
}

export function biayaPerKategoriPeriode(
  db: Database,
  dari: string,
  sampai: string
): { kategori_nama: string; total: number }[] {
  return db
    .query(
      `SELECT k.nama AS kategori_nama, COALESCE(SUM(b.nominal), 0) AS total
       FROM biaya_operasional b
       JOIN kategori_biaya k ON k.id = b.kategori_biaya_id
       WHERE b.tanggal BETWEEN ? AND ?
       GROUP BY k.id
       ORDER BY total DESC, k.id`
    )
    .all(dari, sampai) as { kategori_nama: string; total: number }[];
}
