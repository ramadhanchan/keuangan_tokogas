import { describe, expect, test } from "bun:test";
import { seed } from "../src/toko/seed";
import { ambil, buatApp, buatPemilikDanLogin, cariIdGas, cariIdMetodeBayar, kirimForm } from "./helpers";

async function buatUkuran(
  app: any,
  cookie: string,
  db: any,
  namaGas: string,
  label = "6 m3",
  satuan = "m3"
): Promise<number> {
  const gasId = cariIdGas(db, namaGas);
  await kirimForm(
    app,
    "/pengaturan/ukuran",
    { gas_id: String(gasId), label, satuan, urutan: "1" },
    cookie
  );
  return (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ? AND label = ?").get(gasId, label) as { id: number }).id;
}

describe("Harga layanan dan Metode Bayar", () => {
  test("Metode Bayar seed Tunai, Transfer, QRIS idempoten", () => {
    const { app, db } = buatApp();
    seed(db);
    const daftar = db.query("SELECT nama FROM metode_bayar ORDER BY id").all() as { nama: string }[];
    expect(daftar.map((m) => m.nama)).toEqual(["Tunai", "Transfer", "QRIS"]);
  });

  test("Pemilik dapat menetapkan dan mengubah Harga untuk tiga tipe layanan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await buatUkuran(app, cookie, db, "O2");

    for (const [tipe, nominal] of [
      ["isi_ulang", "25000"],
      ["tukar_tabung", "30000"],
      ["jual_tabung", "350000"]
    ] as const) {
      const res = await kirimForm(
        app,
        "/pengaturan/harga",
        { ukuran_tabung_id: String(ukuranId), tipe_layanan: tipe, nominal },
        cookie
      );
      expect(res.status).toBe(303);
    }

    const harga = db.query("SELECT * FROM harga WHERE ukuran_tabung_id = ?").all(ukuranId) as any[];
    expect(harga.length).toBe(3);
    expect(harga.find((h) => h.tipe_layanan === "isi_ulang").nominal).toBe(25000);
    expect(harga.find((h) => h.tipe_layanan === "jual_tabung").nominal).toBe(350000);

    const idIsiUlang = harga.find((h) => h.tipe_layanan === "isi_ulang").id;
    const ubah = await kirimForm(
      app,
      `/pengaturan/harga/${idIsiUlang}`,
      { nominal: "27000" },
      cookie
    );
    expect(ubah.status).toBe(303);
    expect(
      (db.query("SELECT nominal FROM harga WHERE id = ?").get(idIsiUlang) as { nominal: number })
        .nominal
    ).toBe(27000);
  });

  test("nominal Harga negatif, nol diterima, dan bukan angka ditolak dengan pesan Bahasa Indonesia", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await buatUkuran(app, cookie, db, "CO2");

    const negatif = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "-5000" },
      cookie
    );
    expect(negatif.status).toBe(422);
    expect(await negatif.text()).toContain("minimal 0");

    const bukanAngka = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "dua puluh" },
      cookie
    );
    expect(bukanAngka.status).toBe(422);
    expect(await bukanAngka.text()).toContain("angka bulat");

    const desimal = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "100.5" },
      cookie
    );
    expect(desimal.status).toBe(422);

    const nol = await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "0" },
      cookie
    );
    expect(nol.status).toBe(303);
    expect(
      (db.query("SELECT nominal FROM harga WHERE ukuran_tabung_id = ?").get(ukuranId) as { nominal: number }).nominal
    ).toBe(0);
  });

  test("Harga nonaktif tetap tersimpan tetapi ditandai nonaktif", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await buatUkuran(app, cookie, db, "O2");
    await kirimForm(
      app,
      "/pengaturan/harga",
      { ukuran_tabung_id: String(ukuranId), tipe_layanan: "isi_ulang", nominal: "25000" },
      cookie
    );
    const harga = db.query("SELECT id FROM harga WHERE ukuran_tabung_id = ?").get(ukuranId) as { id: number };
    const res = await kirimForm(app, `/pengaturan/harga/${harga.id}/nonaktifkan`, {}, cookie);
    expect(res.status).toBe(303);
    expect((db.query("SELECT aktif FROM harga WHERE id = ?").get(harga.id) as { aktif: number }).aktif).toBe(0);

    const html = await (await ambil(app, "/pengaturan/harga", cookie)).text();
    expect(html).toContain("Nonaktif");
  });

  test("Pemilik dapat menambah, mengubah, menonaktifkan, dan menghapus Metode Bayar", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    const tambah = await kirimForm(app, "/pengaturan/metode-bayar", { nama: "Kartu Debit" }, cookie);
    expect(tambah.status).toBe(303);
    let html = await (await ambil(app, "/pengaturan/metode-bayar", cookie)).text();
    expect(html).toContain("Kartu Debit");

    const dup = await kirimForm(app, "/pengaturan/metode-bayar", { nama: "tunai" }, cookie);
    expect(dup.status).toBe(422);
    expect(await dup.text()).toContain("sudah ada");

    const kosong = await kirimForm(app, "/pengaturan/metode-bayar", { nama: " " }, cookie);
    expect(kosong.status).toBe(422);
    expect(await kosong.text()).toContain("wajib diisi");

    const row = db.query("SELECT id FROM metode_bayar WHERE nama = 'Kartu Debit'").get() as { id: number };
    const ubah = await kirimForm(app, `/pengaturan/metode-bayar/${row.id}`, { nama: "Debit" }, cookie);
    expect(ubah.status).toBe(303);
    expect((db.query("SELECT nama FROM metode_bayar WHERE id = ?").get(row.id) as { nama: string }).nama).toBe("Debit");

    const nonaktif = await kirimForm(app, `/pengaturan/metode-bayar/${row.id}/nonaktifkan`, {}, cookie);
    expect(nonaktif.status).toBe(303);
    expect((db.query("SELECT aktif FROM metode_bayar WHERE id = ?").get(row.id) as { aktif: number }).aktif).toBe(0);

    const hapus = await kirimForm(app, `/pengaturan/metode-bayar/${row.id}/hapus`, {}, cookie);
    expect(hapus.status).toBe(303);
    expect(db.query("SELECT id FROM metode_bayar WHERE id = ?").get(row.id)).toBeNull();
    expect(cariIdMetodeBayar(db, "Tunai")).toBeGreaterThan(0);
  });
});
