import { describe, expect, setSystemTime, test } from "bun:test";
import {
  ambil,
  buatApp,
  buatPemilikDanLogin,
  cariIdGas,
  cariIdKategori,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  kirimForm
} from "./helpers";

function metrik(html: string, kunci: string): string {
  const re = new RegExp(`data-metrik="${kunci}"[\\s\\S]*?>([^<>]*Rp [^<>]*)<`);
  const m = html.match(re);
  if (!m) throw new Error(`Metrik ${kunci} tidak ditemukan`);
  return m[1].trim();
}

async function siapkanFixtureLaporan(app: any, cookie: string, db: any) {
  const gasId = cariIdGas(db, "O2");
  await kirimForm(
    app,
    "/pengaturan/ukuran",
    { gas_id: String(gasId), label: "6 m3", satuan: "m3", urutan: "1" },
    cookie
  );
  const ukuranId = (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ? AND label = '6 m3'").get(gasId) as { id: number }).id;
  for (const [tipe, nominal] of [
    ["isi_ulang", "25000"],
    ["tukar_tabung", "30000"],
    ["jual_tabung", "350000"]
  ]) {
    await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: tipe, nominal },
      cookie
    );
  }
  await kirimForm(app, "/pelanggan", { nama: "Bu Sari" }, cookie);
  const buSari = (db.query("SELECT id FROM pelanggan WHERE nama = 'Bu Sari'").get() as { id: number }).id;
  const umumId = cariIdPelangganUmum(db);
  const metodeId = cariIdMetodeBayar(db, "Tunai");
  await kirimForm(app, "/pengaturan/supplier", { nama: "CV Gas Jaya" }, cookie);
  const supplierId = (db.query("SELECT id FROM supplier WHERE nama = 'CV Gas Jaya'").get() as { id: number }).id;
  const bensinId = cariIdKategori(db, "Bensin/Uang Jalan");
  const listrikId = cariIdKategori(db, "Listrik & Utilitas");

  // Pembelian A: 10 @15000 -> HPP 15000
  await kirimForm(
    app,
    "/pembelian",
    {
      tanggal: "2026-12-10",
      supplier_id: String(supplierId),
      metode_bayar_id: String(metodeId),
      item_ukuran_tabung_id: String(ukuranId),
      item_mutasi: "isi_masuk",
      item_qty: "10",
      item_harga_beli: "15000"
    },
    cookie
  );
  // Trx1: isi_ulang 2 @25000 + tukar_tabung 1 @30000 = 80000, bayar 30000
  await kirimForm(
    app,
    "/transaksi",
    {
      pelanggan_id: String(buSari),
      tanggal: "2026-12-10",
      item_ukuran_tabung_id: [String(ukuranId), String(ukuranId)],
      item_tipe_layanan: ["isi_ulang", "tukar_tabung"],
      item_qty: ["2", "1"],
      bayar_tanggal: "2026-12-10",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "30000"
    },
    cookie
  );
  // Trx2: Pelanggan Umum jual_tabung 1 @350000 lunas
  await kirimForm(
    app,
    "/transaksi",
    {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-10",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "jual_tabung",
      item_qty: "1",
      bayar_tanggal: "2026-12-10",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "350000"
    },
    cookie
  );
  await kirimForm(
    app,
    "/biaya",
    { tanggal: "2026-12-10", kategori_biaya_id: String(bensinId), nominal: "20000" },
    cookie
  );

  // Trx3 tanggal 15: isi_ulang 1 @25000, bayar 10000
  await kirimForm(
    app,
    "/transaksi",
    {
      pelanggan_id: String(buSari),
      tanggal: "2026-12-15",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1",
      bayar_tanggal: "2026-12-15",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "10000"
    },
    cookie
  );
  await kirimForm(
    app,
    "/biaya",
    { tanggal: "2026-12-15", kategori_biaya_id: String(listrikId), nominal: "30000" },
    cookie
  );
  // Pembelian B tanggal 15: 2 @20000 -> total 40000, HPP baru 190000/12
  await kirimForm(
    app,
    "/pembelian",
    {
      tanggal: "2026-12-15",
      supplier_id: String(supplierId),
      metode_bayar_id: String(metodeId),
      item_ukuran_tabung_id: String(ukuranId),
      item_mutasi: "isi_masuk",
      item_qty: "2",
      item_harga_beli: "20000"
    },
    cookie
  );
  return { ukuranId, buSari, umumId, metodeId, supplierId };
}

describe("Laporan Harian dan Bulanan", () => {
  test("Laporan Harian menghitung seluruh metrik sesuai definisi", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    await siapkanFixtureLaporan(app, cookie, db);

    const html = await (await ambil(app, "/laporan?jenis=harian&tanggal=2026-12-10", cookie)).text();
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
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, buSari } = await siapkanFixtureLaporan(app, cookie, db);

    // transaksi tanggal 31 Des dan 1 Jan tahun berikutnya
    await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(buSari),
        tanggal: "2026-12-31",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );
    await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(buSari),
        tanggal: "2027-01-01",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );

    const html = await (await ambil(app, "/laporan?jenis=bulanan&bulan=2026-12", cookie)).text();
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
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    await siapkanFixtureLaporan(app, cookie, db);

    const html15 = await (await ambil(app, "/laporan?jenis=harian&tanggal=2026-12-15", cookie)).text();
    expect(metrik(html15, "omzet")).toBe("Rp 25.000");
    expect(metrik(html15, "penerimaan")).toBe("Rp 10.000");
    expect(metrik(html15, "hpp")).toBe("Rp 15.000");
    expect(metrik(html15, "biaya_operasional")).toBe("Rp 30.000");
    expect(metrik(html15, "pembelian_supplier")).toBe("Rp 40.000");
    expect(metrik(html15, "laba_kotor")).toBe("Rp 10.000");
    expect(metrik(html15, "laba_bersih")).toBe("-Rp 20.000");
    expect(metrik(html15, "arus_kas_bersih")).toBe("-Rp 60.000");

    const htmlKosong = await (await ambil(app, "/laporan?jenis=harian&tanggal=2026-11-01", cookie)).text();
    expect(metrik(htmlKosong, "omzet")).toBe("Rp 0");
    expect(metrik(htmlKosong, "hpp")).toBe("Rp 0");
  });

  test("HPP memakai snapshot saat transaksi dibuat dan ditampilkan dibulatkan ke rupiah terdekat", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const gasId = cariIdGas(db, "CO2");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(gasId), label: "10 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    const ukuranId = (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ?").get(gasId) as { id: number }).id;
    await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "50000" },
      cookie
    );
    await kirimForm(app, "/pelanggan", { nama: "Bu Sari" }, cookie);
    const buSari = (db.query("SELECT id FROM pelanggan WHERE nama = 'Bu Sari'").get() as { id: number }).id;
    const metodeId = cariIdMetodeBayar(db, "Tunai");
    await kirimForm(app, "/pengaturan/supplier", { nama: "CV Gas Jaya" }, cookie);
    const supplierId = (db.query("SELECT id FROM supplier WHERE nama = 'CV Gas Jaya'").get() as { id: number }).id;

    const beli = (qty: string, harga: string) =>
      kirimForm(
        app,
        "/pembelian",
        {
          tanggal: "2026-12-10",
          supplier_id: String(supplierId),
          metode_bayar_id: String(metodeId),
          item_ukuran_tabung_id: String(ukuranId),
          item_mutasi: "isi_masuk",
          item_qty: qty,
          item_harga_beli: harga
        },
        cookie
      );
    await beli("2", "10000"); // avg 10000
    // transaksi snapshot HPP 10000
    await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(buSari),
        tanggal: "2026-12-10",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );
    await beli("1", "15000"); // pool: qty 3 nilai 35000 -> avg 11666.6667
    // transaksi snapshot HPP 11666.6667
    await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(buSari),
        tanggal: "2026-12-10",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );

    const html = await (await ambil(app, "/laporan?jenis=harian&tanggal=2026-12-10", cookie)).text();
    // 10000 + 11666.6667 = 21666.6667 -> 21667
    expect(metrik(html, "hpp")).toBe("Rp 21.667");
    expect(metrik(html, "laba_kotor")).toBe("Rp 78.333");
  });

  test("halaman Laporan memiliki tab Harian dan Bulanan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const html = await (await ambil(app, "/laporan", cookie)).text();
    expect(html).toContain("Harian");
    expect(html).toContain("Bulanan");
    expect(html).toContain("Pilih Tanggal");
    const htmlBulanan = await (await ambil(app, "/laporan?jenis=bulanan", cookie)).text();
    expect(htmlBulanan).toContain("Pilih Bulan");
  });

  test("batas hari dan bulan mengikuti zona waktu Asia/Jakarta", async () => {
    const { app } = buatApp();
    try {
      // 23:30 WIB, 19 Des 2026
      setSystemTime(new Date("2026-12-19T16:30:00.000Z"));
      const cookie = await buatPemilikDanLogin(app);
      let html = await (await ambil(app, "/biaya", cookie)).text();
      expect(html).toContain('value="2026-12-19"');

      // 00:30 WIB, 20 Des 2026
      setSystemTime(new Date("2026-12-19T17:30:00.000Z"));
      html = await (await ambil(app, "/biaya", cookie)).text();
      expect(html).toContain('value="2026-12-20"');
      const laporanHarian = await (
        await ambil(app, "/laporan?jenis=harian", cookie)
      ).text();
      expect(laporanHarian).toContain("20/12/2026");

      // 00:30 WIB, 1 Jan 2027
      setSystemTime(new Date("2026-12-31T17:30:00.000Z"));
      const laporanBulanan = await (
        await ambil(app, "/laporan?jenis=bulanan", cookie)
      ).text();
      expect(laporanBulanan).toContain("01/01/2027");
      expect(laporanBulanan).toContain("31/01/2027");
    } finally {
      setSystemTime();
    }
  });
});
