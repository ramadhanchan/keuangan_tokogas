import { describe, expect, test } from "bun:test";
import {
  buatApp,
  buatPembelian,
  buatPemilikDanLogin,
  buatTransaksi,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  detailTransaksiDariHalaman,
  htmlHalaman,
  itemTransaksiDariHalaman,
  kirimForm,
  nilaiAtribut,
  pembayaranDariHalaman,
  tagsDenganAtribut,
  tambahPelanggan,
  tambahSupplier,
  tambahUkuran,
  tetapkanHarga
} from "./helpers";

async function siapkanToko(app: any, cookie: string) {
  const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
  await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");
  await tetapkanHarga(app, cookie, ukuranId, "tukar_tabung", "30000");
  await tetapkanHarga(app, cookie, ukuranId, "jual_tabung", "350000");
  const pelangganId = await tambahPelanggan(app, cookie, { nama: "Bu Sari" });
  const supplierId = await tambahSupplier(app, cookie, "CV Gas Jaya");
  const metodeId = await cariIdMetodeBayar(app, cookie, "Tunai");
  await buatPembelian(app, cookie, {
    tanggal: "2026-12-18",
    supplier_id: String(supplierId),
    metode_bayar_id: String(metodeId),
    item_ukuran_tabung_id: String(ukuranId),
    item_mutasi: "isi_masuk",
    item_qty: "10",
    item_harga_beli: "15000"
  });
  return { ukuranId, pelangganId, metodeId };
}

describe("Pembayaran, Piutang, dan aturan Pelanggan Umum", () => {
  test("Pelanggan Umum wajib lunas saat transaksi dibuat", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, metodeId } = await siapkanToko(app, cookie);
    const umumId = await cariIdPelangganUmum(app, cookie);

    const tanpaBayar = await kirimForm(
      app,
      "/transaksi",
      {
        pelanggan_id: String(umumId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: "1"
      },
      cookie
    );
    expect(tanpaBayar.status).toBe(422);
    expect(await tanpaBayar.text()).toContain("Pelanggan Umum");
    expect(
      tagsDenganAtribut(await htmlHalaman(app, "/transaksi", cookie), "data-transaksi-id").length
    ).toBe(0);

    const sebagian = await kirimForm(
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
        bayar_nominal: "10000"
      },
      cookie
    );
    expect(sebagian.status).toBe(422);
    expect(
      tagsDenganAtribut(await htmlHalaman(app, "/transaksi", cookie), "data-transaksi-id").length
    ).toBe(0);

    const lebih = await kirimForm(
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
        bayar_nominal: "30000"
      },
      cookie
    );
    expect(lebih.status).toBe(422);
    expect((await lebih.text()).toLowerCase()).toContain("melebihi");

    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "2",
      bayar_tanggal: "2026-12-19",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "50000"
    });
    const html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    const bayar = pembayaranDariHalaman(html);
    expect(bayar.length).toBe(1);
    expect(bayar[0]!.nominal).toBe(50000);
    expect(bayar[0]!.metodeBayarId).toBe(metodeId);
    const detail = detailTransaksiDariHalaman(html);
    expect(detail.statusBayar).toBe("lunas");
    expect(detail.sisa).toBe(0);
    expect(html).toContain("Lunas");
    expect(html).toContain("Rp 0");
  });

  test("Pelanggan lain boleh berpiutang, pembayaran sebagian dan pelunasan bertahap", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie);

    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "tukar_tabung",
      item_qty: "2"
    });
    let html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    expect(detailTransaksiDariHalaman(html).total).toBe(60000);
    expect(detailTransaksiDariHalaman(html).sisa).toBe(60000);
    expect(detailTransaksiDariHalaman(html).statusBayar).toBe("piutang");
    expect(html).toContain("Piutang");
    expect(html).toContain("60.000");

    const sebagian = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "20000" },
      cookie
    );
    expect(sebagian.status).toBe(303);
    html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    expect(detailTransaksiDariHalaman(html).sisa).toBe(40000);
    expect(detailTransaksiDariHalaman(html).statusBayar).toBe("piutang");
    expect(html).toContain("40.000");
    expect(html).toContain("Piutang");

    const kelebihan = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "40001" },
      cookie
    );
    expect(kelebihan.status).toBe(422);
    expect(await kelebihan.text()).toContain("melebihi total Transaksi");
    expect(pembayaranDariHalaman(html).length).toBe(1);

    const pelunasan = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      {
        tanggal: "2026-12-20",
        metode_bayar_id: String(metodeId),
        nominal: "40000",
        catatan: "Lunas"
      },
      cookie
    );
    expect(pelunasan.status).toBe(303);
    html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    expect(detailTransaksiDariHalaman(html).sisa).toBe(0);
    expect(detailTransaksiDariHalaman(html).statusBayar).toBe("lunas");
    expect(pembayaranDariHalaman(html).length).toBe(2);
    expect(html).toContain("Lunas");
    expect(html).toContain("Rp 0");
    expect(html).toContain("Lunas</td>");
  });

  test("Pembayaran saat transaksi dibuat boleh sebagian untuk Pelanggan lain", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie);

    const id = await buatTransaksi(app, cookie, {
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
    const html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    const detail = detailTransaksiDariHalaman(html);
    expect(detail.total).toBe(50000);
    expect(detail.sisa).toBe(35000);
    const bayar = pembayaranDariHalaman(html);
    expect(bayar.length).toBe(1);
    expect(bayar[0]!.nominal).toBe(15000);
    expect(html).toContain("DP");
    expect(html).toContain("35.000");
  });

  test("Pembayaran boleh ditambahkan saat item Isi Ulang masih Diterima", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie);
    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    let html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    expect(itemTransaksiDariHalaman(html)[0]!.status).toBe("diterima");

    const bayar = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "25000" },
      cookie
    );
    expect(bayar.status).toBe(303);
    html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    expect(itemTransaksiDariHalaman(html)[0]!.status).toBe("diterima");
    expect(detailTransaksiDariHalaman(html).statusBayar).toBe("lunas");
    expect(html).toContain("Diterima");
    expect(html).toContain("Lunas");
  });

  test("Validasi pembayaran: nominal, metode wajib dan aktif", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie);
    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });

    const nol = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "0" },
      cookie
    );
    expect(nol.status).toBe(422);
    expect(await nol.text()).toContain("minimal 1");

    const minus = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "-100" },
      cookie
    );
    expect(minus.status).toBe(422);

    const tanpaMetode = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: "", nominal: "1000" },
      cookie
    );
    expect(tanpaMetode.status).toBe(422);
    expect(await tanpaMetode.text()).toContain("Metode Bayar");

    await kirimForm(app, `/pengaturan/metode-bayar/${metodeId}/nonaktifkan`, {}, cookie);
    const metodeNonaktif = await kirimForm(
      app,
      `/transaksi/${id}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "1000" },
      cookie
    );
    expect(metodeNonaktif.status).toBe(422);
    expect(await metodeNonaktif.text()).toContain("tidak aktif");
    const html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    expect(pembayaranDariHalaman(html).length).toBe(0);
  });

  test("Detail Pelanggan menampilkan transaksi dan total sisa Piutang", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie);

    const id1 = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    const id2 = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "2"
    });
    await kirimForm(
      app,
      `/transaksi/${id1}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "10000" },
      cookie
    );
    await kirimForm(
      app,
      `/transaksi/${id2}/pembayaran`,
      { tanggal: "2026-12-19", metode_bayar_id: String(metodeId), nominal: "20000" },
      cookie
    );

    const html = await htmlHalaman(app, `/pelanggan/${pelangganId}`, cookie);
    expect(html).toContain("Total Piutang");
    expect(html).toContain("45.000");
    expect(html).toContain(`/transaksi/${id1}`);
    expect(html).toContain(`/transaksi/${id2}`);
    const baris = tagsDenganAtribut(html, "data-transaksi-id");
    expect(baris.length).toBe(2);
    expect(baris.map((t) => nilaiAtribut(t, "data-sisa")).sort()).toEqual(["15000", "30000"]);
  });

  test("Daftar Transaksi dapat difilter status pelunasan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId, metodeId } = await siapkanToko(app, cookie);
    const umumId = await cariIdPelangganUmum(app, cookie);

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

    const htmlLunas = await htmlHalaman(app, "/transaksi?status=lunas", cookie);
    expect(htmlLunas).toContain("Pelanggan Umum");
    expect(htmlLunas).not.toContain("Bu Sari");

    const htmlPiutang = await htmlHalaman(app, "/transaksi?status=piutang", cookie);
    expect(htmlPiutang).toContain("Bu Sari");
    expect(htmlPiutang).not.toContain("Pelanggan Umum");
  });
});
