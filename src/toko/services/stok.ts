import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import { ambilGas, ambilUkuran } from "./katalog";

export interface SaldoStok {
  ukuran_tabung_id: number;
  qty_isi: number;
  qty_kosong: number;
  ukuran_label?: string;
  satuan?: string;
  gas_nama?: string;
  gas_id?: number;
}

export interface PergerakanStok {
  id: number;
  ukuran_tabung_id: number;
  tanggal: string;
  delta_isi: number;
  delta_kosong: number;
  sumber: "transaksi" | "pembelian_supplier" | "penyesuaian";
  referensi: string | null;
  alasan: string | null;
  catatan: string | null;
  waktu: string;
  ukuran_label?: string;
  gas_nama?: string;
}

export function daftarSaldo(db: Database): SaldoStok[] {
  return db
    .query(
      `SELECT s.ukuran_tabung_id, s.qty_isi, s.qty_kosong, u.label AS ukuran_label, u.satuan,
              g.nama AS gas_nama, g.id AS gas_id
       FROM stok_balance s
       JOIN ukuran_tabung u ON u.id = s.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       ORDER BY g.id, u.urutan, u.id`
    )
    .all() as SaldoStok[];
}

export function ambilSaldo(db: Database, ukuranTabungId: number): SaldoStok {
  const row = db
    .query(
      `SELECT s.ukuran_tabung_id, s.qty_isi, s.qty_kosong, u.label AS ukuran_label, u.satuan,
              g.nama AS gas_nama, g.id AS gas_id
       FROM stok_balance s
       JOIN ukuran_tabung u ON u.id = s.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       WHERE s.ukuran_tabung_id = ?`
    )
    .get(ukuranTabungId) as SaldoStok | null;
  if (!row) {
    ambilUkuran(db, ukuranTabungId);
    throw new AppError("Saldo stok tidak ditemukan", 500);
  }
  return row;
}

export function catatPergerakan(
  db: Database,
  input: {
    ukuran_tabung_id: number;
    tanggal: string;
    delta_isi: number;
    delta_kosong: number;
    sumber: "transaksi" | "pembelian_supplier" | "penyesuaian";
    referensi?: string | null;
    alasan?: string | null;
    catatan?: string | null;
    pesanGagal?: string;
  }
): number {
  const saldo = ambilSaldo(db, input.ukuran_tabung_id);
  const isiBaru = saldo.qty_isi + input.delta_isi;
  const kosongBaru = saldo.qty_kosong + input.delta_kosong;
  if (isiBaru < 0) {
    throw new AppError(input.pesanGagal ?? "Stok Isi tidak mencukupi", {
      status: 409,
      kode: "stok_tidak_cukup"
    });
  }
  if (kosongBaru < 0) {
    throw new AppError(input.pesanGagal ?? "Stok Kosong tidak mencukupi", {
      status: 409,
      kode: "stok_tidak_cukup"
    });
  }
  if (input.delta_isi === 0 && input.delta_kosong === 0) return 0;
  db.query(
    "UPDATE stok_balance SET qty_isi = ?, qty_kosong = ? WHERE ukuran_tabung_id = ?"
  ).run(isiBaru, kosongBaru, input.ukuran_tabung_id);
  const res = db
    .query(
      `INSERT INTO stok_movement
       (ukuran_tabung_id, tanggal, delta_isi, delta_kosong, sumber, referensi, alasan, catatan, waktu)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.ukuran_tabung_id,
      input.tanggal,
      input.delta_isi,
      input.delta_kosong,
      input.sumber,
      input.referensi ?? null,
      input.alasan ?? null,
      input.catatan ?? null,
      nowIso()
    );
  return Number(res.lastInsertRowid);
}

export function sesuaikanStok(
  db: Database,
  input: {
    tanggal: string;
    ukuran_tabung_id: number;
    delta_isi: number;
    delta_kosong: number;
    alasan: string;
    catatan?: string | null;
  }
): number {
  const ukuran = ambilUkuran(db, input.ukuran_tabung_id);
  const gas = ambilGas(db, ukuran.gas_id);
  if (!ukuran.aktif || !gas.aktif) {
    throw new AppError(
      `Ukuran Tabung "${gas.nama} — ${ukuran.label}" sudah nonaktif`,
      { status: 422, kode: "master_tidak_aktif" }
    );
  }
  if (input.delta_isi === 0 && input.delta_kosong === 0) {
    throw new AppError("Isi minimal salah satu delta Stok Isi atau Stok Kosong");
  }
  const jalankan = db.transaction(() =>
    catatPergerakan(db, {
      ukuran_tabung_id: input.ukuran_tabung_id,
      tanggal: input.tanggal,
      delta_isi: input.delta_isi,
      delta_kosong: input.delta_kosong,
      sumber: "penyesuaian",
      referensi: null,
      alasan: input.alasan,
      catatan: input.catatan ?? null,
      pesanGagal: "Penyesuaian Stok ditolak: saldo tidak boleh negatif"
    })
  );
  return jalankan();
}

export function daftarPergerakan(
  db: Database,
  opsi: { dari?: string; sampai?: string; ukuranId?: number } = {}
): PergerakanStok[] {
  const syarat: string[] = [];
  const params: (string | number)[] = [];
  if (opsi.dari) {
    syarat.push("m.tanggal >= ?");
    params.push(opsi.dari);
  }
  if (opsi.sampai) {
    syarat.push("m.tanggal <= ?");
    params.push(opsi.sampai);
  }
  if (opsi.ukuranId) {
    syarat.push("m.ukuran_tabung_id = ?");
    params.push(opsi.ukuranId);
  }
  const where = syarat.length ? `WHERE ${syarat.join(" AND ")}` : "";
  return db
    .query(
      `SELECT m.*, u.label AS ukuran_label, g.nama AS gas_nama
       FROM stok_movement m
       JOIN ukuran_tabung u ON u.id = m.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       ${where}
       ORDER BY m.tanggal DESC, m.id DESC`
    )
    .all(...params) as PergerakanStok[];
}

export function totalNilaiStokIsi(db: Database): number {
  return (db
    .query(
      `SELECT COALESCE(SUM(s.qty_isi * COALESCE(h.avg_cost, 0)), 0) AS nilai
       FROM stok_balance s
       LEFT JOIN hpp_pool h ON h.ukuran_tabung_id = s.ukuran_tabung_id`
    )
    .get() as { nilai: number }).nilai;
}
