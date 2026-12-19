import { describe, expect, test } from "bun:test";
import { openDb } from "../src/toko/db";
import { buatApp, kirimForm } from "./helpers";

describe("Infrastruktur keamanan dan skema", () => {
  test("password Pemilik tersimpan sebagai hash argon2id dan foreign key menolak referensi tidak valid", async () => {
    const db = openDb(":memory:");
    const { app } = buatApp(db);
    await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    const baris = db.query("SELECT password_hash FROM pemilik WHERE id = 1").get() as {
      password_hash: string;
    };
    expect(baris.password_hash.startsWith("$argon2id$")).toBe(true);
    expect(() =>
      db.run(
        "INSERT INTO ukuran_tabung (gas_id, label, satuan, urutan, aktif, created_at) VALUES (999, '5 kg', 'kg', 1, 1, '2026-01-01')"
      )
    ).toThrow();
    db.close();
  });
});
