import { describe, expect, test } from "bun:test";
import {
  ambil,
  buatApp,
  buatPembelian,
  buatTransaksi,
  cariIdKategori,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  detailTransaksiDariHalaman,
  hppRataHalaman,
  htmlHalaman,
  itemTransaksiDariHalaman,
  kirimForm,
  saldoDariHalaman,
  tambahPelanggan,
  tambahSupplier,
  tambahUkuran,
  tetapkanHarga
} from "./helpers";
import { bulanBerjalan, tanggalHariIni } from "../src/toko/lib/format";

function metrik(html: string, kunci: string): string {
  const re = new RegExp(`data-metrik="${kunci}"[\\s\\S]*?>([^<>]*Rp [^<>]*)<`);
  const m = html.match(re);
  if (!m) throw new Error(`Metrik ${kunci} tidak ditemukan`);
  return m[1].trim();
}

function stat(html: string, kunci: string): string {
  const re = new RegExp(`data-stat="${kunci}"[\\s\\S]*?<p[^>]*>([^<>]*)</p>\\s*</div>`);
  const m = html.match(re);
  if (!m) throw new Error(`Stat ${kunci} tidak ditemukan`);
  return m[1].trim();
}

async function buatPemilik(app: any): Promise<string> {
  await kirimForm(app, "/setup", {
    nama: "Pak Budi",
    username: "pemilik",
    password: "rahasia123"
  });
  const res = await kirimForm(app, "/login", { username: "pemilik", password: "rahasia123" });
  return res.headers.get("set-cookie")!.split(";")[0];
}

describe("Alur end-to-end dari setup sampai laporan", () => {
  test("Pemilik menjalankan seluruh alur utama dan angka dashboard identik dengan laporan", async () => {
    const { app } = buatApp();
    const tanggal = tanggalHariIni();
    const bulan = bulanBerjalan();

    // First-run -> setup -> login
    const awal = await ambil(app, "/");
    expect(awal.status).toBe(303);
    expect(awal.headers.get("location")).toBe("/setup");
    const setup = await kirimForm(app, "/setup", {
      nama: "Pak Budi",
      username: "pemilik",
      password: "rahasia123"
    });
    expect(setup.status).toBe(303);
    const login = await kirimForm(app, "/login", { username: "pemilik", password: "rahasia123" });
    expect(login.status).toBe(303);
    const cookie = login.headers.get("set-cookie")!.split(";")[0];

    // Master
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
    await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");
    await tetapkanHarga(app, cookie, ukuranId, "tukar_tabung", "30000");
    await tetapkanHarga(app, cookie, ukuranId, "jual_tabung", "350000");
    const pelangganId = await tambahPelanggan(app, cookie, { nama: "Bu Sari", no_hp: "0811" });
    const supplierId = await tambahSupplier(app, cookie, "CV Gas Jaya");
    const metodeId = await cariIdMetodeBayar(app, cookie, "Tunai");
    const kategoriId = await cariIdKategori(app, cookie, "Bensin/Uang Jalan");

    // Stok: tambah Stok Kosong lalu Pembelian Supplier
    const penyesuaian = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal,
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "0",
        delta_kosong: "2",
        alasan: "Tabung kosong titipan"
      },
      cookie
    );
    expect(penyesuaian.status).toBe(303);
    await buatPembelian(app, cookie, {
      tanggal,
      supplier_id: String(supplierId),
      metode_bayar_id: String(metodeId),
      item_ukuran_tabung_id: String(ukuranId),
      item_mutasi: "isi_masuk",
      item_qty: "10",
      item_harga_beli: "15000"
    });

    // Transaksi multi-item campuran dengan pembayaran sebagian
    const trxId = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal,
      item_ukuran_tabung_id: [String(ukuranId), String(ukuranId), String(ukuranId)],
      item_tipe_layanan: ["isi_ulang", "tukar_tabung", "jual_tabung"],
      item_qty: ["1", "1", "1"],
      bayar_tanggal: tanggal,
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "100000"
    });
    let htmlTrx = await htmlHalaman(app, `/transaksi/${trxId}`, cookie);
    expect(detailTransaksiDariHalaman(htmlTrx).total).toBe(405000);

    // Tambah pembayaran
    const bayar = await kirimForm(
      app,
      `/transaksi/${trxId}/pembayaran`,
      { tanggal, metode_bayar_id: String(metodeId), nominal: "50000" },
      cookie
    );
    expect(bayar.status).toBe(303);

    // Selesaikan Isi Ulang
    htmlTrx = await htmlHalaman(app, `/transaksi/${trxId}`, cookie);
    const itemIsiUlang = itemTransaksiDariHalaman(htmlTrx).find((i) => i.tipe === "isi_ulang")!;
    const selesai = await kirimForm(
      app,
      `/transaksi/${trxId}/item/${itemIsiUlang.id}/selesaikan`,
      {},
      cookie
    );
    expect(selesai.status).toBe(303);

    // Biaya Operasional
    const biaya = await kirimForm(
      app,
      "/biaya",
      { tanggal, kategori_biaya_id: String(kategoriId), nominal: "20000" },
      cookie
    );
    expect(biaya.status).toBe(303);

    // Laporan harian
    const laporanHarian = await htmlHalaman(
      app,
      `/laporan?jenis=harian&tanggal=${tanggal}`,
      cookie
    );
    expect(metrik(laporanHarian, "omzet")).toBe("Rp 405.000");
    expect(metrik(laporanHarian, "penerimaan")).toBe("Rp 150.000");
    expect(metrik(laporanHarian, "hpp")).toBe("Rp 45.000");
    expect(metrik(laporanHarian, "biaya_operasional")).toBe("Rp 20.000");
    expect(metrik(laporanHarian, "pembelian_supplier")).toBe("Rp 150.000");
    expect(metrik(laporanHarian, "laba_kotor")).toBe("Rp 360.000");
    expect(metrik(laporanHarian, "laba_bersih")).toBe("Rp 340.000");
    expect(metrik(laporanHarian, "arus_kas_bersih")).toBe("-Rp 20.000");
    expect(metrik(laporanHarian, "piutang")).toBe("Rp 255.000");
    expect(metrik(laporanHarian, "nilai_stok_isi")).toBe("Rp 120.000");
    expect(laporanHarian).toContain("Semua item Isi Ulang sudah selesai.");

    // Laporan bulanan
    const laporanBulanan = await htmlHalaman(
      app,
      `/laporan?jenis=bulanan&bulan=${bulan}`,
      cookie
    );

    // Dashboard identik dengan laporan periode terkait
    const dashboard = await htmlHalaman(app, "/", cookie);
    const pasanganHarian: [string, string][] = [
      ["hari_ini_omzet", "omzet"],
      ["hari_ini_penerimaan", "penerimaan"],
      ["hari_ini_biaya_operasional", "biaya_operasional"],
      ["hari_ini_laba_kotor", "laba_kotor"],
      ["hari_ini_laba_bersih", "laba_bersih"],
      ["hari_ini_arus_kas_bersih", "arus_kas_bersih"]
    ];
    for (const [kunciDash, kunciLap] of pasanganHarian) {
      expect(metrik(dashboard, kunciDash)).toBe(metrik(laporanHarian, kunciLap));
    }
    const pasanganBulanan: [string, string][] = [
      ["bulan_ini_omzet", "omzet"],
      ["bulan_ini_penerimaan", "penerimaan"],
      ["bulan_ini_biaya_operasional", "biaya_operasional"],
      ["bulan_ini_laba_kotor", "laba_kotor"],
      ["bulan_ini_laba_bersih", "laba_bersih"],
      ["bulan_ini_arus_kas_bersih", "arus_kas_bersih"]
    ];
    for (const [kunciDash, kunciLap] of pasanganBulanan) {
      expect(metrik(dashboard, kunciDash)).toBe(metrik(laporanBulanan, kunciLap));
    }
    expect(stat(dashboard, "isi_ulang_belum_selesai")).toBe("0 item");
    expect(stat(dashboard, "piutang")).toBe("Rp 255.000");
    expect(stat(dashboard, "nilai_stok_isi")).toBe("Rp 120.000");
    expect(dashboard).toContain("O2 — 6 m3 (m3)");
    expect(dashboard).toMatch(/Ringkasan Stok[\s\S]*?>8<[\s\S]*?>3</);
  });

  test("Dashboard menghitung item Isi Ulang yang masih diterima", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilik(app);
    const tanggal = tanggalHariIni();
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
    await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");
    const pelangganId = await tambahPelanggan(app, cookie, { nama: "Bu Sari" });
    await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal,
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    const dashboard = await htmlHalaman(app, "/", cookie);
    expect(stat(dashboard, "isi_ulang_belum_selesai")).toBe("1 item");
    expect(stat(dashboard, "piutang")).toBe("Rp 25.000");
  });

  test("skenario tepi: transaksi Pelanggan Umum berpiutang ditolak, penyesuaian negatif ditolak, Kosong masuk tidak mengubah HPP", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilik(app);
    const tanggal = tanggalHariIni();
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
    await tetapkanHarga(app, cookie, ukuranId, "jual_tabung", "350000");
    const supplierId = await tambahSupplier(app, cookie, "CV Gas Jaya");
    const metodeId = await cariIdMetodeBayar(app, cookie, "Tunai");
    const umumId = await cariIdPelangganUmum(app, cookie);

    const beli = (mutasi: string, qty: string, harga: string) =>
      buatPembelian(app, cookie, {
        tanggal,
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: mutasi,
        item_qty: qty,
        item_harga_beli: harga
      });
    await beli("isi_masuk", "5", "10000");
    await beli("kosong_masuk", "4", "5000");
    expect(await hppRataHalaman(app, cookie, ukuranId)).toBe(10000);
    const htmlStok = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlStok, ukuranId)).toEqual({ isi: 5, kosong: 4 });

    const umumPiutang = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(umumId),
        tanggal,
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "jual_tabung",
        item_qty: "1"
      },
      cookie
    );
    expect(umumPiutang.status).toBe(422);
    expect(await umumPiutang.text()).toContain("Pelanggan Umum");

    const negatif = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal,
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "-6",
        delta_kosong: "0",
        alasan: "Salah hitung"
      },
      cookie
    );
    expect(negatif.status).toBe(409);
    const htmlSetelah = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlSetelah, ukuranId)).toEqual({ isi: 5, kosong: 4 });
  });
});
