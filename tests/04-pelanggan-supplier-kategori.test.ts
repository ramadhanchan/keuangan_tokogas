import { describe, expect, test } from "bun:test";
import {
  buatApp,
  buatPemilikDanLogin,
  cariIdKategori,
  cariIdPelanggan,
  cariIdPelangganUmum,
  cariIdSupplier,
  htmlHalaman,
  kirimForm,
  nilaiAtribut,
  tagsDenganAtribut,
  tambahPelanggan,
  tambahSupplier
} from "./helpers";

describe("Pelanggan, Pelanggan Umum, Supplier, dan Kategori Biaya", () => {
  test("Pemilik dapat menambah dan mengubah Pelanggan beserta detailnya", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    const id = await tambahPelanggan(app, cookie, {
      nama: "Bu Sari",
      no_hp: "08123456789",
      alamat: "Jl. Mawar 1",
      catatan: "Pelanggan setia"
    });

    const htmlList = await htmlHalaman(app, "/pelanggan", cookie);
    expect(htmlList).toContain('data-nama="Bu Sari"');

    const htmlDetail = await htmlHalaman(app, `/pelanggan/${id}`, cookie);
    expect(htmlDetail).toContain("Total Piutang");
    expect(htmlDetail).toContain("Transaksi");
    expect(htmlDetail).toContain("08123456789");
    expect(htmlDetail).toContain("Jl. Mawar 1");
    expect(htmlDetail).toContain("Pelanggan setia");

    const ubah = await kirimForm(
      app,
      `/pelanggan/${id}`,
      { nama: "Bu Sari Baru", no_hp: "", alamat: "", catatan: "" },
      cookie
    );
    expect(ubah.status).toBe(303);
    const detailSetelah = await htmlHalaman(app, `/pelanggan/${id}`, cookie);
    expect(detailSetelah).toContain("Bu Sari Baru");
    expect(detailSetelah).not.toContain("08123456789");
  });

  test("nama Pelanggan kosong ditolak dengan pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const res = await kirimForm(app, "/pelanggan", { nama: "   " }, cookie);
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("wajib diisi");
  });

  test("field opsional kepanjangan ditolak dengan pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    const alamat = await kirimForm(
      app,
      "/pelanggan",
      { nama: "Bu Sari", alamat: "a".repeat(400) },
      cookie
    );
    expect(alamat.status).toBe(422);
    const teksAlamat = await alamat.text();
    expect(teksAlamat).toContain("Alamat maksimal 300 karakter");
    expect(teksAlamat).not.toContain("Too big");

    const noHp = await kirimForm(
      app,
      "/pengaturan/supplier",
      { nama: "CV Gas Jaya", no_hp: "1".repeat(60) },
      cookie
    );
    expect(noHp.status).toBe(422);
    const teksNoHp = await noHp.text();
    expect(teksNoHp).toContain("No HP maksimal 50 karakter");
    expect(teksNoHp).not.toContain("Too big");
  });

  test("Pelanggan Umum ter-seed idempoten dan tidak dapat dihapus atau dinonaktifkan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const html = await htmlHalaman(app, "/pelanggan", cookie);
    const barisUmum = tagsDenganAtribut(html, "data-pelanggan-id").filter(
      (tag) => nilaiAtribut(tag, "data-umum") === "1"
    );
    expect(barisUmum.length).toBe(1);
    expect(nilaiAtribut(barisUmum[0]!, "data-nama")).toBe("Pelanggan Umum");

    const idUmum = await cariIdPelangganUmum(app, cookie);
    const nonaktif = await kirimForm(app, `/pelanggan/${idUmum}/nonaktifkan`, {}, cookie);
    expect(nonaktif.status).toBe(422);
    expect(await nonaktif.text()).toContain("tidak dapat dinonaktifkan");

    const hapus = await kirimForm(app, `/pelanggan/${idUmum}/hapus`, {}, cookie);
    expect(hapus.status).toBe(422);
    expect(await hapus.text()).toContain("tidak dapat dihapus");

    const htmlSetelah = await htmlHalaman(app, "/pelanggan", cookie);
    expect(htmlSetelah).toContain("Pelanggan Umum");
  });

  test("Pelanggan Umum dapat diubah datanya tetapi tetap terkunci dari hapus/nonaktif", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idUmum = await cariIdPelangganUmum(app, cookie);
    const res = await kirimForm(
      app,
      `/pelanggan/${idUmum}`,
      { nama: "Pelanggan Umum", no_hp: "0800", alamat: "Toko", catatan: "Bawaan" },
      cookie
    );
    expect(res.status).toBe(303);
    const htmlDetail = await htmlHalaman(app, `/pelanggan/${idUmum}`, cookie);
    expect(htmlDetail).toContain("0800");
    const html = await htmlHalaman(app, "/pelanggan", cookie);
    const barisUmum = tagsDenganAtribut(html, "data-pelanggan-id").find(
      (tag) => nilaiAtribut(tag, "data-pelanggan-id") === String(idUmum)
    );
    expect(nilaiAtribut(barisUmum!, "data-umum")).toBe("1");
    expect(nilaiAtribut(barisUmum!, "data-aktif")).toBe("1");
  });

  test("Pemilik dapat menambah, mengubah, menonaktifkan, dan menghapus Supplier belum direferensikan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const id = await tambahSupplier(app, cookie, "CV Gas Jaya", "0811", "Pasok O2");
    let html = await htmlHalaman(app, "/pengaturan/supplier", cookie);
    const baris = tagsDenganAtribut(html, "data-supplier-id").find(
      (tag) => nilaiAtribut(tag, "data-supplier-id") === String(id)
    );
    expect(nilaiAtribut(baris!, "data-nama")).toBe("CV Gas Jaya");

    const kosong = await kirimForm(app, "/pengaturan/supplier", { nama: "" }, cookie);
    expect(kosong.status).toBe(422);

    const ubah = await kirimForm(
      app,
      `/pengaturan/supplier/${id}`,
      { nama: "CV Gas Jaya Abadi", no_hp: "", catatan: "" },
      cookie
    );
    expect(ubah.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/supplier", cookie);
    expect(html).toContain('data-nama="CV Gas Jaya Abadi"');

    const nonaktif = await kirimForm(app, `/pengaturan/supplier/${id}/nonaktifkan`, {}, cookie);
    expect(nonaktif.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/supplier", cookie);
    const barisNonaktif = tagsDenganAtribut(html, "data-supplier-id").find(
      (tag) => nilaiAtribut(tag, "data-supplier-id") === String(id)
    );
    expect(nilaiAtribut(barisNonaktif!, "data-aktif")).toBe("0");

    const hapus = await kirimForm(app, `/pengaturan/supplier/${id}/hapus`, {}, cookie);
    expect(hapus.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/supplier", cookie);
    expect(html).not.toContain(`data-supplier-id="${id}"`);
  });

  test("lima Kategori Biaya ter-seed idempoten dan dapat ditambah atau dinonaktifkan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    let html = await htmlHalaman(app, "/pengaturan/kategori-biaya", cookie);
    const namaKategori = tagsDenganAtribut(html, "data-kategori-biaya-id").map((tag) =>
      nilaiAtribut(tag, "data-nama")
    );
    expect(namaKategori).toEqual([
      "Bensin/Uang Jalan",
      "Servis Kendaraan",
      "Listrik & Utilitas",
      "Kejadian Tak Terduga",
      "Lain-lain"
    ]);

    const tambah = await kirimForm(app, "/pengaturan/kategori-biaya", { nama: "Sewa Tempat" }, cookie);
    expect(tambah.status).toBe(303);
    const dup = await kirimForm(app, "/pengaturan/kategori-biaya", { nama: "lain-lain" }, cookie);
    expect(dup.status).toBe(422);

    const idSewa = await cariIdKategori(app, cookie, "Sewa Tempat");
    const nonaktif = await kirimForm(
      app,
      `/pengaturan/kategori-biaya/${idSewa}/nonaktifkan`,
      {},
      cookie
    );
    expect(nonaktif.status).toBe(303);
    html = await htmlHalaman(app, "/pengaturan/kategori-biaya", cookie);
    const baris = tagsDenganAtribut(html, "data-kategori-biaya-id").find(
      (tag) => nilaiAtribut(tag, "data-kategori-biaya-id") === String(idSewa)
    );
    expect(nilaiAtribut(baris!, "data-aktif")).toBe("0");
  });
});
