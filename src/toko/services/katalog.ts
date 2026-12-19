import type { Database } from "bun:sqlite";
import { AppError } from "../errors";
import { nowIso } from "../db";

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
