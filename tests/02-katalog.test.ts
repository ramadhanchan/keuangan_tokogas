import { describe, expect, test } from "bun:test";
import { ambil, buatApp, buatPemilikDanLogin, cariIdGas, kirimForm } from "./helpers";

describe("Katalog Gas dan Ukuran Tabung", () => {
  test("tujuh Gas awal ter-seed secara idempoten", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const html = await (await ambil(app, "/pengaturan/gas", cookie)).text();
    for (const nama of ["O2", "CO2", "Argon", "Nitrogen", "Armmix", "C2H2", "LPG"]) {
      expect(html).toContain(nama);
    }
    expect((db.query("SELECT COUNT(*) AS n FROM gas").get() as { n: number }).n).toBe(7);
  });

  test("Pemilik dapat menambah dan mengubah Gas serta duplikasi ditolak", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    const resTambah = await kirimForm(app, "/pengaturan/gas", { nama: "Helium" }, cookie);
    expect(resTambah.status).toBe(303);
    let html = await (await ambil(app, "/pengaturan/gas", cookie)).text();
    expect(html).toContain("Helium");

    const resDup = await kirimForm(app, "/pengaturan/gas", { nama: "helium" }, cookie);
    expect(resDup.status).toBe(422);
    expect(await resDup.text()).toContain("sudah ada");

    const resKosong = await kirimForm(app, "/pengaturan/gas", { nama: "  " }, cookie);
    expect(resKosong.status).toBe(422);
    expect(await resKosong.text()).toContain("wajib diisi");
  });

  test("ubah nama Gas dan tolak duplikat", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    await kirimForm(app, "/pengaturan/gas", { nama: "Helium" }, cookie);
    const id = cariIdGas(db, "Helium");
    const res = await kirimForm(app, `/pengaturan/gas/${id}`, { nama: "Helium 99" }, cookie);
    expect(res.status).toBe(303);
    expect(
      (db.query("SELECT nama FROM gas WHERE id = ?").get(id) as { nama: string }).nama
    ).toBe("Helium 99");
    const dup = await kirimForm(app, `/pengaturan/gas/${id}`, { nama: "O2" }, cookie);
    expect(dup.status).toBe(422);
  });

  test("menonaktifkan Gas menyembunyikannya dari pilihan formulir baru tetapi riwayat tetap ada", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idLpg = cariIdGas(db, "LPG");
    const res = await kirimForm(app, `/pengaturan/gas/${idLpg}/nonaktifkan`, {}, cookie);
    expect(res.status).toBe(303);

    const htmlGas = await (await ambil(app, "/pengaturan/gas", cookie)).text();
    expect(htmlGas).toContain("LPG");
    expect(htmlGas).toContain("Nonaktif");

    const htmlUkuran = await (await ambil(app, "/pengaturan/ukuran", cookie)).text();
    expect(htmlUkuran).not.toContain(`<option value="${idLpg}">LPG</option>`);
  });

  test("menambah, mengubah, menonaktifkan Ukuran Tabung per Gas dan menolak label ganda", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idO2 = cariIdGas(db, "O2");

    const res = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "6 m3", satuan: "m3", urutan: "1" },
      cookie
    );
    expect(res.status).toBe(303);
    const ukuran = db.query("SELECT * FROM ukuran_tabung WHERE gas_id = ?").get(idO2) as any;
    expect(ukuran.label).toBe("6 m3");
    expect(ukuran.satuan).toBe("m3");

    const dup = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "6 m3", satuan: "m3", urutan: "2" },
      cookie
    );
    expect(dup.status).toBe(422);
    expect(await dup.text()).toContain("sudah ada");

    const ubah = await kirimForm(
      app,
      `/pengaturan/ukuran/${ukuran.id}`,
      { label: "6 cubic", satuan: "liter", urutan: "3" },
      cookie
    );
    expect(ubah.status).toBe(303);
    const setelah = db.query("SELECT * FROM ukuran_tabung WHERE id = ?").get(ukuran.id) as any;
    expect(setelah.label).toBe("6 cubic");
    expect(setelah.satuan).toBe("liter");
    expect(setelah.urutan).toBe(3);

    const nonaktif = await kirimForm(
      app,
      `/pengaturan/ukuran/${ukuran.id}/nonaktifkan`,
      {},
      cookie
    );
    expect(nonaktif.status).toBe(303);
    expect(
      (db.query("SELECT aktif FROM ukuran_tabung WHERE id = ?").get(ukuran.id) as { aktif: number })
        .aktif
    ).toBe(0);
    const html = await (await ambil(app, "/pengaturan/ukuran", cookie)).text();
    expect(html).toContain("Nonaktif");
  });

  test("label sama pada Gas berbeda tetap diperbolehkan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idO2 = cariIdGas(db, "O2");
    const idCo2 = cariIdGas(db, "CO2");
    const a = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "10 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    const b = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idCo2), label: "10 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    expect(a.status).toBe(303);
    expect(b.status).toBe(303);
  });

  test("master yang sudah direferensikan tidak bisa dihapus permanen", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idO2 = cariIdGas(db, "O2");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "6 m3", satuan: "m3", urutan: "1" },
      cookie
    );
    const ukuran = db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ?").get(idO2) as {
      id: number;
    };

    const resHapusGas = await kirimForm(app, `/pengaturan/gas/${idO2}/hapus`, {}, cookie);
    expect(resHapusGas.status).toBe(422);
    expect(await resHapusGas.text()).toContain("tidak dapat dihapus");

    await kirimForm(app, "/pengaturan/gas", { nama: "Helium" }, cookie);
    const idHelium = cariIdGas(db, "Helium");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idHelium), label: "1 m3", satuan: "m3", urutan: "1" },
      cookie
    );
    const ukuranHelium = db
      .query("SELECT id FROM ukuran_tabung WHERE gas_id = ?")
      .get(idHelium) as { id: number };
    const resHapusUkuran = await kirimForm(
      app,
      `/pengaturan/ukuran/${ukuranHelium.id}/hapus`,
      {},
      cookie
    );
    expect(resHapusUkuran.status).toBe(303);
    expect(db.query("SELECT id FROM ukuran_tabung WHERE id = ?").get(ukuranHelium.id)).toBeNull();
    expect(db.query("SELECT ukuran_tabung_id FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranHelium.id)).toBeNull();
  });

  test("Ukuran Tabung baru memiliki saldo Stok Isi dan Stok Kosong mulai 0", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idO2 = cariIdGas(db, "O2");
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idO2), label: "6 m3", satuan: "m3", urutan: "1" },
      cookie
    );
    const ukuran = db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ?").get(idO2) as {
      id: number;
    };
    const saldo = db
      .query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?")
      .get(ukuran.id) as any;
    expect(saldo).toBeTruthy();
    expect(saldo.qty_isi).toBe(0);
    expect(saldo.qty_kosong).toBe(0);
  });

  test("menambah Ukuran Tabung pada Gas nonaktif ditolak", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const idLpg = cariIdGas(db, "LPG");
    await kirimForm(app, `/pengaturan/gas/${idLpg}/nonaktifkan`, {}, cookie);
    const res = await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(idLpg), label: "12 kg", satuan: "kg", urutan: "1" },
      cookie
    );
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("tidak aktif");
  });
});
