import { describe, expect, test } from "bun:test";
import {
  ambil,
  buatApp,
  cariIdGas,
  cariIdKategori,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  kirimForm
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

describe("Alur end-to-end dari setup sampai laporan", () => {
  test("Pemilik menjalankan seluruh alur utama dan angka dashboard identik dengan laporan", async () => {
    const { app, db } = buatApp();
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
    await kirimForm(app, "/pelanggan", { nama: "Bu Sari", no_hp: "0811" }, cookie);
    const pelangganId = (db.query("SELECT id FROM pelanggan WHERE nama = 'Bu Sari'").get() as { id: number }).id;
    await kirimForm(app, "/pengaturan/supplier", { nama: "CV Gas Jaya" }, cookie);
    const supplierId = (db.query("SELECT id FROM supplier WHERE nama = 'CV Gas Jaya'").get() as { id: number }).id;
    const metodeId = cariIdMetodeBayar(db, "Tunai");
    const kategoriId = cariIdKategori(db, "Bensin/Uang Jalan");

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
    const pembelian = await kirimForm(
      app,
      "/pembelian",
      {
        tanggal,
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: "10",
        item_harga_beli: "15000"
      },
      cookie
    );
    expect(pembelian.status).toBe(303);

    // Transaksi multi-item campuran dengan pembayaran sebagian
    const transaksi = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal,
        item_ukuran_tabung_id: [String(ukuranId), String(ukuranId), String(ukuranId)],
        item_tipe_layanan: ["isi_ulang", "tukar_tabung", "jual_tabung"],
        item_qty: ["1", "1", "1"],
        bayar_tanggal: tanggal,
        bayar_metode_bayar_id: String(metodeId),
        bayar_nominal: "100000"
      },
      cookie
    );
    expect(transaksi.status).toBe(303);
    const trx = db.query("SELECT * FROM transaksi").get() as any;
    expect(trx.total).toBe(405000);

    // Tambah pembayaran
    const bayar = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal, metode_bayar_id: String(metodeId), nominal: "50000" },
      cookie
    );
    expect(bayar.status).toBe(303);

    // Selesaikan Isi Ulang
    const itemIsiUlang = db
      .query("SELECT id FROM transaksi_item WHERE transaksi_id = ? AND tipe_layanan = 'isi_ulang'")
      .get(trx.id) as { id: number };
    const selesai = await kirimForm(
      app,
      `/transaksi/${trx.id}/item/${itemIsiUlang.id}/selesaikan`,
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
    const laporanHarian = await (
      await ambil(app, `/laporan?jenis=harian&tanggal=${tanggal}`, cookie)
    ).text();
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
    const laporanBulanan = await (
      await ambil(app, `/laporan?jenis=bulanan&bulan=${bulan}`, cookie)
    ).text();

    // Dashboard identik dengan laporan periode terkait
    const dashboard = await (await ambil(app, "/", cookie)).text();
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
    const { app, db } = buatApp();
    const cookie = await buatPemilik(app);
    const tanggal = tanggalHariIni();
    const gasId = cariIdGas(db, "O2");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(gasId), label: "6 m3", satuan: "m3", urutan: "1" },
      cookie
    );
    const ukuranId = (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ?").get(gasId) as { id: number }).id;
    await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "25000" },
      cookie
    );
    await kirimForm(app, "/pelanggan", { nama: "Bu Sari" }, cookie);
    const pelangganId = (db.query("SELECT id FROM pelanggan WHERE nama = 'Bu Sari'").get() as { id: number }).id;
    await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal,
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );
    const dashboard = await (await ambil(app, "/", cookie)).text();
    expect(stat(dashboard, "isi_ulang_belum_selesai")).toBe("1 item");
    expect(stat(dashboard, "piutang")).toBe("Rp 25.000");
  });

  test("skenario tepi: transaksi Pelanggan Umum berpiutang ditolak, penyesuaian negatif ditolak, Kosong masuk tidak mengubah HPP", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilik(app);
    const tanggal = tanggalHariIni();
    const gasId = cariIdGas(db, "O2");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(gasId), label: "6 m3", satuan: "m3", urutan: "1" },
      cookie
    );
    const ukuranId = (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ?").get(gasId) as { id: number }).id;
    await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "jual_tabung", nominal: "350000" },
      cookie
    );
    await kirimForm(app, "/pengaturan/supplier", { nama: "CV Gas Jaya" }, cookie);
    const supplierId = (db.query("SELECT id FROM supplier WHERE nama = 'CV Gas Jaya'").get() as { id: number }).id;
    const metodeId = cariIdMetodeBayar(db, "Tunai");
    const umumId = cariIdPelangganUmum(db);

    const beli = (mutasi: string, qty: string, harga: string) =>
      kirimForm(
        app,
        "/pembelian",
        {
          tanggal,
          supplier_id: String(supplierId),
          metode_bayar_id: String(metodeId),
          item_ukuran_tabung_id: String(ukuranId),
          item_mutasi: mutasi,
          item_qty: qty,
          item_harga_beli: harga
        },
        cookie
      );
    await beli("isi_masuk", "5", "10000");
    await beli("kosong_masuk", "4", "5000");
    const pool = db.query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(pool.avg_cost).toBe(10000);
    expect(pool.total_qty).toBe(5);
    expect(pool.total_nilai).toBe(50000);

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
    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(5);
    expect(saldo.qty_kosong).toBe(4);
  });
});

async function buatPemilik(app: any): Promise<string> {
  await kirimForm(app, "/setup", {
    nama: "Pak Budi",
    username: "pemilik",
    password: "rahasia123"
  });
  const res = await kirimForm(app, "/login", { username: "pemilik", password: "rahasia123" });
  return res.headers.get("set-cookie")!.split(";")[0];
}
