import { describe, expect, test } from "bun:test";
import {
  ambil,
  buatPemilikDanLogin,
  buatApp,
  cariIdGas,
  cariIdUkuran,
  htmlHalaman,
  kirimForm,
  saldoHttp,
  tagsDenganAtribut,
  tambahGas,
  tambahUkuran,
  nilaiAtribut
} from "./helpers";

function barisUkuranDariHalaman(html: string, ukuranId: number): string {
  const tag = tagsDenganAtribut(html, "data-ukuran-id").find(
    (t) => nilaiAtribut(t, "data-ukuran-id") === String(ukuranId)
  );
  if (!tag) throw new Error(`Baris ukuran ${ukuranId} tidak ditemukan`);
  return tag;
}

describe("Katalog Gas dan Ukuran Tabung", () => {
  test("tujuh Gas awal ter-seed secara idempoten", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const html = await htmlHalaman(app, "/pengaturan/gas", cookie);
    for (const nama of ["O2", "CO2", "Argon", "Nitrogen", "Armmix", "C2H2", "LPG"]) {
      expect(html).toContain(`data-nama="${nama}"`);
    }
    expect(tagsDenganAtribut(html, "data-gas-id").length).toBe(7);
  });

  test("Pemilik dapat menambah dan mengubah Gas serta duplikasi ditolak", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    await tambahGas(app, cookie, "Helium");
    let html = await htmlHalaman(app, "/pengaturan/gas", cookie);
    expect(html).toContain('data-nama="Helium"');

    const resDup = await kirimForm(app, "/pengaturan/gas", { nama: "helium" }, cookie);
    expect(resDup.status).toBe(422);
    expect(await resDup.text()).toContain("sudah ada");

    const resKosong = await kirimForm(app, "/pengaturan/gas", { nama: "  " }, cookie);
    expect(resKosong.status).toBe(422);
    expect(await resKosong.text()).toContain("wajib diisi");

    const idHelium = await cariIdGas(app, cookie, "Helium");
    const res = await kirimForm(app, `/pengaturan/gas/${idHelium}`, { nama: "Helium 99" }, cookie);
    expect(res.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/gas", cookie);
    expect(html).toContain('data-nama="Helium 99"');
    expect(html).not.toContain('data-nama="Helium"');
    const dup = await kirimForm(app, `/pengaturan/gas/${idHelium}`, { nama: "O2" }, cookie);
    expect(dup.status).toBe(422);
  });

  test("menonaktifkan Gas menyembunyikannya dari pilihan formulir baru tetapi riwayat tetap ada", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idLpg = await cariIdGas(app, cookie, "LPG");
    const res = await kirimForm(app, `/pengaturan/gas/${idLpg}/nonaktifkan`, {}, cookie);
    expect(res.status).toBe(303);

    const htmlGas = await htmlHalaman(app, "/pengaturan/gas", cookie);
    const baris = tagsDenganAtribut(htmlGas, "data-gas-id").find(
      (t) => nilaiAtribut(t, "data-gas-id") === String(idLpg)
    );
    expect(baris).toBeDefined();
    expect(nilaiAtribut(baris!, "data-nama")).toBe("LPG");
    expect(nilaiAtribut(baris!, "data-aktif")).toBe("0");

    const htmlUkuran = await htmlHalaman(app, "/pengaturan/ukuran", cookie);
    expect(htmlUkuran).not.toContain(`<option value="${idLpg}">LPG</option>`);
  });

  test("menambah, mengubah, menonaktifkan Ukuran Tabung per Gas dan menolak label ganda", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idO2 = await cariIdGas(app, cookie, "O2");

    const res = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "6 m3", satuan: "m3", urutan: "1" },
      cookie
    );
    expect(res.status).toBe(303);
    const ukuranId = await cariIdUkuran(app, cookie, "O2", "6 m3");
    let html = await htmlHalaman(app, "/pengaturan/ukuran", cookie);
    let baris = barisUkuranDariHalaman(html, ukuranId);
    expect(nilaiAtribut(baris, "data-label")).toBe("6 m3");
    expect(nilaiAtribut(baris, "data-satuan")).toBe("m3");

    const dup = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "6 m3", satuan: "m3", urutan: "2" },
      cookie
    );
    expect(dup.status).toBe(422);
    expect(await dup.text()).toContain("sudah ada");

    const ubah = await kirimForm(
      app,
      `/pengaturan/ukuran/${ukuranId}`,
      { label: "6 cubic", satuan: "liter", urutan: "3" },
      cookie
    );
    expect(ubah.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/ukuran", cookie);
    baris = barisUkuranDariHalaman(html, ukuranId);
    expect(nilaiAtribut(baris, "data-label")).toBe("6 cubic");
    expect(nilaiAtribut(baris, "data-satuan")).toBe("liter");
    expect(nilaiAtribut(baris, "data-urutan")).toBe("3");

    const nonaktif = await kirimForm(
      app,
      `/pengaturan/ukuran/${ukuranId}/nonaktifkan`,
      {},
      cookie
    );
    expect(nonaktif.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/ukuran", cookie);
    baris = barisUkuranDariHalaman(html, ukuranId);
    expect(nilaiAtribut(baris, "data-aktif")).toBe("0");
    expect(html).toContain("Nonaktif");
  });

  test("label sama pada Gas berbeda tetap diperbolehkan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idO2 = await cariIdGas(app, cookie, "O2");
    const idCo2 = await cariIdGas(app, cookie, "CO2");
    const a = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "10 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    const b = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idCo2), label: "10 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    expect(a.status).toBe(303);
    expect(b.status).toBe(303);
    expect(await cariIdUkuran(app, cookie, "O2", "10 kg")).toBeGreaterThan(0);
    expect(await cariIdUkuran(app, cookie, "CO2", "10 kg")).toBeGreaterThan(0);
  });

  test("master yang sudah direferensikan tidak bisa dihapus permanen", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idO2 = await cariIdGas(app, cookie, "O2");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "6 m3", satuan: "m3", urutan: "1" },
      cookie
    );

    const resHapusGas = await kirimForm(app, `/pengaturan/gas/${idO2}/hapus`, {}, cookie);
    expect(resHapusGas.status).toBe(422);
    expect(await resHapusGas.text()).toContain("tidak dapat dihapus");

    await tambahGas(app, cookie, "Helium");
    await tambahUkuran(app, cookie, "Helium", "1 m3", "m3", "1");
    const idHeliumSize = await cariIdUkuran(app, cookie, "Helium", "1 m3");
    const resHapusUkuran = await kirimForm(
      app,
      `/pengaturan/ukuran/${idHeliumSize}/hapus`,
      {},
      cookie
    );
    expect(resHapusUkuran.status).toBe(303);
    const html = await htmlHalaman(app, "/pengaturan/ukuran", cookie);
    expect(html).not.toContain(`data-ukuran-id="${idHeliumSize}"`);
  });

  test("Ukuran Tabung baru memiliki saldo Stok Isi dan Stok Kosong mulai 0", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
    const saldo = await saldoHttp(app, cookie, ukuranId);
    expect(saldo.isi).toBe(0);
    expect(saldo.kosong).toBe(0);
  });

  test("menambah Ukuran Tabung pada Gas nonaktif ditolak", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idLpg = await cariIdGas(app, cookie, "LPG");
    await kirimForm(app, `/pengaturan/gas/${idLpg}/nonaktifkan`, {}, cookie);
    const res = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idLpg), label: "12 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("tidak aktif");
  });
});
