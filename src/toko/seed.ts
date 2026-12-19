import type { Database } from "bun:sqlite";
import { nowIso } from "./db";

const GAS_AWAL = ["O2", "CO2", "Argon", "Nitrogen", "Armmix", "C2H2", "LPG"];
const METODE_BAYAR_AWAL = ["Tunai", "Transfer", "QRIS"];
const KATEGORI_BIAYA_AWAL = [
  "Bensin/Uang Jalan",
  "Servis Kendaraan",
  "Listrik & Utilitas",
  "Kejadian Tak Terduga",
  "Lain-lain"
];

export function seed(db: Database): void {
  const jalankan = db.transaction(() => {
    const waktu = nowIso();
    for (const nama of GAS_AWAL) {
      db.query("INSERT OR IGNORE INTO gas (nama, aktif, created_at) VALUES (?, 1, ?)").run(
        nama,
        waktu
      );
    }
    for (const nama of METODE_BAYAR_AWAL) {
      db.query("INSERT OR IGNORE INTO metode_bayar (nama, aktif, created_at) VALUES (?, 1, ?)").run(
        nama,
        waktu
      );
    }
    for (const nama of KATEGORI_BIAYA_AWAL) {
      db.query(
        "INSERT OR IGNORE INTO kategori_biaya (nama, aktif, created_at) VALUES (?, 1, ?)"
      ).run(nama, waktu);
    }
    const umum = db.query("SELECT id FROM pelanggan WHERE umum = 1").get();
    if (!umum) {
      db.query(
        "INSERT INTO pelanggan (nama, no_hp, alamat, catatan, umum, aktif, created_at) VALUES (?, NULL, NULL, NULL, 1, 1, ?)"
      ).run("Pelanggan Umum", waktu);
    }
  });
  jalankan();
}
