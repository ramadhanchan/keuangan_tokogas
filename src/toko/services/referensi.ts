import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";

export interface MasterNama {
  id: number;
  nama: string;
  aktif: number;
  created_at: string;
}

export type MetodeBayar = MasterNama;
export type KategoriBiaya = MasterNama;

type TabelNamaMaster = "metode_bayar" | "kategori_biaya";

const KONFIG_NAMA_MASTER: Record<TabelNamaMaster, { label: string; referensiSql: string }> = {
  metode_bayar: {
    label: "Metode Bayar",
    referensiSql: `SELECT 1 AS ada FROM pembayaran WHERE metode_bayar_id = ?1
                   UNION ALL SELECT 1 FROM pembelian_supplier WHERE metode_bayar_id = ?1 LIMIT 1`
  },
  kategori_biaya: {
    label: "Kategori Biaya",
    referensiSql: `SELECT 1 AS ada FROM biaya_operasional WHERE kategori_biaya_id = ?1 LIMIT 1`
  }
};

function daftarNamaMaster(
  db: Database,
  tabel: TabelNamaMaster,
  opsi: { aktifSaja?: boolean } = {}
): MasterNama[] {
  const sql = opsi.aktifSaja
    ? `SELECT * FROM ${tabel} WHERE aktif = 1 ORDER BY id`
    : `SELECT * FROM ${tabel} ORDER BY id`;
  return db.query(sql).all() as MasterNama[];
}

function ambilNamaMaster(db: Database, tabel: TabelNamaMaster, id: number): MasterNama {
  const row = db.query(`SELECT * FROM ${tabel} WHERE id = ?`).get(id) as MasterNama | null;
  if (!row) throw new AppError(`${KONFIG_NAMA_MASTER[tabel].label} tidak ditemukan`, 404);
  return row;
}

function tambahNamaMaster(db: Database, tabel: TabelNamaMaster, nama: string): number {
  const label = KONFIG_NAMA_MASTER[tabel].label;
  const bersih = nama.trim();
  const dup = db
    .query(`SELECT id FROM ${tabel} WHERE nama = ? COLLATE NOCASE`)
    .get(bersih);
  if (dup) throw new AppError(`${label} dengan nama "${bersih}" sudah ada`);
  const res = db
    .query(`INSERT INTO ${tabel} (nama, aktif, created_at) VALUES (?, 1, ?)`)
    .run(bersih, nowIso());
  return Number(res.lastInsertRowid);
}

function ubahNamaMaster(db: Database, tabel: TabelNamaMaster, id: number, nama: string): void {
  const label = KONFIG_NAMA_MASTER[tabel].label;
  const row = ambilNamaMaster(db, tabel, id);
  const bersih = nama.trim();
  const dup = db
    .query(`SELECT id FROM ${tabel} WHERE nama = ? COLLATE NOCASE AND id != ?`)
    .get(bersih, id);
  if (dup) throw new AppError(`${label} dengan nama "${bersih}" sudah ada`);
  db.query(`UPDATE ${tabel} SET nama = ? WHERE id = ?`).run(bersih, row.id);
}

function aturAktifNamaMaster(
  db: Database,
  tabel: TabelNamaMaster,
  id: number,
  aktif: boolean
): void {
  ambilNamaMaster(db, tabel, id);
  db.query(`UPDATE ${tabel} SET aktif = ? WHERE id = ?`).run(aktif ? 1 : 0, id);
}

function hapusNamaMaster(db: Database, tabel: TabelNamaMaster, id: number): void {
  const label = KONFIG_NAMA_MASTER[tabel].label;
  const row = ambilNamaMaster(db, tabel, id);
  const dipakai = db.query(KONFIG_NAMA_MASTER[tabel].referensiSql).get(id);
  if (dipakai) {
    throw new AppError(
      `${label} "${row.nama}" sudah direferensikan dan tidak dapat dihapus. Nonaktifkan saja.`
    );
  }
  db.query(`DELETE FROM ${tabel} WHERE id = ?`).run(id);
}

export interface LayananNamaMaster {
  label: string;
  daftar: (opsi?: { aktifSaja?: boolean }) => MasterNama[];
  ambil: (id: number) => MasterNama;
  tambah: (nama: string) => number;
  ubah: (id: number, nama: string) => void;
  aturAktif: (id: number, aktif: boolean) => void;
  hapus: (id: number) => void;
}

export function layananNamaMaster(db: Database, tabel: TabelNamaMaster): LayananNamaMaster {
  return {
    label: KONFIG_NAMA_MASTER[tabel].label,
    daftar: (opsi) => daftarNamaMaster(db, tabel, opsi),
    ambil: (id) => ambilNamaMaster(db, tabel, id),
    tambah: (nama) => tambahNamaMaster(db, tabel, nama),
    ubah: (id, nama) => ubahNamaMaster(db, tabel, id, nama),
    aturAktif: (id, aktif) => aturAktifNamaMaster(db, tabel, id, aktif),
    hapus: (id) => hapusNamaMaster(db, tabel, id)
  };
}

export function daftarMetodeBayar(db: Database, opsi: { aktifSaja?: boolean } = {}): MetodeBayar[] {
  return daftarNamaMaster(db, "metode_bayar", opsi);
}

export function ambilMetodeBayar(db: Database, id: number): MetodeBayar {
  return ambilNamaMaster(db, "metode_bayar", id);
}

export function tambahMetodeBayar(db: Database, nama: string): number {
  return tambahNamaMaster(db, "metode_bayar", nama);
}

export function ubahMetodeBayar(db: Database, id: number, nama: string): void {
  ubahNamaMaster(db, "metode_bayar", id, nama);
}

export function aturAktifMetodeBayar(db: Database, id: number, aktif: boolean): void {
  aturAktifNamaMaster(db, "metode_bayar", id, aktif);
}

export function hapusMetodeBayar(db: Database, id: number): void {
  hapusNamaMaster(db, "metode_bayar", id);
}

export function daftarKategoriBiaya(
  db: Database,
  opsi: { aktifSaja?: boolean } = {}
): KategoriBiaya[] {
  return daftarNamaMaster(db, "kategori_biaya", opsi);
}

export function ambilKategoriBiaya(db: Database, id: number): KategoriBiaya {
  return ambilNamaMaster(db, "kategori_biaya", id);
}

export function tambahKategoriBiaya(db: Database, nama: string): number {
  return tambahNamaMaster(db, "kategori_biaya", nama);
}

export function ubahKategoriBiaya(db: Database, id: number, nama: string): void {
  ubahNamaMaster(db, "kategori_biaya", id, nama);
}

export function aturAktifKategoriBiaya(db: Database, id: number, aktif: boolean): void {
  aturAktifNamaMaster(db, "kategori_biaya", id, aktif);
}

export function hapusKategoriBiaya(db: Database, id: number): void {
  hapusNamaMaster(db, "kategori_biaya", id);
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
