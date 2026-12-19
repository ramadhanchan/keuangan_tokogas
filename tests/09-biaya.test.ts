import { describe, expect, test } from "bun:test";
import {
  buatApp,
  buatPemilikDanLogin,
  cariIdKategori,
  htmlHalaman,
  kirimForm,
  nilaiAtribut,
  tagsDenganAtribut
} from "./helpers";
import { tanggalHariIni } from "../src/toko/lib/format";

describe("Biaya Operasional", () => {
  test("Pemilik dapat mencatat Biaya Operasional dan melihatnya sesuai periode", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const kategoriId = await cariIdKategori(app, cookie, "Bensin/Uang Jalan");

    const res = await kirimForm(
      app,
      "/biaya",
      {
        tanggal: "2026-12-19",
        kategori_biaya_id: String(kategoriId),
        nominal: "25000",
        catatan: "Isi bensin motor"
      },
      cookie
    );
    expect(res.status).toBe(303);

    const html = await htmlHalaman(app, "/biaya", cookie);
    const baris = tagsDenganAtribut(html, "data-biaya-id");
    expect(baris.length).toBe(1);
    expect(nilaiAtribut(baris[0]!, "data-kategori-biaya-id")).toBe(String(kategoriId));
    expect(nilaiAtribut(baris[0]!, "data-nominal")).toBe("25000");
    expect(nilaiAtribut(baris[0]!, "data-tanggal")).toBe("2026-12-19");
    expect(html).toContain("Bensin/Uang Jalan");
    expect(html).toContain("25.000");
    expect(html).toContain("Isi bensin motor");

    const htmlFilter = await htmlHalaman(
      app,
      "/biaya?dari=2026-12-01&sampai=2026-12-31",
      cookie
    );
    expect(htmlFilter).toContain("Isi bensin motor");
    const htmlLuar = await htmlHalaman(
      app,
      "/biaya?dari=2026-11-01&sampai=2026-11-30",
      cookie
    );
    expect(htmlLuar).not.toContain("Isi bensin motor");
    expect(tagsDenganAtribut(htmlLuar, "data-biaya-id").length).toBe(0);
  });

  test("nominal nol, negatif, atau bukan angka ditolak dengan pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const kategoriId = await cariIdKategori(app, cookie, "Lain-lain");

    for (const nominal of ["0", "-1000", "abc", "100.5"]) {
      const res = await kirimForm(
        app,
        "/biaya",
        { tanggal: "2026-12-19", kategori_biaya_id: String(kategoriId), nominal },
        cookie
      );
      expect(res.status).toBe(422);
      const teks = await res.text();
      expect(teks).toMatch(/minimal 1|angka bulat/);
    }
    const html = await htmlHalaman(app, "/biaya", cookie);
    expect(tagsDenganAtribut(html, "data-biaya-id").length).toBe(0);
  });

  test("kategori nonaktif tidak bisa dipilih pada formulir dan ditolak server", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const kategoriId = await cariIdKategori(app, cookie, "Servis Kendaraan");
    await kirimForm(app, `/pengaturan/kategori-biaya/${kategoriId}/nonaktifkan`, {}, cookie);

    const html = await htmlHalaman(app, "/biaya", cookie);
    expect(html).not.toContain(`<option value="${kategoriId}">Servis Kendaraan</option>`);

    const res = await kirimForm(
      app,
      "/biaya",
      { tanggal: "2026-12-19", kategori_biaya_id: String(kategoriId), nominal: "50000" },
      cookie
    );
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("tidak aktif");
  });

  test("kategori wajib dipilih dan tanggal default mengikuti zona Asia/Jakarta", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    const tanpaKategori = await kirimForm(
      app,
      "/biaya",
      { tanggal: "2026-12-19", kategori_biaya_id: "", nominal: "10000" },
      cookie
    );
    expect(tanpaKategori.status).toBe(422);
    expect(await tanpaKategori.text()).toContain("Kategori Biaya");

    const html = await htmlHalaman(app, "/biaya", cookie);
    expect(html).toContain(`value="${tanggalHariIni()}"`);
    expect(tagsDenganAtribut(html, "data-biaya-id").length).toBe(0);
  });
});
