import { describe, expect, test } from "bun:test";
import {
  buatApp,
  buatPemilikDanLogin,
  cariIdHarga,
  cariIdMetodeBayar,
  cariIdUkuran,
  htmlHalaman,
  kirimForm,
  nilaiAtribut,
  tagsDenganAtribut,
  tambahUkuran,
  tetapkanHarga
} from "./helpers";

function barisHargaUntuk(html: string, ukuranId: number): string[] {
  return tagsDenganAtribut(html, "data-harga-id").filter(
    (tag) => nilaiAtribut(tag, "data-ukuran-id") === String(ukuranId)
  );
}

describe("Harga layanan dan Metode Bayar", () => {
  test("Metode Bayar seed Tunai, Transfer, QRIS idempoten", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const html = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
    expect(tagsDenganAtribut(html, "data-metode-bayar-id").length).toBe(3);
    expect(html).toContain('data-nama="Tunai"');
    expect(html).toContain('data-nama="Transfer"');
    expect(html).toContain('data-nama="QRIS"');
  });

  test("Pemilik dapat menetapkan dan mengubah Harga untuk tiga tipe layanan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");

    await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");
    await tetapkanHarga(app, cookie, ukuranId, "tukar_tabung", "30000");
    await tetapkanHarga(app, cookie, ukuranId, "jual_tabung", "350000");

    const html = await htmlHalaman(app, "/pengaturan/harga", cookie);
    const baris = barisHargaUntuk(html, ukuranId);
    expect(baris.length).toBe(3);
    const cari = (tipe: string) =>
      baris.find((tag) => nilaiAtribut(tag, "data-tipe-layanan") === tipe);
    expect(nilaiAtribut(cari("isi_ulang")!, "data-nominal")).toBe("25000");
    expect(nilaiAtribut(cari("tukar_tabung")!, "data-nominal")).toBe("30000");
    expect(nilaiAtribut(cari("jual_tabung")!, "data-nominal")).toBe("350000");

    const idIsiUlang = await cariIdHarga(app, cookie, ukuranId, "isi_ulang");
    const ubah = await kirimForm(
      app,
      `/pengaturan/harga/${idIsiUlang}`,
      { nominal: "27000" },
      cookie
    );
    expect(ubah.status).toBe(303);
    const htmlSetelah = await htmlHalaman(app, "/pengaturan/harga", cookie);
    const barisIsiUlang = barisHargaUntuk(htmlSetelah, ukuranId).find(
      (tag) => nilaiAtribut(tag, "data-tipe-layanan") === "isi_ulang"
    );
    expect(nilaiAtribut(barisIsiUlang!, "data-nominal")).toBe("27000");
  });

  test("nominal Harga negatif, nol diterima, dan bukan angka ditolak dengan pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "CO2", "10 kg", "kg");

    const negatif = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "-5000" },
      cookie
    );
    expect(negatif.status).toBe(422);
    expect(await negatif.text()).toContain("minimal 0");

    const bukanAngka = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "dua puluh" },
      cookie
    );
    expect(bukanAngka.status).toBe(422);
    expect(await bukanAngka.text()).toContain("angka bulat");

    const desimal = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "100.5" },
      cookie
    );
    expect(desimal.status).toBe(422);

    const htmlKosong = await htmlHalaman(app, "/pengaturan/harga", cookie);
    expect(barisHargaUntuk(htmlKosong, ukuranId).length).toBe(0);

    const nol = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "0" },
      cookie
    );
    expect(nol.status).toBe(303);
    const html = await htmlHalaman(app, "/pengaturan/harga", cookie);
    const baris = barisHargaUntuk(html, ukuranId)[0];
    expect(nilaiAtribut(baris!, "data-nominal")).toBe("0");
  });

  test("Harga nonaktif tetap tersimpan tetapi ditandai nonaktif", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
    await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");
    const hargaId = await cariIdHarga(app, cookie, ukuranId, "isi_ulang");
    const res = await kirimForm(app, `/pengaturan/harga/${hargaId}/nonaktifkan`, {}, cookie);
    expect(res.status).toBe(303);

    const html = await htmlHalaman(app, "/pengaturan/harga", cookie);
    const baris = barisHargaUntuk(html, ukuranId)[0];
    expect(nilaiAtribut(baris!, "data-aktif")).toBe("0");
    expect(html).toContain("Nonaktif");
  });

  test("Pemilik dapat menambah, mengubah, menonaktifkan, dan menghapus Metode Bayar", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    const tambah = await kirimForm(app, "/pengaturan/metode-bayar", { nama: "Kartu Debit" }, cookie);
    expect(tambah.status).toBe(303);
    let html = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
    expect(html).toContain('data-nama="Kartu Debit"');

    const dup = await kirimForm(app, "/pengaturan/metode-bayar", { nama: "tunai" }, cookie);
    expect(dup.status).toBe(422);
    expect(await dup.text()).toContain("sudah ada");

    const kosong = await kirimForm(app, "/pengaturan/metode-bayar", { nama: " " }, cookie);
    expect(kosong.status).toBe(422);
    expect(await kosong.text()).toContain("wajib diisi");

    const idDebit = await cariIdMetodeBayar(app, cookie, "Kartu Debit");
    const ubah = await kirimForm(app, `/pengaturan/metode-bayar/${idDebit}`, { nama: "Debit" }, cookie);
    expect(ubah.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
    expect(html).toContain('data-nama="Debit"');
    expect(html).not.toContain('data-nama="Kartu Debit"');

    const nonaktif = await kirimForm(
      app,
      `/pengaturan/metode-bayar/${idDebit}/nonaktifkan`,
      {},
      cookie
    );
    expect(nonaktif.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
    const baris = tagsDenganAtribut(html, "data-metode-bayar-id").find(
      (tag) => nilaiAtribut(tag, "data-metode-bayar-id") === String(idDebit)
    );
    expect(nilaiAtribut(baris!, "data-aktif")).toBe("0");

    const hapus = await kirimForm(app, `/pengaturan/metode-bayar/${idDebit}/hapus`, {}, cookie);
    expect(hapus.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
    expect(html).not.toContain(`data-metode-bayar-id="${idDebit}"`);
    expect(html).toContain('data-nama="Tunai"');
  });
});
