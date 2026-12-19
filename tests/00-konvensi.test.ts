import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");

function berkasDi(folder: string, filter: (nama: string) => boolean): { nama: string; isi: string }[] {
  return readdirSync(folder)
    .filter(filter)
    .map((nama) => ({ nama, isi: readFileSync(join(folder, nama), "utf8") }));
}

describe("Konvensi mekanis", () => {
  test("test perilaku tidak mengakses tabel aplikasi langsung", () => {
    const dikecualikan = new Set(["00-infrastruktur.test.ts", "00-konvensi.test.ts"]);
    const pelanggaran: string[] = [];
    for (const berkas of berkasDi(join(ROOT, "tests"), (n) => n.endsWith(".ts") && !dikecualikan.has(n))) {
      berkas.isi.split("\n").forEach((baris, i) => {
        if ((baris.includes(".query(") || baris.includes(".run(")) && !baris.includes("PRAGMA")) {
          pelanggaran.push(`${berkas.nama}:${i + 1}: ${baris.trim()}`);
        }
      });
    }
    expect(pelanggaran).toEqual([]);
  });

  test("validasi Zod di route memakai pesan Bahasa Indonesia atau helper bersama", () => {
    const pelanggaran: string[] = [];
    for (const berkas of berkasDi(join(ROOT, "src/toko/routes"), (n) => /\.(ts|tsx)$/.test(n))) {
      const tanpaPesanCoerce = berkas.isi.match(/\.coerce\.number\((?!\s*\{\s*error:)/g) ?? [];
      for (const _ of tanpaPesanCoerce) {
        pelanggaran.push(`${berkas.nama}: .coerce.number tanpa { error: ... }`);
      }
      const maxTanpaPesan = berkas.isi.match(/(?<!Math)\.max\(\s*\d+\s*\)/g) ?? [];
      for (const potongan of maxTanpaPesan) {
        pelanggaran.push(`${berkas.nama}: ${potongan} tanpa pesan`);
      }
    }
    expect(pelanggaran).toEqual([]);
  });
});
