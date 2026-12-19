import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";

export interface Pelanggan {
  id: number;
  nama: string;
  no_hp: string | null;
  alamat: string | null;
  catatan: string | null;
  umum: number;
  aktif: number;
  created_at: string;
}

export function daftarPelanggan(
  db: Database,
  opsi: { aktifSaja?: boolean } = {}
): Pelanggan[] {
  const sql = opsi.aktifSaja
    ? "SELECT * FROM pelanggan WHERE aktif = 1 ORDER BY umum DESC, id"
    : "SELECT * FROM pelanggan ORDER BY umum DESC, id";
  return db.query(sql).all() as Pelanggan[];
}

export function ambilPelanggan(db: Database, id: number): Pelanggan {
  const row = db.query("SELECT * FROM pelanggan WHERE id = ?").get(id) as Pelanggan | null;
  if (!row) throw new AppError("Pelanggan tidak ditemukan", 404);
  return row;
}

export function ambilPelangganUmum(db: Database): Pelanggan {
  const row = db.query("SELECT * FROM pelanggan WHERE umum = 1").get() as Pelanggan | null;
  if (!row) throw new AppError("Pelanggan Umum belum tersedia", 500);
  return row;
}

export function tambahPelanggan(
  db: Database,
  input: { nama: string; no_hp: string | null; alamat: string | null; catatan: string | null }
): number {
  const res = db
    .query(
      "INSERT INTO pelanggan (nama, no_hp, alamat, catatan, umum, aktif, created_at) VALUES (?, ?, ?, ?, 0, 1, ?)"
    )
    .run(input.nama.trim(), input.no_hp, input.alamat, input.catatan, nowIso());
  return Number(res.lastInsertRowid);
}

export function ubahPelanggan(
  db: Database,
  id: number,
  input: { nama: string; no_hp: string | null; alamat: string | null; catatan: string | null }
): void {
  ambilPelanggan(db, id);
  db.query("UPDATE pelanggan SET nama = ?, no_hp = ?, alamat = ?, catatan = ? WHERE id = ?").run(
    input.nama.trim(),
    input.no_hp,
    input.alamat,
    input.catatan,
    id
  );
}

export function aturAktifPelanggan(db: Database, id: number, aktif: boolean): void {
  const row = ambilPelanggan(db, id);
  if (row.umum && !aktif) {
    throw new AppError("Pelanggan Umum tidak dapat dinonaktifkan", {
      status: 422,
      kode: "pelanggan_umum_terkunci"
    });
  }
  db.query("UPDATE pelanggan SET aktif = ? WHERE id = ?").run(aktif ? 1 : 0, id);
}

export function hapusPelanggan(db: Database, id: number): void {
  const row = ambilPelanggan(db, id);
  if (row.umum) {
    throw new AppError("Pelanggan Umum tidak dapat dihapus", {
      status: 422,
      kode: "pelanggan_umum_terkunci"
    });
  }
  const dipakai = db.query("SELECT 1 AS ada FROM transaksi WHERE pelanggan_id = ? LIMIT 1").get(id);
  if (dipakai) {
    throw new AppError(
      `Pelanggan "${row.nama}" sudah memiliki Transaksi dan tidak dapat dihapus. Nonaktifkan saja.`
    );
  }
  db.query("DELETE FROM pelanggan WHERE id = ?").run(id);
}
