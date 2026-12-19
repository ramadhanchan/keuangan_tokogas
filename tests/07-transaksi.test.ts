import { describe, expect, test } from "bun:test";
import {
  buatApp,
  buatPembelian,
  buatPemilikDanLogin,
  buatTransaksi,
  cariIdHarga,
  cariIdMetodeBayar,
  cariIdPelangganUmum,
  cariIdUkuran,
  detailTransaksiDariHalaman,
  htmlHalaman,
  itemTransaksiDariHalaman,
  kirimForm,
  nilaiAtribut,
  pergerakanDariHalaman,
  saldoDariHalaman,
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
  return { ukuranId, pelangganId, metodeId, supplierId };
}

describe("Transaksi multi-item dan efek stok", () => {
  test("Transaksi multi-item menyimpan snapshot harga/HPP, total, status, dan efek stok", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie);

    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      catatan: "Campuran",
      item_ukuran_tabung_id: [String(ukuranId), String(ukuranId), String(ukuranId)],
      item_tipe_layanan: ["isi_ulang", "tukar_tabung", "jual_tabung"],
      item_qty: ["2", "3", "1"]
    });

    const html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    const detail = detailTransaksiDariHalaman(html);
    expect(detail.total).toBe(2 * 25000 + 3 * 30000 + 1 * 350000);
    expect(detail.statusBayar).toBe("piutang");
    const items = itemTransaksiDariHalaman(html);
    expect(items.length).toBe(3);
    expect(items[0]!.tipe).toBe("isi_ulang");
    expect(items[0]!.hargaSatuan).toBe(25000);
    expect(items[0]!.hppSatuan).toBe(15000);
    expect(items[0]!.status).toBe("diterima");
    expect(items[1]!.status).toBe("selesai");
    expect(items[2]!.status).toBe("selesai");
    const itemTags = tagsDenganAtribut(html, "data-item-id");
    expect(nilaiAtribut(itemTags[0]!, "data-selesai-at")).toBe("");
    expect(nilaiAtribut(itemTags[1]!, "data-selesai-at")).not.toBe("");
    expect(nilaiAtribut(itemTags[2]!, "data-selesai-at")).not.toBe("");

    const htmlStok = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlStok, ukuranId)).toEqual({ isi: 6, kosong: 3 });
    const gerak = pergerakanDariHalaman(htmlStok).filter(
      (m) => m.ukuranId === ukuranId && m.sumber === "transaksi"
    );
    expect(gerak.length).toBe(2);
    expect(gerak.some((m) => m.deltaIsi === -3 && m.deltaKosong === 3)).toBe(true);
    expect(gerak.some((m) => m.deltaIsi === -1 && m.deltaKosong === 0)).toBe(true);
    expect(htmlStok).toContain(`transaksi:${id}`);

    expect(html).toContain("Isi Ulang");
    expect(html).toContain("Tukar Tabung");
    expect(html).toContain("Jual Tabung");
    expect(html).toContain("490.000");
    expect(html).toContain("Selesaikan");
    expect(html).toContain("Sisa Piutang");
  });

  test("Isi Ulang tidak mengubah stok dan dapat diselesaikan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie);

    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "2"
    });
    let html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    const item = itemTransaksiDariHalaman(html)[0]!;
    const htmlStok = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlStok, ukuranId)).toEqual({ isi: 10, kosong: 0 });
    expect(pergerakanDariHalaman(htmlStok).filter((m) => m.sumber === "transaksi").length).toBe(0);

    const selesai = await kirimForm(
      app,
      `/transaksi/${id}/item/${item.id}/selesaikan`,
      {},
      cookie
    );
    expect(selesai.status).toBe(303);
    html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    const itemSetelah = itemTransaksiDariHalaman(html)[0]!;
    expect(itemSetelah.status).toBe("selesai");
    const tag = tagsDenganAtribut(html, "data-item-id")[0]!;
    expect(nilaiAtribut(tag, "data-selesai-at")).not.toBe("");

    const lagi = await kirimForm(
      app,
      `/transaksi/${id}/item/${item.id}/selesaikan`,
      {},
      cookie
    );
    expect(lagi.status).toBe(409);
    expect(await lagi.text()).toContain("sudah selesai");
  });

  test("Hanya item Isi Ulang yang dapat diselesaikan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie);
    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "tukar_tabung",
      item_qty: "1"
    });
    const html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    const item = itemTransaksiDariHalaman(html)[0]!;
    const res = await kirimForm(app, `/transaksi/${id}/item/${item.id}/selesaikan`, {}, cookie);
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("Isi Ulang");
  });

  test("Transaksi ditolak utuh bila Stok Isi kurang", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie);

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

    const htmlList = await htmlHalaman(app, "/transaksi", cookie);
    expect(tagsDenganAtribut(htmlList, "data-transaksi-id").length).toBe(0);
    const htmlStok = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlStok, ukuranId)).toEqual({ isi: 10, kosong: 0 });
    expect(pergerakanDariHalaman(htmlStok).filter((m) => m.sumber === "transaksi").length).toBe(0);
  });

  test("Transaksi ditolak bila kombinasi tanpa Harga aktif atau Ukuran nonaktif", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie);

    const hargaId = await cariIdHarga(app, cookie, ukuranId, "isi_ulang");
    await kirimForm(app, `/pengaturan/harga/${hargaId}/nonaktifkan`, {}, cookie);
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
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie);

    const buat = (qty: string) =>
      buatTransaksi(app, cookie, {
        pelanggan_id: String(pelangganId),
        tanggal: "2026-12-19",
        item_ukuran_tabung_id: String(ukuranId),
        item_tipe_layanan: "isi_ulang",
        item_qty: qty
      });

    const idLama = await buat("2");
    const hargaId = await cariIdHarga(app, cookie, ukuranId, "isi_ulang");
    await kirimForm(app, `/pengaturan/harga/${hargaId}`, { nominal: "99000" }, cookie);

    const htmlLama = await htmlHalaman(app, `/transaksi/${idLama}`, cookie);
    expect(detailTransaksiDariHalaman(htmlLama).total).toBe(50000);
    expect(itemTransaksiDariHalaman(htmlLama)[0]!.hargaSatuan).toBe(25000);
    expect(htmlLama).toContain("50.000");
    expect(htmlLama).toContain("25.000");

    const idBaru = await buat("1");
    const htmlBaru = await htmlHalaman(app, `/transaksi/${idBaru}`, cookie);
    expect(detailTransaksiDariHalaman(htmlBaru).total).toBe(99000);
    expect(itemTransaksiDariHalaman(htmlBaru)[0]!.hargaSatuan).toBe(99000);
  });

  test("Transaksi dengan HPP nol tetap bisa dicatat dan UI menampilkan peringatan", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "CO2", "10 kg", "kg");
    await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "40000");
    const umumId = await cariIdPelangganUmum(app, cookie);
    const metodeId = await cariIdMetodeBayar(app, cookie, "Tunai");

    const formHtml = await htmlHalaman(app, "/transaksi/baru", cookie);
    expect(formHtml).toContain("Peringatan");
    expect(formHtml).toContain("masih Rp 0");
    expect(formHtml).toContain(`value="${umumId}" selected`);

    const id = await buatTransaksi(app, cookie, {
      pelanggan_id: String(umumId),
      tanggal: "2026-12-19",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1",
      bayar_tanggal: "2026-12-19",
      bayar_metode_bayar_id: String(metodeId),
      bayar_nominal: "40000"
    });
    const html = await htmlHalaman(app, `/transaksi/${id}`, cookie);
    expect(itemTransaksiDariHalaman(html)[0]!.hppSatuan).toBe(0);
    expect(html).toContain("Peringatan");
    expect(html).toContain("Rp 0");
  });

  test("Daftar Transaksi dapat difilter periode dan status, transaksi tidak bisa diedit atau dihapus", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const { ukuranId, pelangganId } = await siapkanToko(app, cookie);

    await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-11-05",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });
    const idDes = await buatTransaksi(app, cookie, {
      pelanggan_id: String(pelangganId),
      tanggal: "2026-12-10",
      item_ukuran_tabung_id: String(ukuranId),
      item_tipe_layanan: "isi_ulang",
      item_qty: "1"
    });

    const htmlDes = await htmlHalaman(
      app,
      "/transaksi?dari=2026-12-01&sampai=2026-12-31",
      cookie
    );
    expect(htmlDes).toContain("10/12/2026");
    expect(htmlDes).not.toContain("05/11/2026");
    expect(tagsDenganAtribut(htmlDes, "data-transaksi-id").length).toBe(1);

    const htmlPiutang = await htmlHalaman(app, "/transaksi?status=piutang", cookie);
    expect(htmlPiutang).toContain("Piutang");
    const htmlLunas = await htmlHalaman(app, "/transaksi?status=lunas", cookie);
    expect(htmlLunas).toContain("Belum ada Transaksi");

    const edit = await kirimForm(app, `/transaksi/${idDes}`, { catatan: "ubah" }, cookie);
    expect(edit.status).toBe(404);
    const hapus = await kirimForm(app, `/transaksi/${idDes}/hapus`, {}, cookie);
    expect(hapus.status).toBe(404);
  });

  test("form memakai HTMX partial dan hanya menampilkan layanan dengan Harga aktif", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
    await tetapkanHarga(app, cookie, ukuranId, "isi_ulang", "25000");

    const form = await htmlHalaman(app, "/transaksi/baru", cookie);
    expect(form).toContain('hx-get="/transaksi/baris-item"');
    expect(form).not.toContain("template-item-transaksi");
    expect(form).toContain('<option value="isi_ulang">Isi Ulang</option>');
    expect(form).not.toContain('value="tukar_tabung"');
    expect(form).not.toContain('value="jual_tabung"');

    const partial = await htmlHalaman(
      app,
      `/transaksi/baris-item?item_ukuran_tabung_id=${ukuranId}&item_qty=3`,
      cookie
    );
    expect(partial).toContain('class="item-transaksi"');
    expect(partial).toContain('value="3"');
    expect(partial).toContain('value="isi_ulang"');
    expect(partial).not.toContain('value="tukar_tabung"');

    const formPembelian = await htmlHalaman(app, "/pembelian/baru", cookie);
    expect(formPembelian).toContain('hx-get="/pembelian/baris-item"');
    expect(formPembelian).not.toContain("template-item-pembelian");
    const partialPembelian = await htmlHalaman(app, "/pembelian/baris-item", cookie);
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
