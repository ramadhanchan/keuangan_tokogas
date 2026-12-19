import { describe, expect, setSystemTime, test } from "bun:test";
import {
  buatApp,
  buatPembelian,
  buatPemilikDanLogin,
  buatTransaksi,
  cariIdKategori,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  htmlHalaman,
  kirimForm,
  tambahPelanggan,
  tambahSupplier,
  tambahUkuran,
  tetapkanHarga
} from "./helpers";

function metrik(html: string, kunci: string): string {
  const re = new RegExp(`data-metrik="${kunci}"[\\s\\S]*?>([^<>]*Rp [^<>]*)<`);
  const m = html.match(re);
  if (!m) throw new Error(`Metrik ${kunci} tidak ditemukan`);
  return m[1].trim();
}

async function siapkanFixtureLaporan(app: any, cookie: string) {
  const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
  await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");
  await tetapkanHarga(app, cookie, ukuranId, "tukar_tabung", "30000");
  await tetapkanHarga(app, cookie, ukuranId, "jual_tabung", "350000");
  const buSari = await tambahPelanggan(app, cookie, { nama: "Bu Sari" });
  const umumId = await cariIdPelangganUmum(app, cookie);
  const metodeId = await cariIdMetodeBayar(app, cookie, "Tunai");
  const supplierId = await tambahSupplier(app, cookie, "CV Gas Jaya");
  const bensinId = await cariIdKategori(app, cookie, "Bensin/Uang Jalan");
  const listrikId = await cariIdKategori(app, cookie, "Listrik & Utilitas");

  // Pembelian A: 10 @15000 -> HPP 15000
  await buatPembelian(app, cookie, {
    tanggal: "2026-12-10",
    supplier_id: String(supplierId),
    metode_bayar_id: String(metodeId),
    item_ukuran_tabung_id: String(ukuranId),
    item_mutasi: "isi_masuk",
    item_qty: "10",
    item_harga_beli: "15000"
  });
  // Trx1: isi_ulang 2 @25000 + tukar_tabung 1 @30000 = 80000, bayar 30000
  await buatTransaksi(app, cookie, {
    pelanggan_id: String(buSari),
    tanggal: "2026-12-10",
    item_ukuran_tabung_id: [String(ukuranId), String(ukuranId)],
    item_tipe_layanan: ["isi_ulang", "tukar_tabung"],
    item_qty: ["2", "1"],
    bayar_tanggal: "2026-12-10",
    bayar_metode_bayar_id: String(metodeId),
    bayar_nominal: "30000"
  });
  // Trx2: Pelanggan Umum jual_tabung 1 @350000 lunas
  await buatTransaksi(app, cookie, {
    pelanggan_id: String(umumId),
    tanggal: "2026-12-10",
    item_ukuran_tabung_id: String(ukuranId),
    item_tipe_layanan: "jual_tabung",
    item_qty: "1",
    bayar_tanggal: "2026-12-10",
    bayar_metode_bayar_id: String(metodeId),
    bayar_nominal: "350000"
  });
  await kirimForm(
    app,
    "/biaya",
    { tanggal: "2026-12-10", kategori_biaya_id: String(bensinId), nominal: "20000" },
    cookie
  );

  // Trx3 tanggal 15: isi_ulang 1 @25000, bayar 10000
  await buatTransaksi(app, cookie, {
    pelanggan_id: String(buSari),
    tanggal: "2026-12-15",
    item_ukuran_tabung_id: String(ukuranId),
    item_tipe_layanan: "isi_ulang",
    item_qty: "1",
    bayar_tanggal: "2026-12-15",
    bayar_metode_bayar_id: String(metodeId),
    bayar_nominal: "10000"
  });
  await kirimForm(
    app,
    "/biaya",
    { tanggal: "2026-12-15", kategori_biaya_id: String(listrikId), nominal: "30000" },
    cookie
  );
  // Pembelian B tanggal 15: 2 @20000 -> total 40000, HPP baru 190000/12
  await buatPembelian(app, cookie, {
    tanggal: "2026-12-15",
    supplier_id: String(supplierId),
    metode_bayar_id: String(metodeId),
    item_ukuran_tabung_id: String(ukuranId),
    item_mutasi: "isi_masuk",
    item_qty: "2",
    item_harga_beli: "20000"
  });
  return { ukuranId, buSari, umumId, metodeId, supplierId };
}

describe("Laporan Harian dan Bulanan", () => {
  test("Laporan Harian menghitung seluruh metrik sesuai definisi", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    await siapkanFixtureLaporan(app, cookie);

    const html = await htmlHalaman(
      app,
      "/laporan?jenis=harian&tanggal=2026-12-10",
      cookie
    );
    expect(metrik(html, "omzet")).toBe("Rp 430.000");
    expect(metrik(html, "penerimaan")).toBe("Rp 380.000");
    expect(metrik(html, "hpp")).toBe("Rp 60.000");
    expect(metrik(html, "biaya_operasional")).toBe("Rp 20.000");
    expect(metrik(html, "pembelian_supplier")).toBe("Rp 150.000");
    expect(metrik(html, "laba_kotor")).toBe("Rp 370.000");
    expect(metrik(html, "laba_bersih")).toBe("Rp 350.000");
    expect(metrik(html, "arus_kas_bersih")).toBe("Rp 210.000");
    expect(metrik(html, "piutang")).toBe("Rp 65.000");
    expect(metrik(html, "nilai_stok_isi")).toBe("Rp 158.333");

    expect(html).toContain("Rincian Omzet per Tipe Layanan");
    expect(html).toContain("Tukar Tabung");
    expect(html).toContain("Jual Tabung");
    expect(html).toContain("Rp 350.000");
    expect(html).toContain("Rp 50.000");
    expect(html).toContain("Rp 30.000");
    expect(html).toContain("Rincian Omzet per Gas / Ukuran Tabung");
    expect(html).toContain("Rincian HPP per Ukuran Tabung");
    expect(html).toContain("Rincian Biaya Operasional per Kategori");
    expect(html).toContain("Bensin/Uang Jalan");
  });

  test("Laporan Bulanan menjumlahkan periode kalender dengan batas WIB", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, buSari } = await siapkanFixtureLaporan(app, cookie);

    await buatTransaksi(app, cookie, {
      pelanggan_id: String(buSari),
      tanggal: "2026-12-31",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    await buatTransaksi(app, cookie, {
      pelanggan_id: String(buSari),
      tanggal: "2027-01-01",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });

    const html = await htmlHalaman(app, "/laporan?jenis=bulanan&bulan=2026-12", cookie);
    // Omzet Des 2026: 455.000 + 25.000 (31 Des) = 480.000, tanpa transaksi 1 Jan
    expect(metrik(html, "omzet")).toBe("Rp 480.000");
    expect(metrik(html, "penerimaan")).toBe("Rp 390.000");
    // HPP dihitung dari snapshot masing-masing item:
    // 45000 (trx10) + 15000 (trx10 jual) + 15000 (trx15) + HPP terbaru 190000/12 = 15833.333 (trx31)
    expect(metrik(html, "hpp")).toBe("Rp 90.833");
    expect(metrik(html, "biaya_operasional")).toBe("Rp 50.000");
    expect(metrik(html, "pembelian_supplier")).toBe("Rp 190.000");
    expect(metrik(html, "laba_kotor")).toBe("Rp 389.167");
    expect(metrik(html, "laba_bersih")).toBe("Rp 339.167");
    expect(metrik(html, "arus_kas_bersih")).toBe("Rp 150.000");
    // Piutang terkini: 65.000 + 25.000 (31 Des) + 25.000 (1 Jan)
    expect(metrik(html, "piutang")).toBe("Rp 115.000");
    expect(html).toContain("Listrik &amp; Utilitas");
    expect(html).toContain("Isi Ulang");
    expect(html).toContain("Bu Sari");
  });

  test("pergantian periode mengubah angka sesuai periode", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    await siapkanFixtureLaporan(app, cookie);

    const html15 = await htmlHalaman(
      app,
      "/laporan?jenis=harian&tanggal=2026-12-15",
      cookie
    );
    expect(metrik(html15, "omzet")).toBe("Rp 25.000");
    expect(metrik(html15, "penerimaan")).toBe("Rp 10.000");
    expect(metrik(html15, "hpp")).toBe("Rp 15.000");
    expect(metrik(html15, "biaya_operasional")).toBe("Rp 30.000");
    expect(metrik(html15, "pembelian_supplier")).toBe("Rp 40.000");
    expect(metrik(html15, "laba_kotor")).toBe("Rp 10.000");
    expect(metrik(html15, "laba_bersih")).toBe("-Rp 20.000");
    expect(metrik(html15, "arus_kas_bersih")).toBe("-Rp 60.000");

    const htmlKosong = await htmlHalaman(
      app,
      "/laporan?jenis=harian&tanggal=2026-11-01",
      cookie
    );
    expect(metrik(htmlKosong, "omzet")).toBe("Rp 0");
    expect(metrik(htmlKosong, "hpp")).toBe("Rp 0");
  });

  test("HPP memakai snapshot saat transaksi dibuat dan ditampilkan dibulatkan ke rupiah terdekat", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "CO2", "10 kg", "kg");
    await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "50000");
    const buSari = await tambahPelanggan(app, cookie, { nama: "Bu Sari" });
    const metodeId = await cariIdMetodeBayar(app, cookie, "Tunai");
    const supplierId = await tambahSupplier(app, cookie, "CV Gas Jaya");

    const beli = (qty: string, harga: string) =>
      buatPembelian(app, cookie, {
        tanggal: "2026-12-10",
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: qty,
        item_harga_beli: harga
      });
    await beli("2", "10000"); // avg 10000
    // transaksi snapshot HPP 10000
    await buatTransaksi(app, cookie, {
      pelanggan_id: String(buSari),
      tanggal: "2026-12-10",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    await beli("1", "15000"); // pool: qty 3 nilai 35000 -> avg 11666.6667
    // transaksi snapshot HPP 11666.6667
    await buatTransaksi(app, cookie, {
      pelanggan_id: String(buSari),
      tanggal: "2026-12-10",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });

    const html = await htmlHalaman(
      app,
      "/laporan?jenis=harian&tanggal=2026-12-10",
      cookie
    );
    // 10000 + 11666.6667 = 21666.6667 -> 21667
    expect(metrik(html, "hpp")).toBe("Rp 21.667");
    expect(metrik(html, "laba_kotor")).toBe("Rp 78.333");
  });

  test("halaman Laporan memiliki tab Harian dan Bulanan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const html = await htmlHalaman(app, "/laporan", cookie);
    expect(html).toContain("Harian");
    expect(html).toContain("Bulanan");
    expect(html).toContain("Pilih Tanggal");
    const htmlBulanan = await htmlHalaman(app, "/laporan?jenis=bulanan", cookie);
    expect(htmlBulanan).toContain("Pilih Bulan");
  });

  test("batas hari dan bulan mengikuti zona waktu Asia/Jakarta", async () => {
    const { app } = buatApp();
    try {
      // 23:30 WIB, 19 Des 2026
      setSystemTime(new Date("2026-12-19T16:30:00.000Z"));
      const cookie = await buatPemilikDanLogin(app);
      let html = await htmlHalaman(app, "/biaya", cookie);
      expect(html).toContain('value="2026-12-19"');

      // 00:30 WIB, 20 Des 2026
      setSystemTime(new Date("2026-12-19T17:30:00.000Z"));
      html = await htmlHalaman(app, "/biaya", cookie);
      expect(html).toContain('value="2026-12-20"');
      const laporanHarian = await htmlHalaman(app, "/laporan?jenis=harian", cookie);
      expect(laporanHarian).toContain("20/12/2026");

      // 00:30 WIB, 1 Jan 2027
      setSystemTime(new Date("2026-12-31T17:30:00.000Z"));
      const laporanBulanan = await htmlHalaman(app, "/laporan?jenis=bulanan", cookie);
      expect(laporanBulanan).toContain("01/01/2027");
      expect(laporanBulanan).toContain("31/01/2027");
    } finally {
      setSystemTime();
    }
  });
});
