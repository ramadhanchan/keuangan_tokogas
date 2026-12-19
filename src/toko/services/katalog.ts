import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";
import type { TipeLayanan } from "../lib/domain";

export interface Gas {
  id: number;
  nama: string;
  aktif: number;
  created_at: string;
}

export interface UkuranTabung {
  id: number;
  gas_id: number;
  label: string;
  satuan: "m3" | "kg" | "liter";
  urutan: number;
  aktif: number;
  created_at: string;
  gas_nama?: string;
}

export function daftarGas(db: Database, opsi: { aktifSaja?: boolean } = {}): Gas[] {
  const sql = opsi.aktifSaja
    ? "SELECT * FROM gas WHERE aktif = 1 ORDER BY id"
    : "SELECT * FROM gas ORDER BY id";
  return db.query(sql).all() as Gas[];
}

export function ambilGas(db: Database, id: number): Gas {
  const row = db.query("SELECT * FROM gas WHERE id = ?").get(id) as Gas | null;
  if (!row) throw new AppError("Gas tidak ditemukan", 404);
  return row;
}

export function tambahGas(db: Database, nama: string): number {
  const bersih = nama.trim();
  const duplikat = db.query("SELECT id FROM gas WHERE nama = ? COLLATE NOCASE").get(bersih);
  if (duplikat) throw new AppError(`Gas dengan nama "${bersih}" sudah ada`);
  const res = db
    .query("INSERT INTO gas (nama, aktif, created_at) VALUES (?, 1, ?)")
    .run(bersih, nowIso());
  return Number(res.lastInsertRowid);
}

export function ubahGas(db: Database, id: number, nama: string): void {
  const gas = ambilGas(db, id);
  const bersih = nama.trim();
  const duplikat = db
    .query("SELECT id FROM gas WHERE nama = ? COLLATE NOCASE AND id != ?")
    .get(bersih, id);
  if (duplikat) throw new AppError(`Gas dengan nama "${bersih}" sudah ada`);
  db.query("UPDATE gas SET nama = ? WHERE id = ?").run(bersih, gas.id);
}

export function aturAktifGas(db: Database, id: number, aktif: boolean): void {
  ambilGas(db, id);
  db.query("UPDATE gas SET aktif = ? WHERE id = ?").run(aktif ? 1 : 0, id);
}

export function hapusGas(db: Database, id: number): void {
  const gas = ambilGas(db, id);
  const dipakai = db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ? LIMIT 1").get(id);
  if (dipakai) {
    throw new AppError(
      `Gas "${gas.nama}" sudah dipakai pada Ukuran Tabung dan tidak dapat dihapus. Nonaktifkan saja.`
    );
  }
  db.query("DELETE FROM gas WHERE id = ?").run(id);
}

export function daftarUkuran(
  db: Database,
  opsi: { gasId?: number; aktifSaja?: boolean } = {}
): UkuranTabung[] {
  const syarat: string[] = [];
  const params: (number | string)[] = [];
  if (opsi.gasId) {
    syarat.push("u.gas_id = ?");
    params.push(opsi.gasId);
  }
  if (opsi.aktifSaja) syarat.push("u.aktif = 1 AND g.aktif = 1");
  const where = syarat.length ? `WHERE ${syarat.join(" AND ")}` : "";
  return db
    .query(
      `SELECT u.*, g.nama AS gas_nama FROM ukuran_tabung u JOIN gas g ON g.id = u.gas_id ${where} ORDER BY g.id, u.urutan, u.id`
    )
    .all(...params) as UkuranTabung[];
}

export function ambilUkuran(db: Database, id: number): UkuranTabung {
  const row = db
    .query(
      "SELECT u.*, g.nama AS gas_nama FROM ukuran_tabung u JOIN gas g ON g.id = u.gas_id WHERE u.id = ?"
    )
    .get(id) as UkuranTabung | null;
  if (!row) throw new AppError("Ukuran Tabung tidak ditemukan", 404);
  return row;
}

function pastikanLabelUnik(db: Database, gasId: number, label: string, kecualiId?: number) {
  const duplikat = db
    .query(
      "SELECT id FROM ukuran_tabung WHERE gas_id = ? AND label = ? COLLATE NOCASE AND id != ?"
    )
    .get(gasId, label, kecualiId ?? 0);
  if (duplikat) {
    throw new AppError(`Ukuran Tabung dengan label "${label}" sudah ada pada Gas ini`);
  }
}

export function tambahUkuran(
  db: Database,
  input: { gas_id: number; label: string; satuan: "m3" | "kg" | "liter"; urutan: number }
): number {
  const gas = ambilGas(db, input.gas_id);
  if (!gas.aktif) {
    throw new AppError(`Gas "${gas.nama}" tidak aktif`, {
      status: 422,
      kode: "master_tidak_aktif"
    });
  }
  pastikanLabelUnik(db, gas.id, input.label);
  const jalankan = db.transaction(() => {
    const res = db
      .query(
        "INSERT INTO ukuran_tabung (gas_id, label, satuan, urutan, aktif, created_at) VALUES (?, ?, ?, ?, 1, ?)"
      )
      .run(gas.id, input.label.trim(), input.satuan, input.urutan, nowIso());
    const id = Number(res.lastInsertRowid);
    db.query("INSERT INTO stok_balance (ukuran_tabung_id, qty_isi, qty_kosong) VALUES (?, 0, 0)").run(
      id
    );
    db.query(
      "INSERT INTO hpp_pool (ukuran_tabung_id, total_qty, total_nilai, avg_cost) VALUES (?, 0, 0, 0)"
    ).run(id);
    return id;
  });
  return jalankan();
}

export function ubahUkuran(
  db: Database,
  id: number,
  input: { label: string; satuan: "m3" | "kg" | "liter"; urutan: number }
): void {
  const ukuran = ambilUkuran(db, id);
  pastikanLabelUnik(db, ukuran.gas_id, input.label, id);
  db.query("UPDATE ukuran_tabung SET label = ?, satuan = ?, urutan = ? WHERE id = ?").run(
    input.label.trim(),
    input.satuan,
    input.urutan,
    id
  );
}

export function aturAktifUkuran(db: Database, id: number, aktif: boolean): void {
  ambilUkuran(db, id);
  db.query("UPDATE ukuran_tabung SET aktif = ? WHERE id = ?").run(aktif ? 1 : 0, id);
}

export function hapusUkuran(db: Database, id: number): void {
  const ukuran = ambilUkuran(db, id);
  const referensi = db
    .query(
      `SELECT 1 AS ada FROM harga WHERE ukuran_tabung_id = ?1
       UNION ALL SELECT 1 FROM transaksi_item WHERE ukuran_tabung_id = ?1
       UNION ALL SELECT 1 FROM pembelian_item WHERE ukuran_tabung_id = ?1
       UNION ALL SELECT 1 FROM stok_movement WHERE ukuran_tabung_id = ?1 LIMIT 1`
    )
    .get(id);
  if (referensi) {
    throw new AppError(
      `Ukuran Tabung "${ukuran.label}" sudah direferensikan dan tidak dapat dihapus. Nonaktifkan saja.`
    );
  }
  const jalankan = db.transaction(() => {
    db.query("DELETE FROM stok_balance WHERE ukuran_tabung_id = ?").run(id);
    db.query("DELETE FROM hpp_pool WHERE ukuran_tabung_id = ?").run(id);
    db.query("DELETE FROM ukuran_tabung WHERE id = ?").run(id);
  });
  jalankan();
}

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
