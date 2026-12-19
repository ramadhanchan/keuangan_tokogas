import { describe, expect, test } from "bun:test";
import { ambil, buatApp, buatPemilikDanLogin, cariIdGas, cariIdMetodeBayar, cariIdPelangganUmum, kirimForm } from "./helpers";

async function siapkanToko(app: any, cookie: string, db: any) {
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
  const pelangganId = (db.query("SELECT id FROM pelanggan WHERE nama = 'Bu Sari'").get() as { id: number }).id;
  await kirimForm(app, "/pengaturan/supplier", { nama: "CV Gas Jaya" }, cookie);
  const supplierId = (db.query("SELECT id FROM supplier WHERE nama = 'CV Gas Jaya'").get() as { id: number }).id;
  const metodeId = cariIdMetodeBayar(db, "Tunai");
  const pembelian = await kirimForm(
    app,
    "/pembelian",
    {
      tanggal: "2026-12-18",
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
  return { ukuranId, pelangganId, metodeId };
}

describe("Transaksi multi-item dan efek stok", () => {
  test("Transaksi multi-item menyimpan snapshot harga/HPP, total, status, dan efek stok", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie, db);

    const res = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        catatan: "Campuran",
        item_ukuran_tabung_id: [String(ukuranId), String(ukuranId), String(ukuranId)],
        item_tipe_layanan: ["isi_ulang", "tukar_tabung", "jual_tabung"],
        item_qty: ["2", "3", "1"]
      },
      cookie
    );
    expect(res.status).toBe(303);

    const trx = db.query("SELECT * FROM transaksi").get() as any;
    expect(trx.total).toBe(2 * 25000 + 3 * 30000 + 1 * 350000);
    const items = db
      .query("SELECT * FROM transaksi_item WHERE transaksi_id = ? ORDER BY id")
      .all(trx.id) as any[];
    expect(items.length).toBe(3);
    expect(items[0].harga_satuan).toBe(25000);
    expect(items[0].hpp_satuan).toBe(15000);
    expect(items[0].status).toBe("diterima");
    expect(items[0].selesai_at).toBeNull();
    expect(items[1].status).toBe("selesai");
    expect(items[1].selesai_at).toBeTruthy();
    expect(items[2].status).toBe("selesai");

    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(10 - 3 - 1);
    expect(saldo.qty_kosong).toBe(3);

    const gerak = db
      .query("SELECT * FROM stok_movement WHERE sumber = 'transaksi' ORDER BY id")
      .all() as any[];
    expect(gerak.length).toBe(2);
    expect(gerak[0].referensi).toBe(`transaksi:${trx.id}`);
    expect(gerak[0].delta_isi).toBe(-3);
    expect(gerak[0].delta_kosong).toBe(3);
    expect(gerak[1].delta_isi).toBe(-1);
    expect(gerak[1].delta_kosong).toBe(0);

    const html = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(html).toContain("Isi Ulang");
    expect(html).toContain("Tukar Tabung");
    expect(html).toContain("Jual Tabung");
    expect(html).toContain("490.000");
    expect(html).toContain("Selesaikan");
    expect(html).toContain("Sisa Piutang");
  });

  test("Isi Ulang tidak mengubah stok dan dapat diselesaikan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie, db);

    const res = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "2"
      },
      cookie
    );
    expect(res.status).toBe(303);
    const trx = db.query("SELECT * FROM transaksi").get() as any;
    const item = db.query("SELECT * FROM transaksi_item WHERE transaksi_id = ?").get(trx.id) as any;
    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(10);
    expect(saldo.qty_kosong).toBe(0);
    expect((db.query("SELECT COUNT(*) AS n FROM stok_movement WHERE sumber = 'transaksi'").get() as { n: number }).n).toBe(0);

    const selesai = await kirimForm(
      app,
      `/transaksi/${trx.id}/item/${item.id}/selesaikan`,
      {},
      cookie
    );
    expect(selesai.status).toBe(303);
    const setelah = db.query("SELECT * FROM transaksi_item WHERE id = ?").get(item.id) as any;
    expect(setelah.status).toBe("selesai");
    expect(setelah.selesai_at).toBeTruthy();

    const lagi = await kirimForm(
      app,
      `/transaksi/${trx.id}/item/${item.id}/selesaikan`,
      {},
      cookie
    );
    expect(lagi.status).toBe(409);
    expect(await lagi.text()).toContain("sudah selesai");
  });

  test("Hanya item Isi Ulang yang dapat diselesaikan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie, db);
    await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "tukar_tabung",
        item_qty: "1"
      },
      cookie
    );
    const trx = db.query("SELECT * FROM transaksi").get() as { id: number };
    const item = db.query("SELECT * FROM transaksi_item WHERE transaksi_id = ?").get(trx.id) as { id: number };
    const res = await kirimForm(app, `/transaksi/${trx.id}/item/${item.id}/selesaikan`, {}, cookie);
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("Isi Ulang");
  });

  test("Transaksi ditolak utuh bila Stok Isi kurang", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie, db);

    const res = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: [String(ukuranId), String(ukuranId)],
        item_tipe_layanan: ["jual_tabung", "tukar_tabung"],
        item_qty: ["6", "6"]
      },
      cookie
    );
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("Stok Isi");
    expect((db.query("SELECT COUNT(*) AS n FROM transaksi").get() as { n: number }).n).toBe(0);
    expect((db.query("SELECT COUNT(*) AS n FROM transaksi_item").get() as { n: number }).n).toBe(0);
    expect((db.query("SELECT COUNT(*) AS n FROM stok_movement WHERE sumber = 'transaksi'").get() as { n: number }).n).toBe(0);
    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(10);
    expect(saldo.qty_kosong).toBe(0);
  });

  test("Transaksi ditolak bila kombinasi tanpa Harga aktif atau Ukuran nonaktif", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie, db);

    const harga = db.query("SELECT id FROM harga WHERE ukuran_tabung_id = ? AND tipe_layanan = 'isi_ulang'").get(ukuranId) as { id: number };
    await kirimForm(app, `/pengaturan/harga/${harga.id}/nonaktifkan`, {}, cookie);
    const nonaktifHarga = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );
    expect(nonaktifHarga.status).toBe(409);
    expect((await nonaktifHarga.text()).toLowerCase()).toContain("harga");

    await kirimForm(app, `/pengaturan/ukuran/${ukuranId}/nonaktifkan`, {}, cookie);
    const nonaktifUkuran = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "tukar_tabung",
        item_qty: "1"
      },
      cookie
    );
    expect(nonaktifUkuran.status).toBe(422);
  });

  test("Perubahan master Harga tidak mengubah transaksi lama, transaksi baru memakai harga baru", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie, db);

    const buat = (qty = "1") =>
      kirimForm(
        app,
        "/transaksi",
        {
          pelanggan_id: String(pelangganId),
          tanggal: "2026-12-19",
          item_ukuran_tabung_id: String(ukuranId),
          item_tipe_layanan: "isi_ulang",
          item_qty: qty
        },
        cookie
      );

    expect((await buat("2")).status).toBe(303);
    const lama = db.query("SELECT id FROM transaksi ORDER BY id LIMIT 1").get() as { id: number };
    const harga = db.query("SELECT id FROM harga WHERE ukuran_tabung_id = ? AND tipe_layanan = 'isi_ulang'").get(ukuranId) as { id: number };
    await kirimForm(app, `/pengaturan/harga/${harga.id}`, { nominal: "99000" }, cookie);

    const htmlLama = await (await ambil(app, `/transaksi/${lama.id}`, cookie)).text();
    expect(htmlLama).toContain("50.000");
    expect(htmlLama).toContain("25.000");

    expect((await buat("1")).status).toBe(303);
    const baru = db.query("SELECT * FROM transaksi ORDER BY id DESC LIMIT 1").get() as any;
    expect(baru.total).toBe(99000);
  });

  test("Transaksi dengan HPP nol tetap bisa dicatat dan UI menampilkan peringatan", async () => {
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
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "40000" },
      cookie
    );
    const umumId = cariIdPelangganUmum(db);
    const metodeId = cariIdMetodeBayar(db, "Tunai");

    const formHtml = await (await ambil(app, "/transaksi/baru", cookie)).text();
    expect(formHtml).toContain("Peringatan");
    expect(formHtml).toContain("masih Rp 0");
    expect(formHtml).toContain(`value="${umumId}" selected`);

    const res = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(umumId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1",
        bayar_tanggal: "2026-12-19",
        bayar_metode_bayar_id: String(metodeId),
        bayar_nominal: "40000"
      },
      cookie
    );
    expect(res.status).toBe(303);
    const trx = db.query("SELECT * FROM transaksi").get() as any;
    const item = db.query("SELECT * FROM transaksi_item WHERE transaksi_id = ?").get(trx.id) as any;
    expect(item.hpp_satuan).toBe(0);
    const detail = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(detail).toContain("Peringatan");
    expect(detail).toContain("Rp 0");
  });

  test("Daftar Transaksi dapat difilter periode dan status, transaksi tidak bisa diedit atau dihapus", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie, db);

    await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-11-05",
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
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-10",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );

    const htmlDes = await (await ambil(app, "/transaksi?dari=2026-12-01&sampai=2026-12-31", cookie)).text();
    expect(htmlDes).toContain("10/12/2026");
    expect(htmlDes).not.toContain("05/11/2026");

    const htmlPiutang = await (await ambil(app, "/transaksi?status=piutang", cookie)).text();
    expect(htmlPiutang).toContain("Piutang");
    const htmlLunas = await (await ambil(app, "/transaksi?status=lunas", cookie)).text();
    expect(htmlLunas).toContain("Belum ada Transaksi");

    const trx = db.query("SELECT id FROM transaksi LIMIT 1").get() as { id: number };
    const edit = await kirimForm(app, `/transaksi/${trx.id}`, { catatan: "ubah" }, cookie);
    expect(edit.status).toBe(404);
    const hapus = await kirimForm(app, `/transaksi/${trx.id}/hapus`, {}, cookie);
    expect(hapus.status).toBe(404);
  });

  test("form memakai HTMX partial dan hanya menampilkan layanan dengan Harga aktif", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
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

    const form = await (await ambil(app, "/transaksi/baru", cookie)).text();
    expect(form).toContain('hx-get="/transaksi/baris-item"');
    expect(form).not.toContain("template-item-transaksi");
    expect(form).toContain('<option value="isi_ulang">Isi Ulang</option>');
    expect(form).not.toContain('value="tukar_tabung"');
    expect(form).not.toContain('value="jual_tabung"');

    const partial = await (
      await ambil(app, `/transaksi/baris-item?item_ukuran_tabung_id=${ukuranId}&item_qty=3`, cookie)
    ).text();
    expect(partial).toContain('class="item-transaksi"');
    expect(partial).toContain('value="3"');
    expect(partial).toContain('value="isi_ulang"');
    expect(partial).not.toContain('value="tukar_tabung"');

    const formPembelian = await (await ambil(app, "/pembelian/baru", cookie)).text();
    expect(formPembelian).toContain('hx-get="/pembelian/baris-item"');
    expect(formPembelian).not.toContain("template-item-pembelian");
    const partialPembelian = await (await ambil(app, "/pembelian/baris-item", cookie)).text();
    expect(partialPembelian).toContain('class="item-pembelian"');
  });

  test("validasi ID numerik yang tidak valid memakai pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const res = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: "bukan-angka",
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: "1",
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );
    expect(res.status).toBe(422);
    const teks = await res.text();
    expect(teks).toContain("Pelanggan wajib dipilih");
    expect(teks).not.toContain("Invalid input");
  });
});
