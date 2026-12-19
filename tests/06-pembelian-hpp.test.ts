import { describe, expect, test } from "bun:test";
import { ambil, buatApp, buatPemilikDanLogin, cariIdGas, cariIdMetodeBayar, kirimForm } from "./helpers";

async function siapkanDasar(app: any, cookie: string, db: any) {
  const gasId = cariIdGas(db, "O2");
  await kirimForm(
    app,
    "/pengaturan/ukuran",
    { gas_id: String(gasId), label: "6 m3", satuan: "m3", urutan: "1" },
    cookie
  );
  const ukuranId = (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ? AND label = '6 m3'").get(gasId) as { id: number }).id;
  await kirimForm(
    app,
    "/pengaturan/supplier",
    { nama: "CV Gas Jaya", no_hp: "0811", catatan: "" },
    cookie
  );
  const supplierId = (db.query("SELECT id FROM supplier WHERE nama = 'CV Gas Jaya'").get() as { id: number }).id;
  const metodeId = cariIdMetodeBayar(db, "Tunai");
  return { ukuranId, supplierId, metodeId };
}

describe("Pembelian Supplier dan HPP rata-rata", () => {
  test("Pembelian isi_masuk menambah Stok Isi, ledger, dan HPP", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie, db);

    const res = await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-12-19",
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        catatan: "Kulakan pagi",
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: "10",
        item_harga_beli: "15000"
      },
      cookie
    );
    expect(res.status).toBe(303);

    const pembelian = db.query("SELECT * FROM pembelian_supplier").get() as any;
    expect(pembelian.total).toBe(150000);
    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(10);
    expect(saldo.qty_kosong).toBe(0);
    const gerak = db.query("SELECT * FROM stok_movement WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(gerak.sumber).toBe("pembelian_supplier");
    expect(gerak.referensi).toBe(`pembelian:${pembelian.id}`);
    expect(gerak.delta_isi).toBe(10);
    const pool = db.query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(pool.total_qty).toBe(10);
    expect(pool.total_nilai).toBe(150000);
    expect(pool.avg_cost).toBe(15000);

    const detail = await (await ambil(app, `/pembelian/${pembelian.id}`, cookie)).text();
    expect(detail).toContain("CV Gas Jaya");
    expect(detail).toContain("Tunai");
    expect(detail).toContain("Isi masuk");
    expect(detail).toContain("150.000");
    expect(detail).toContain("Lunas");
  });

  test("HPP rata-rata tertimbang diperbarui oleh isi_masuk dan kosong_ke_isi, kosong_masuk tidak mengubah HPP", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie, db);

    const beli = async (mutasi: string, qty: string, harga: string, tanggal = "2026-12-19") =>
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

    expect((await beli("isi_masuk", "10", "15000")).status).toBe(303);
    let pool = db.query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(pool.avg_cost).toBe(15000);

    expect((await beli("isi_masuk", "10", "25000")).status).toBe(303);
    pool = db.query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(pool.total_qty).toBe(20);
    expect(pool.total_nilai).toBe(400000);
    expect(pool.avg_cost).toBe(20000);

    expect((await beli("kosong_masuk", "5", "1000")).status).toBe(303);
    pool = db.query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(pool.total_qty).toBe(20);
    expect(pool.total_nilai).toBe(400000);
    expect(pool.avg_cost).toBe(20000);
    let saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(20);
    expect(saldo.qty_kosong).toBe(5);

    expect((await beli("kosong_ke_isi", "3", "30000")).status).toBe(303);
    pool = db.query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(pool.total_qty).toBe(23);
    expect(pool.total_nilai).toBe(490000);
    expect(pool.avg_cost).toBeCloseTo(490000 / 23, 6);
    saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(23);
    expect(saldo.qty_kosong).toBe(2);
  });

  test("Kosong→Isi ditolak atomik bila Stok Kosong kurang, seluruh pembelian dibatalkan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie, db);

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

    expect((db.query("SELECT COUNT(*) AS n FROM pembelian_supplier").get() as { n: number }).n).toBe(0);
    expect((db.query("SELECT COUNT(*) AS n FROM pembelian_item").get() as { n: number }).n).toBe(0);
    expect((db.query("SELECT COUNT(*) AS n FROM stok_movement").get() as { n: number }).n).toBe(0);
    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(0);
    expect(saldo.qty_kosong).toBe(0);
    const pool = db.query("SELECT * FROM hpp_pool WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(pool.total_qty).toBe(0);
  });

  test("Pembelian multi-item memproses semua item dan total dihitung otomatis", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie, db);
    const gasCo2 = cariIdGas(db, "CO2");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(gasCo2), label: "10 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    const ukuranCo2 = (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ?").get(gasCo2) as { id: number }).id;

    const res = await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-12-19",
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: [String(ukuranId), String(ukuranCo2)],
        item_mutasi: ["isi_masuk", "kosong_masuk"],
        item_qty: ["4", "6"],
        item_harga_beli: ["20000", "5000"]
      },
      cookie
    );
    expect(res.status).toBe(303);
    const pembelian = db.query("SELECT * FROM pembelian_supplier").get() as any;
    expect(pembelian.total).toBe(4 * 20000 + 6 * 5000);
    const saldoO2 = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldoO2.qty_isi).toBe(4);
    const saldoCo2 = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranCo2) as any;
    expect(saldoCo2.qty_kosong).toBe(6);
  });

  test("Pembelian wajib Supplier dan Metode Bayar", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId } = await siapkanDasar(app, cookie, db);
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
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie, db);
    await kirimForm(app, "/pengaturan/supplier", { nama: "Supplier Kedua" }, cookie);
    const supplier2 = (db.query("SELECT id FROM supplier WHERE nama = 'Supplier Kedua'").get() as { id: number }).id;

    await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-11-05",
        supplier_id: String(supplierId),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: "1",
        item_harga_beli: "10000"
      },
      cookie
    );
    await kirimForm(
      app,
      "/pembelian",
      {
        tanggal: "2026-12-10",
        supplier_id: String(supplier2),
        metode_bayar_id: String(metodeId),
        item_ukuran_tabung_id: String(ukuranId),
        item_mutasi: "isi_masuk",
        item_qty: "2",
        item_harga_beli: "10000"
      },
      cookie
    );

    const html = await (await ambil(app, "/pembelian?dari=2026-12-01&sampai=2026-12-31", cookie)).text();
    expect(html).toContain("Supplier Kedua");
    expect(html).not.toContain("CV Gas Jaya");
  });

  test("Supplier dan Metode Bayar yang sudah direferensikan tidak dapat dihapus", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie, db);
    await kirimForm(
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

    const hapusSupplier = await kirimForm(app, `/pengaturan/supplier/${supplierId}/hapus`, {}, cookie);
    expect(hapusSupplier.status).toBe(422);
    expect(await hapusSupplier.text()).toContain("tidak dapat dihapus");

    const hapusMetode = await kirimForm(app, `/pengaturan/metode-bayar/${metodeId}/hapus`, {}, cookie);
    expect(hapusMetode.status).toBe(422);
    expect(await hapusMetode.text()).toContain("tidak dapat dihapus");
  });

  test("master nonaktif ditolak pada Pembelian, Penyesuaian Stok, dan penetapan Harga", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, supplierId, metodeId } = await siapkanDasar(app, cookie, db);
    await kirimForm(app, `/pengaturan/ukuran/${ukuranId}/nonaktifkan`, {}, cookie);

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

    expect((db.query("SELECT COUNT(*) AS n FROM pembelian_supplier").get() as { n: number }).n).toBe(0);
  });
});
