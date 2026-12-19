import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import { ambilKategoriBiaya } from "./master";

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
  const syarat: string[] = [];
  const params: string[] = [];
  if (opsi.dari) {
    syarat.push("b.tanggal >= ?");
    params.push(opsi.dari);
  }
  if (opsi.sampai) {
    syarat.push("b.tanggal <= ?");
    params.push(opsi.sampai);
  }
  const where = syarat.length ? `WHERE ${syarat.join(" AND ")}` : "";
  return db
    .query(
      `SELECT b.*, k.nama AS kategori_nama
       FROM biaya_operasional b
       JOIN kategori_biaya k ON k.id = b.kategori_biaya_id
       ${where}
       ORDER BY b.tanggal DESC, b.id DESC`
    )
    .all(...params) as BiayaOperasional[];
}
