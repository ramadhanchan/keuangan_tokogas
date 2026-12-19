import { describe, expect, test } from "bun:test";
import {
  ambil,
  buatApp,
  buatPemilikDanLogin,
  cariIdGas,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  kirimForm
} from "./helpers";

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
  await kirimForm(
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
  return { ukuranId, pelangganId, metodeId };
}

function buatTransaksi(
  app: any,
  cookie: string,
  data: Record<string, string | string[]>
) {
  return kirimForm(app, "/transaksi", data, cookie);
}

describe("Pembayaran, Piutang, dan aturan Pelanggan Umum", () => {
  test("Pelanggan Umum wajib lunas saat transaksi dibuat", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, metodeId } = await siapkanToko(app, cookie, db);
    const umumId = cariIdPelangganUmum(db);

    const tanpaBayar = await buatTransaksi(app, cookie, {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    expect(tanpaBayar.status).toBe(422);
    expect(await tanpaBayar.text()).toContain("Pelanggan Umum");
    expect((db.query("SELECT COUNT(*) AS n FROM transaksi").get() as { n: number }).n).toBe(0);

    const sebagian = await buatTransaksi(app, cookie, {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1",
      bayar_tanggal: "2026-12-19",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "10000"
    });
    expect(sebagian.status).toBe(422);
    expect((db.query("SELECT COUNT(*) AS n FROM transaksi").get() as { n: number }).n).toBe(0);

    const lebih = await buatTransaksi(app, cookie, {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1",
      bayar_tanggal: "2026-12-19",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "30000"
    });
    expect(lebih.status).toBe(422);
    expect((await lebih.text()).toLowerCase()).toContain("melebihi");

    const lunas = await buatTransaksi(app, cookie, {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "2",
      bayar_tanggal: "2026-12-19",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "50000"
    });
    expect(lunas.status).toBe(303);

    const trx = db.query("SELECT * FROM transaksi").get() as any;
    const bayar = db.query("SELECT * FROM pembayaran WHERE transaksi_id = ?").get(trx.id) as any;
    expect(bayar.nominal).toBe(50000);
    expect(bayar.metode_bayar_id).toBe(metodeId);
    const html = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(html).toContain("Lunas");
    expect(html).toContain("Rp 0");
  });

  test("Pelanggan lain boleh berpiutang, pembayaran sebagian dan pelunasan bertahap", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie, db);

    const res = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "tukar_tabung",
      item_qty: "2"
    });
    expect(res.status).toBe(303);
    const trx = db.query("SELECT * FROM transaksi").get() as any;
    expect(trx.total).toBe(60000);

    let html = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(html).toContain("Piutang");
    expect(html).toContain("60.000");

    const sebagian = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "20000" },
      cookie
    );
    expect(sebagian.status).toBe(303);
    html = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(html).toContain("40.000");
    expect(html).toContain("Piutang");

    const kelebihan = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "40001" },
      cookie
    );
    expect(kelebihan.status).toBe(422);
    expect(await kelebihan.text()).toContain("melebihi total Transaksi");
    expect((db.query("SELECT COUNT(*) AS n FROM pembayaran WHERE transaksi_id = ?").get(trx.id) as { n: number }).n).toBe(1);

    const pelunasan = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-20", metode_bayar_id: String(metodeId), nominal: "40000", catatan: "Lunas" },
      cookie
    );
    expect(pelunasan.status).toBe(303);
    html = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(html).toContain("Lunas");
    expect(html).toContain("Rp 0");
  });

  test("Pembayaran saat transaksi dibuat boleh sebagian untuk Pelanggan lain", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie, db);

    const res = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "2",
      bayar_tanggal: "2026-12-19",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "15000",
      bayar_catatan: "DP"
    });
    expect(res.status).toBe(303);
    const trx = db.query("SELECT * FROM transaksi").get() as any;
    expect(trx.total).toBe(50000);
    const bayar = db.query("SELECT * FROM pembayaran WHERE transaksi_id = ?").get(trx.id) as any;
    expect(bayar.nominal).toBe(15000);
    expect(bayar.catatan).toBe("DP");
    const detail = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(detail).toContain("35.000");
  });

  test("Pembayaran boleh ditambahkan saat item Isi Ulang masih Diterima", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie, db);
    await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    const trx = db.query("SELECT * FROM transaksi").get() as any;
    const item = db.query("SELECT status FROM transaksi_item WHERE transaksi_id = ?").get(trx.id) as { status: string };
    expect(item.status).toBe("diterima");

    const bayar = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "25000" },
      cookie
    );
    expect(bayar.status).toBe(303);
    const html = await (await ambil(app, `/transaksi/${trx.id}`, cookie)).text();
    expect(html).toContain("Diterima");
    expect(html).toContain("Lunas");
  });

  test("Validasi pembayaran: nominal, metode wajib dan aktif", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie, db);
    await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    const trx = db.query("SELECT * FROM transaksi").get() as { id: number };

    const nol = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "0" },
      cookie
    );
    expect(nol.status).toBe(422);
    expect(await nol.text()).toContain("minimal 1");

    const minus = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "-100" },
      cookie
    );
    expect(minus.status).toBe(422);

    const tanpaMetode = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: "", nominal: "1000" },
      cookie
    );
    expect(tanpaMetode.status).toBe(422);
    expect(await tanpaMetode.text()).toContain("Metode Bayar");

    await kirimForm(app, `/pengaturan/metode-bayar/${metodeId}/nonaktifkan`, {}, cookie);
    const metodeNonaktif = await kirimForm(
      app,
      `/transaksi/${trx.id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "1000" },
      cookie
    );
    expect(metodeNonaktif.status).toBe(422);
    expect(await metodeNonaktif.text()).toContain("tidak aktif");
  });

  test("Detail Pelanggan menampilkan transaksi dan total sisa Piutang", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie, db);

    for (const qty of ["1", "2"]) {
      await buatTransaksi(app, cookie, {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: qty
      });
    }
    const trxs = db.query("SELECT id FROM transaksi ORDER BY id").all() as { id: number }[];
    await kirimForm(
      app,
      `/transaksi/${trxs[0].id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "10000" },
      cookie
    );
    await kirimForm(
      app,
      `/transaksi/${trxs[1].id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "20000" },
      cookie
    );

    const html = await (await ambil(app, `/pelanggan/${pelangganId}`, cookie)).text();
    expect(html).toContain("Total Piutang");
    expect(html).toContain("45.000");
    expect(html).toContain(`/transaksi/${trxs[0].id}`);
    expect(html).toContain(`/transaksi/${trxs[1].id}`);
  });

  test("Daftar Transaksi dapat difilter status pelunasan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie, db);
    const umumId = cariIdPelangganUmum(db);

    await buatTransaksi(app, cookie, {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1",
      bayar_tanggal: "2026-12-19",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "25000"
    });
    await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "2"
    });

    const htmlLunas = await (await ambil(app, "/transaksi?status=lunas", cookie)).text();
    expect(htmlLunas).toContain("Pelanggan Umum");
    expect(htmlLunas).not.toContain("Bu Sari");

    const htmlPiutang = await (await ambil(app, "/transaksi?status=piutang", cookie)).text();
    expect(htmlPiutang).toContain("Bu Sari");
    expect(htmlPiutang).not.toContain("Pelanggan Umum");
  });
});
