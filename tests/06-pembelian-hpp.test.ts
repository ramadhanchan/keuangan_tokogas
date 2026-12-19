import { describe, expect, test } from "bun:test";
import {
  buatApp,
  buatPembelian,
  buatPemilikDanLogin,
  cariIdMetodeBayar,
  cariIdSupplier,
  cariIdUkuran,
  hppRataHalaman,
  htmlHalaman,
  kirimForm,
  nilaiAtribut,
  pergerakanDariHalaman,
  saldoDariHalaman,
  tagsDenganAtribut,
  tambahSupplier,
  tambahUkuran,
  tetapkanHarga
} from "./helpers";

async function siapkanDasar(app: any, cookie: string) {
  const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
  await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");
  const supplierId = await tambahSupplier(app, cookie, "CV Gas Jaya", "0811");
  const metodeId = await cariIdMetodeBayar(app, cookie, "Tunai");
  return { ukuranId, supplierId, metodeId };
}

function jumlahPembelian(html: string): number {
  return tagsDenganAtribut(html, "data-pembelian-id").length;
}

describe("Pembelian Supplier dan HPP rata-rata", () => {
  test("Pembelian isi_masuk menambah Stok Isi, ledger, dan HPP", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie);

    const id = await buatPembelian(app, cookie, {
      tanggal: "2026-12-19",
      supplier_id: String(supplierId),
      metode_bayar_id: String(metodeId),
      catatan: "Kulakan pagi",
      item_ukuran_tabung_id: String(ukuranId),
      item_mutasi: "isi_masuk",
      item_qty: "10",
      item_harga_beli: "15000"
    });

    const htmlDetail = await htmlHalaman(app, `/pembelian/${id}`, cookie);
    expect(htmlDetail).toContain('data-status="lunas"');
    expect(htmlDetail).toContain('data-total="150000"');
    expect(htmlDetail).toContain("CV Gas Jaya");
    expect(htmlDetail).toContain("Tunai");
    expect(htmlDetail).toContain("Isi masuk");
    expect(htmlDetail).toContain("150.000");
    expect(htmlDetail).toContain("Lunas");
    const item = tagsDenganAtribut(htmlDetail, "data-pembelian-item-id")[0]!;
    expect(nilaiAtribut(item, "data-mutasi")).toBe("isi_masuk");
    expect(nilaiAtribut(item, "data-qty")).toBe("10");
    expect(nilaiAtribut(item, "data-harga-beli")).toBe("15000");

    const htmlStok = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlStok, ukuranId)).toEqual({ isi: 10, kosong: 0 });
    const gerak = pergerakanDariHalaman(htmlStok).filter((m) => m.ukuranId === ukuranId);
    expect(gerak.length).toBe(1);
    expect(gerak[0]!.sumber).toBe("pembelian_supplier");
    expect(gerak[0]!.deltaIsi).toBe(10);
    expect(htmlStok).toContain(`pembelian:${id}`);

    expect(await hppRataHalaman(app, cookie, ukuranId)).toBe(15000);
  });

  test("HPP rata-rata tertimbang diperbarui oleh isi_masuk dan kosong_ke_isi, kosong_masuk tidak mengubah HPP", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie);

    const beli = (mutasi: string, qty: string, harga: string) =>
      buatPembelian(app, cookie, {
        tanggal: "2026-12-19",
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: mutasi,
        item_qty: qty,
        item_harga_beli: harga
      });

    await beli("isi_masuk", "10", "15000");
    expect(await hppRataHalaman(app, cookie, ukuranId)).toBe(15000);

    await beli("isi_masuk", "10", "25000");
    expect(await hppRataHalaman(app, cookie, ukuranId)).toBe(20000);

    await beli("kosong_masuk", "5", "1000");
    expect(await hppRataHalaman(app, cookie, ukuranId)).toBe(20000);
    const htmlSetelahKosongMasuk = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlSetelahKosongMasuk, ukuranId)).toEqual({
      isi: 20,
      kosong: 5
    });

    await beli("kosong_ke_isi", "3", "30000");
    expect(await hppRataHalaman(app, cookie, ukuranId)).toBeCloseTo(490000 / 23, 6);
    const saldo = saldoDariHalaman(await htmlHalaman(app, "/stok", cookie), ukuranId);
    expect(saldo).toEqual({ isi: 23, kosong: 2 });
  });

  test("Kosong→Isi ditolak atomik bila Stok Kosong kurang, seluruh pembelian dibatalkan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie);

    const res = await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-12-19",
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: [String(ukuranId), String(ukuranId)],
        item_mutasi: ["isi_masuk", "kosong_ke_isi"],
        item_qty: ["2", "1"],
        item_harga_beli: ["10000", "12000"]
      },
      cookie
    );
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Stok Kosong");

    const htmlList = await htmlHalaman(app, "/pembelian", cookie);
    expect(jumlahPembelian(htmlList)).toBe(0);
    const htmlStok = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlStok, ukuranId)).toEqual({ isi: 0, kosong: 0 });
    expect(pergerakanDariHalaman(htmlStok).length).toBe(0);
    expect(await hppRataHalaman(app, cookie, ukuranId)).toBe(0);
  });

  test("Pembelian multi-item memproses semua item dan total dihitung otomatis", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie);
    const ukuranCo2 = await tambahUkuran(app, cookie, "CO2", "10 kg", "kg");

    const id = await buatPembelian(app, cookie, {
      tanggal: "2026-12-19",
      supplier_id: String(supplierId),
      metode_bayar_id: String(metodeId),
      item_ukuran_tabung_id: [String(ukuranId), String(ukuranCo2)],
      item_mutasi: ["isi_masuk", "kosong_masuk"],
      item_qty: ["4", "6"],
      item_harga_beli: ["20000", "5000"]
    });

    const htmlDetail = await htmlHalaman(app, `/pembelian/${id}`, cookie);
    expect(htmlDetail).toContain('data-total="110000"');
    expect(tagsDenganAtribut(htmlDetail, "data-pembelian-item-id").length).toBe(2);
    const htmlStok = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlStok, ukuranId)).toEqual({ isi: 4, kosong: 0 });
    expect(saldoDariHalaman(htmlStok, ukuranCo2)).toEqual({ isi: 0, kosong: 6 });
  });

  test("Pembelian wajib Supplier dan Metode Bayar", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId } = await siapkanDasar(app, cookie);
    const tanpaSupplier = await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-12-19",
        supplier_id: "",
        metode_bayar_id: "",
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: "1",
        item_harga_beli: "1000"
      },
      cookie
    );
    expect(tanpaSupplier.status).toBe(422);
    expect(await tanpaSupplier.text()).toContain("wajib");

    const ok = await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-12-19",
        supplier_id: String(supplierId),
        metode_bayar_id: "9999",
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: "1",
        item_harga_beli: "1000"
      },
      cookie
    );
    expect(ok.status).toBe(404);
  });

  test("daftar Pembelian dapat difilter periode", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie);
    const supplier2 = await tambahSupplier(app, cookie, "Supplier Kedua");

    await buatPembelian(app, cookie, {
      tanggal: "2026-11-05",
      supplier_id: String(supplierId),
      metode_bayar_id: String(metodeId),
      item_ukuran_tabung_id: String(ukuranId),
      item_mutasi: "isi_masuk",
      item_qty: "1",
      item_harga_beli: "10000"
    });
    await buatPembelian(app, cookie, {
      tanggal: "2026-12-10",
      supplier_id: String(supplier2),
      metode_bayar_id: String(metodeId),
      item_ukuran_tabung_id: String(ukuranId),
      item_mutasi: "isi_masuk",
      item_qty: "2",
      item_harga_beli: "10000"
    });

    const html = await htmlHalaman(
      app,
      "/pembelian?dari=2026-12-01&sampai=2026-12-31",
      cookie
    );
    expect(html).toContain("Supplier Kedua");
    expect(html).not.toContain("CV Gas Jaya");
    expect(jumlahPembelian(html)).toBe(1);
  });

  test("Supplier dan Metode Bayar yang sudah direferensikan tidak dapat dihapus", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie);
    await buatPembelian(app, cookie, {
      tanggal: "2026-12-19",
      supplier_id: String(supplierId),
      metode_bayar_id: String(metodeId),
      item_ukuran_tabung_id: String(ukuranId),
      item_mutasi: "isi_masuk",
      item_qty: "1",
      item_harga_beli: "10000"
    });

    const hapusSupplier = await kirimForm(app, `/pengaturan/supplier/${supplierId}/hapus`, {}, cookie);
    expect(hapusSupplier.status).toBe(422);
    expect(await hapusSupplier.text()).toContain("tidak dapat dihapus");

    const hapusMetode = await kirimForm(app, `/pengaturan/metode-bayar/${metodeId}/hapus`, {}, cookie);
    expect(hapusMetode.status).toBe(422);
    expect(await hapusMetode.text()).toContain("tidak dapat dihapus");

    const htmlSupplier = await htmlHalaman(app, "/pengaturan/supplier", cookie);
    expect(htmlSupplier).toContain('data-nama="CV Gas Jaya"');
    const htmlMetode = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
    expect(htmlMetode).toContain('data-nama="Tunai"');
    expect(await cariIdSupplier(app, cookie, "CV Gas Jaya")).toBe(supplierId);
  });

  test("master nonaktif ditolak pada Pembelian, Penyesuaian Stok, dan penetapan Harga", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie);
    await kirimForm(app, `/pengaturan/ukuran/${ukuranId}/nonaktifkan`, {}, cookie);
    expect(await cariIdUkuran(app, cookie, "O2", "6 m3")).toBe(ukuranId);

    const beli = await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-12-19",
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: "1",
        item_harga_beli: "10000"
      },
      cookie
    );
    expect(beli.status).toBe(422);
    expect(await beli.text()).toContain("nonaktif");

    const sesuaikan = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "1",
        delta_kosong: "0",
        alasan: "Koreksi"
      },
      cookie
    );
    expect(sesuaikan.status).toBe(422);
    expect(await sesuaikan.text()).toContain("nonaktif");

    const harga = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "10000" },
      cookie
    );
    expect(harga.status).toBe(422);
    expect(await harga.text()).toContain("nonaktif");

    expect(jumlahPembelian(await htmlHalaman(app, "/pembelian", cookie))).toBe(0);
  });
});
