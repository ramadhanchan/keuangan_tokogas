import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import type { MutasiPembelian } from "../lib/domain";
import { buatKondisiQuery, klausaWhere, tambahFilterRentangTanggal } from "../lib/filter";
import { ambilGas, ambilUkuran } from "./katalog";
import { ambilMetodeBayar, ambilSupplier } from "./referensi";
import { catatPergerakan } from "./stok";

export interface ItemPembelianInput {
  ukuran_tabung_id: number;
  mutasi: MutasiPembelian;
  qty: number;
  harga_beli: number;
}

export interface PembelianInput {
  tanggal: string;
  supplier_id: number;
  metode_bayar_id: number;
  catatan?: string | null;
  items: ItemPembelianInput[];
}

export interface Pembelian {
  id: number;
  tanggal: string;
  supplier_id: number;
  metode_bayar_id: number;
  catatan: string | null;
  total: number;
  created_at: string;
  supplier_nama?: string;
  metode_nama?: string;
}

export interface PembelianItem {
  id: number;
  pembelian_id: number;
  ukuran_tabung_id: number;
  mutasi: MutasiPembelian;
  qty: number;
  harga_beli: number;
  subtotal: number;
  ukuran_label?: string;
  satuan?: string;
  gas_nama?: string;
}

export function catatPembelian(db: Database, input: PembelianInput): number {
  if (!input.items.length) throw new AppError("Minimal satu item Pembelian Supplier harus diisi");
  const supplier = ambilSupplier(db, input.supplier_id);
  if (!supplier.aktif) throw new AppError("Supplier tidak aktif");
  const metode = ambilMetodeBayar(db, input.metode_bayar_id);
  if (!metode.aktif) throw new AppError("Metode Bayar tidak aktif");
  for (const item of input.items) {
    const ukuran = ambilUkuran(db, item.ukuran_tabung_id);
    const gas = ambilGas(db, ukuran.gas_id);
    if (!ukuran.aktif || !gas.aktif) {
      throw new AppError(
        `Ukuran Tabung "${gas.nama} — ${ukuran.label}" sudah nonaktif`,
        { status: 422, kode: "master_tidak_aktif" }
      );
    }
    if (item.qty <= 0) throw new AppError("Qty harus lebih dari 0");
    if (item.harga_beli < 0) throw new AppError("Harga Beli minimal 0");
  }
  const total = input.items.reduce((a, i) => a + i.qty * i.harga_beli, 0);

  const jalankan = db.transaction(() => {
    const res = db
      .query(
        `INSERT INTO pembelian_supplier (tanggal, supplier_id, metode_bayar_id, catatan, total, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.tanggal,
        supplier.id,
        metode.id,
        input.catatan ?? null,
        total,
        nowIso()
      );
    const pembelianId = Number(res.lastInsertRowid);

    for (const item of input.items) {
      const subtotal = item.qty * item.harga_beli;
      db.query(
        `INSERT INTO pembelian_item (pembelian_id, ukuran_tabung_id, mutasi, qty, harga_beli, subtotal)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(pembelianId, item.ukuran_tabung_id, item.mutasi, item.qty, item.harga_beli, subtotal);

      let deltaIsi = 0;
      let deltaKosong = 0;
      if (item.mutasi === "isi_masuk") {
        deltaIsi = item.qty;
      } else if (item.mutasi === "kosong_ke_isi") {
        deltaIsi = item.qty;
        deltaKosong = -item.qty;
      } else {
        deltaKosong = item.qty;
      }
      catatPergerakan(db, {
        ukuran_tabung_id: item.ukuran_tabung_id,
        tanggal: input.tanggal,
        delta_isi: deltaIsi,
        delta_kosong: deltaKosong,
        sumber: "pembelian_supplier",
        referensi: `pembelian:${pembelianId}`,
        catatan: input.catatan ?? null,
        pesanGagal:
          item.mutasi === "kosong_ke_isi"
            ? "Stok Kosong tidak mencukupi untuk mutasi Kosong→Isi"
            : undefined
      });

      if (item.mutasi === "isi_masuk" || item.mutasi === "kosong_ke_isi") {
        const pool = db
          .query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?")
          .get(item.ukuran_tabung_id) as {
          total_qty: number;
          total_nilai: number;
        } | null;
        const totalQty = (pool?.total_qty ?? 0) + item.qty;
        const totalNilai = (pool?.total_nilai ?? 0) + subtotal;
        const avg = totalQty > 0 ? totalNilai / totalQty : 0;
        db.query(
          `INSERT INTO hpp_pool (ukuran_tabung_id, total_qty, total_nilai, avg_cost)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(ukuran_tabung_id) DO UPDATE SET
             total_qty = excluded.total_qty,
             total_nilai = excluded.total_nilai,
             avg_cost = excluded.avg_cost`
        ).run(item.ukuran_tabung_id, totalQty, totalNilai, avg);
      }
    }
    return pembelianId;
  });
  return jalankan();
}

export function daftarPembelian(
  db: Database,
  opsi: { dari?: string; sampai?: string } = {}
): Pembelian[] {
  const kondisi = buatKondisiQuery();
  tambahFilterRentangTanggal(kondisi, "p.tanggal", opsi);
  return db
    .query(
      `SELECT p.*, s.nama AS supplier_nama, m.nama AS metode_nama
       FROM pembelian_supplier p
       JOIN supplier s ON s.id = p.supplier_id
       JOIN metode_bayar m ON m.id = p.metode_bayar_id
       ${klausaWhere(kondisi)}
       ORDER BY p.tanggal DESC, p.id DESC`
    )
    .all(...kondisi.params) as Pembelian[];
}

export function totalPembelianPeriode(db: Database, dari: string, sampai: string): number {
  return (db
    .query(
      "SELECT COALESCE(SUM(total), 0) AS total FROM pembelian_supplier WHERE tanggal BETWEEN ? AND ?"
    )
    .get(dari, sampai) as { total: number }).total;
}

export function ambilPembelian(
  db: Database,
  id: number
): { pembelian: Pembelian; items: PembelianItem[] } {
  const pembelian = db
    .query(
      `SELECT p.*, s.nama AS supplier_nama, m.nama AS metode_nama
       FROM pembelian_supplier p
       JOIN supplier s ON s.id = p.supplier_id
       JOIN metode_bayar m ON m.id = p.metode_bayar_id
       WHERE p.id = ?`
    )
    .get(id) as Pembelian | null;
  if (!pembelian) throw new AppError("Pembelian Supplier tidak ditemukan", 404);
  const items = db
    .query(
      `SELECT pi.*, u.label AS ukuran_label, u.satuan, g.nama AS gas_nama
       FROM pembelian_item pi
       JOIN ukuran_tabung u ON u.id = pi.ukuran_tabung_id
       JOIN gas g ON g.id = u.gas_id
       WHERE pi.pembelian_id = ?
       ORDER BY pi.id`
    )
    .all(id) as PembelianItem[];
  return { pembelian, items };
}

export function ambilHpp(db: Database, ukuranTabungId: number): number {
  const row = db
    .query("SELECT avg_cost FROM hpp_pool WHERE ukuran_tabung_id = ?")
    .get(ukuranTabungId) as { avg_cost: number } | null;
  return row?.avg_cost ?? 0;
}

export function hppSemua(db: Database): Map<number, number> {
  const rows = db
    .query("SELECT ukuran_tabung_id, avg_cost FROM hpp_pool")
    .all() as { ukuran_tabung_id: number; avg_cost: number }[];
  return new Map(rows.map((r) => [r.ukuran_tabung_id, r.avg_cost]));
}
