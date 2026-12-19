import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import { ambilGas, ambilUkuran } from "./katalog";

export type TipeLayanan = "isi_ulang" | "tukar_tabung" | "jual_tabung";

export interface Harga {
  id: number;
  ukuran_tabung_id: number;
  tipe_layanan: TipeLayanan;
  nominal: number;
  aktif: number;
  diubah_at: string;
  ukuran_label?: string;
  gas_nama?: string;
  hpp_rata?: number;
}

export function daftarHarga(
  db: Database,
  opsi: { aktifSaja?: boolean; ukuranId?: number } = {}
): Harga[] {
  const syarat: string[] = [];
  const params: (number | string)[] = [];
  if (opsi.aktifSaja) syarat.push("h.aktif = 1 AND u.aktif = 1 AND g.aktif = 1");
  if (opsi.ukuranId) {
    syarat.push("h.ukuran_tabung_id = ?");
    params.push(opsi.ukuranId);
  }
  const where = syarat.length ? `WHERE ${syarat.join(" AND ")}` : "";
  return db
    .query(
      `SELECT h.*, u.label AS ukuran_label, g.nama AS gas_nama,
              COALESCE(hp.avg_cost, 0) AS hpp_rata
       FROM harga h
       JOIN ukuran_tabung u ON u.id = h.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       LEFT JOIN hpp_pool hp ON hp.ukuran_tabung_id = h.ukuran_tabung_id
       ${where}
       ORDER BY g.id, u.urutan, u.id, h.tipe_layanan`
    )
    .all(...params) as Harga[];
}

export function ambilHargaAktif(
  db: Database,
  ukuranTabungId: number,
  tipeLayanan: TipeLayanan
): Harga | null {
  return (
    (db
      .query(
        `SELECT h.* FROM harga h
         JOIN ukuran_tabung u ON u.id = h.ukuran_tabung_id
         JOIN gas g ON g.id = u.gas_id
         WHERE h.ukuran_tabung_id = ? AND h.tipe_layanan = ? AND h.aktif = 1 AND u.aktif = 1 AND g.aktif = 1`
      )
      .get(ukuranTabungId, tipeLayanan) as Harga | null) ?? null
  );
}

export function tetapkanHarga(
  db: Database,
  input: { ukuran_tabung_id: number; tipe_layanan: TipeLayanan; nominal: number }
): number {
  const ukuran = ambilUkuran(db, input.ukuran_tabung_id);
  const gas = ambilGas(db, ukuran.gas_id);
  if (!ukuran.aktif || !gas.aktif) {
    throw new AppError(
      `Ukuran Tabung "${gas.nama} — ${ukuran.label}" sudah nonaktif`,
      { status: 422, kode: "master_tidak_aktif" }
    );
  }
  const ada = db
    .query("SELECT id FROM harga WHERE ukuran_tabung_id = ? AND tipe_layanan = ?")
    .get(input.ukuran_tabung_id, input.tipe_layanan) as { id: number } | null;
  if (ada) {
    db.query("UPDATE harga SET nominal = ?, aktif = 1, diubah_at = ? WHERE id = ?").run(
      input.nominal,
      nowIso(),
      ada.id
    );
    return ada.id;
  }
  const res = db
    .query(
      "INSERT INTO harga (ukuran_tabung_id, tipe_layanan, nominal, aktif, diubah_at) VALUES (?, ?, ?, 1, ?)"
    )
    .run(input.ukuran_tabung_id, input.tipe_layanan, input.nominal, nowIso());
  return Number(res.lastInsertRowid);
}

export function ubahNominalHarga(db: Database, id: number, nominal: number): void {
  const ada = db.query("SELECT id FROM harga WHERE id = ?").get(id);
  if (!ada) throw new AppError("Harga tidak ditemukan", 404);
  db.query("UPDATE harga SET nominal = ?, diubah_at = ? WHERE id = ?").run(nominal, nowIso(), id);
}

export function aturAktifHarga(db: Database, id: number, aktif: boolean): void {
  const ada = db.query("SELECT id FROM harga WHERE id = ?").get(id);
  if (!ada) throw new AppError("Harga tidak ditemukan", 404);
  db.query("UPDATE harga SET aktif = ?, diubah_at = ? WHERE id = ?").run(
    aktif ? 1 : 0,
    nowIso(),
    id
  );
}

export interface MetodeBayar {
  id: number;
  nama: string;
  aktif: number;
  created_at: string;
}

export function daftarMetodeBayar(
  db: Database,
  opsi: { aktifSaja?: boolean } = {}
): MetodeBayar[] {
  const sql = opsi.aktifSaja
    ? "SELECT * FROM metode_bayar WHERE aktif = 1 ORDER BY id"
    : "SELECT * FROM metode_bayar ORDER BY id";
  return db.query(sql).all() as MetodeBayar[];
}

export function ambilMetodeBayar(db: Database, id: number): MetodeBayar {
  const row = db.query("SELECT * FROM metode_bayar WHERE id = ?").get(id) as MetodeBayar | null;
  if (!row) throw new AppError("Metode Bayar tidak ditemukan", 404);
  return row;
}

export function tambahMetodeBayar(db: Database, nama: string): number {
  const bersih = nama.trim();
  const dup = db.query("SELECT id FROM metode_bayar WHERE nama = ? COLLATE NOCASE").get(bersih);
  if (dup) throw new AppError(`Metode Bayar dengan nama "${bersih}" sudah ada`);
  const res = db
    .query("INSERT INTO metode_bayar (nama, aktif, created_at) VALUES (?, 1, ?)")
    .run(bersih, nowIso());
  return Number(res.lastInsertRowid);
}

export function ubahMetodeBayar(db: Database, id: number, nama: string): void {
  const row = ambilMetodeBayar(db, id);
  const bersih = nama.trim();
  const dup = db
    .query("SELECT id FROM metode_bayar WHERE nama = ? COLLATE NOCASE AND id != ?")
    .get(bersih, id);
  if (dup) throw new AppError(`Metode Bayar dengan nama "${bersih}" sudah ada`);
  db.query("UPDATE metode_bayar SET nama = ? WHERE id = ?").run(bersih, row.id);
}

export function aturAktifMetodeBayar(db: Database, id: number, aktif: boolean): void {
  ambilMetodeBayar(db, id);
  db.query("UPDATE metode_bayar SET aktif = ? WHERE id = ?").run(aktif ? 1 : 0, id);
}

export function hapusMetodeBayar(db: Database, id: number): void {
  const row = ambilMetodeBayar(db, id);
  const dipakai = db
    .query(
      `SELECT 1 AS ada FROM pembayaran WHERE metode_bayar_id = ?1
       UNION ALL SELECT 1 FROM pembelian_supplier WHERE metode_bayar_id = ?1 LIMIT 1`
    )
    .get(id);
  if (dipakai) {
    throw new AppError(
      `Metode Bayar "${row.nama}" sudah direferensikan dan tidak dapat dihapus. Nonaktifkan saja.`
    );
  }
  db.query("DELETE FROM metode_bayar WHERE id = ?").run(id);
}

export interface KategoriBiaya {
  id: number;
  nama: string;
  aktif: number;
  created_at: string;
}

export function daftarKategoriBiaya(
  db: Database,
  opsi: { aktifSaja?: boolean } = {}
): KategoriBiaya[] {
  const sql = opsi.aktifSaja
    ? "SELECT * FROM kategori_biaya WHERE aktif = 1 ORDER BY id"
    : "SELECT * FROM kategori_biaya ORDER BY id";
  return db.query(sql).all() as KategoriBiaya[];
}

export function ambilKategoriBiaya(db: Database, id: number): KategoriBiaya {
  const row = db.query("SELECT * FROM kategori_biaya WHERE id = ?").get(id) as KategoriBiaya | null;
  if (!row) throw new AppError("Kategori Biaya tidak ditemukan", 404);
  return row;
}

export function tambahKategoriBiaya(db: Database, nama: string): number {
  const bersih = nama.trim();
  const dup = db
    .query("SELECT id FROM kategori_biaya WHERE nama = ? COLLATE NOCASE")
    .get(bersih);
  if (dup) throw new AppError(`Kategori Biaya dengan nama "${bersih}" sudah ada`);
  const res = db
    .query("INSERT INTO kategori_biaya (nama, aktif, created_at) VALUES (?, 1, ?)")
    .run(bersih, nowIso());
  return Number(res.lastInsertRowid);
}

export function ubahKategoriBiaya(db: Database, id: number, nama: string): void {
  const row = ambilKategoriBiaya(db, id);
  const bersih = nama.trim();
  const dup = db
    .query("SELECT id FROM kategori_biaya WHERE nama = ? COLLATE NOCASE AND id != ?")
    .get(bersih, id);
  if (dup) throw new AppError(`Kategori Biaya dengan nama "${bersih}" sudah ada`);
  db.query("UPDATE kategori_biaya SET nama = ? WHERE id = ?").run(bersih, row.id);
}

export function aturAktifKategoriBiaya(db: Database, id: number, aktif: boolean): void {
  ambilKategoriBiaya(db, id);
  db.query("UPDATE kategori_biaya SET aktif = ? WHERE id = ?").run(aktif ? 1 : 0, id);
}

export function hapusKategoriBiaya(db: Database, id: number): void {
  const row = ambilKategoriBiaya(db, id);
  const dipakai = db.query("SELECT 1 AS ada FROM biaya_operasional WHERE kategori_biaya_id = ? LIMIT 1").get(id);
  if (dipakai) {
    throw new AppError(
      `Kategori Biaya "${row.nama}" sudah direferensikan dan tidak dapat dihapus. Nonaktifkan saja.`
    );
  }
  db.query("DELETE FROM kategori_biaya WHERE id = ?").run(id);
}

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

export interface Supplier {
  id: number;
  nama: string;
  no_hp: string | null;
  catatan: string | null;
  aktif: number;
  created_at: string;
}

export function daftarSupplier(
  db: Database,
  opsi: { aktifSaja?: boolean } = {}
): Supplier[] {
  const sql = opsi.aktifSaja
    ? "SELECT * FROM supplier WHERE aktif = 1 ORDER BY id"
    : "SELECT * FROM supplier ORDER BY id";
  return db.query(sql).all() as Supplier[];
}

export function ambilSupplier(db: Database, id: number): Supplier {
  const row = db.query("SELECT * FROM supplier WHERE id = ?").get(id) as Supplier | null;
  if (!row) throw new AppError("Supplier tidak ditemukan", 404);
  return row;
}

export function tambahSupplier(
  db: Database,
  input: { nama: string; no_hp: string | null; catatan: string | null }
): number {
  const res = db
    .query("INSERT INTO supplier (nama, no_hp, catatan, aktif, created_at) VALUES (?, ?, ?, 1, ?)")
    .run(input.nama.trim(), input.no_hp, input.catatan, nowIso());
  return Number(res.lastInsertRowid);
}

export function ubahSupplier(
  db: Database,
  id: number,
  input: { nama: string; no_hp: string | null; catatan: string | null }
): void {
  ambilSupplier(db, id);
  db.query("UPDATE supplier SET nama = ?, no_hp = ?, catatan = ? WHERE id = ?").run(
    input.nama.trim(),
    input.no_hp,
    input.catatan,
    id
  );
}

export function aturAktifSupplier(db: Database, id: number, aktif: boolean): void {
  ambilSupplier(db, id);
  db.query("UPDATE supplier SET aktif = ? WHERE id = ?").run(aktif ? 1 : 0, id);
}

export function hapusSupplier(db: Database, id: number): void {
  const row = ambilSupplier(db, id);
  const dipakai = db
    .query("SELECT 1 AS ada FROM pembelian_supplier WHERE supplier_id = ? LIMIT 1")
    .get(id);
  if (dipakai) {
    throw new AppError(
      `Supplier "${row.nama}" sudah direferensikan dan tidak dapat dihapus. Nonaktifkan saja.`
    );
  }
  db.query("DELETE FROM supplier WHERE id = ?").run(id);
}
