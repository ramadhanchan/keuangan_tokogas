import { describe, expect, test } from "bun:test";
import { ambil, buatApp, buatPemilikDanLogin, cariIdGas, kirimForm } from "./helpers";

async function siapkanUkuran(app: any, cookie: string, db: any, gas = "O2", label = "6 m3") {
  const gasId = cariIdGas(db, gas);
  await kirimForm(
    app,
    "/pengaturan/ukuran",
    { gas_id: String(gasId), label, satuan: "m3", urutan: "1" },
    cookie
  );
  return (db.query("SELECT id FROM ukuran_tabung WHERE gas_id = ? AND label = ?").get(gasId, label) as { id: number }).id;
}

describe("Stok dan Penyesuaian Stok", () => {
  test("Stok baru dimulai dari nol dan Penyesuaian Stok mengubah saldo serta ledger", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await siapkanUkuran(app, cookie, db);

    const awal = await (await ambil(app, "/stok", cookie)).text();
    expect(awal).toContain("Stok Isi");
    expect(awal).toContain("Stok Kosong");

    const res = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "5",
        delta_kosong: "3",
        alasan: "Stok awal opname",
        catatan: "Hitung fisik"
      },
      cookie
    );
    expect(res.status).toBe(303);

    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(5);
    expect(saldo.qty_kosong).toBe(3);

    const gerak = db.query("SELECT * FROM stok_movement WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(gerak.delta_isi).toBe(5);
    expect(gerak.delta_kosong).toBe(3);
    expect(gerak.sumber).toBe("penyesuaian");
    expect(gerak.alasan).toBe("Stok awal opname");
    expect(gerak.catatan).toBe("Hitung fisik");
    expect(gerak.tanggal).toBe("2026-12-19");

    const html = await (await ambil(app, "/stok", cookie)).text();
    expect(html).toContain("Stok awal opname");
    expect(html).toContain("Penyesuaian");
    expect(html).toContain(">5<");
    expect(html).toContain(">3<");
  });

  test("Penyesuaian Stok yang membuat saldo negatif ditolak utuh", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await siapkanUkuran(app, cookie, db);
    await kirimForm(
      app,
      "/stok/penyesuaian",
      { tanggal: "2026-12-19", ukuran_tabung_id: String(ukuranId), delta_isi: "2", delta_kosong: "0", alasan: "Awal" },
      cookie
    );

    const gagal = await kirimForm(
      app,
      "/stok/penyesuaian",
      { tanggal: "2026-12-19", ukuran_tabung_id: String(ukuranId), delta_isi: "-3", delta_kosong: "0", alasan: "Lebih" },
      cookie
    );
    expect(gagal.status).toBe(400);
    expect((await gagal.text()).toLowerCase()).toContain("negatif");

    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    expect(saldo.qty_isi).toBe(2);
    expect(saldo.qty_kosong).toBe(0);
    expect((db.query("SELECT COUNT(*) AS n FROM stok_movement WHERE ukuran_tabung_id = ?").get(ukuranId) as { n: number }).n).toBe(1);

    const gagalKosong = await kirimForm(
      app,
      "/stok/penyesuaian",
      { tanggal: "2026-12-19", ukuran_tabung_id: String(ukuranId), delta_isi: "0", delta_kosong: "-1", alasan: "Kurang kosong" },
      cookie
    );
    expect(gagalKosong.status).toBe(400);
  });

  test("alasan wajib dan minimal satu delta harus diisi", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await siapkanUkuran(app, cookie, db);

    const tanpaAlasan = await kirimForm(
      app,
      "/stok/penyesuaian",
      { tanggal: "2026-12-19", ukuran_tabung_id: String(ukuranId), delta_isi: "1", delta_kosong: "0", alasan: " " },
      cookie
    );
    expect(tanpaAlasan.status).toBe(400);
    expect(await tanpaAlasan.text()).toContain("wajib diisi");

    const nol = await kirimForm(
      app,
      "/stok/penyesuaian",
      { tanggal: "2026-12-19", ukuran_tabung_id: String(ukuranId), delta_isi: "0", delta_kosong: "0", alasan: "Nol" },
      cookie
    );
    expect(nol.status).toBe(400);
  });

  test("riwayat pergerakan stok dapat difilter tanggal dan ukuran", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranO2 = await siapkanUkuran(app, cookie, db, "O2", "6 m3");
    const ukuranCo2 = await siapkanUkuran(app, cookie, db, "CO2", "10 kg");

    await kirimForm(
      app,
      "/stok/penyesuaian",
      { tanggal: "2026-11-01", ukuran_tabung_id: String(ukuranO2), delta_isi: "1", delta_kosong: "0", alasan: "Catatan November" },
      cookie
    );
    await kirimForm(
      app,
      "/stok/penyesuaian",
      { tanggal: "2026-12-15", ukuran_tabung_id: String(ukuranCo2), delta_isi: "4", delta_kosong: "0", alasan: "Catatan Desember" },
      cookie
    );

    const htmlDesember = await (await ambil(app, "/stok?dari=2026-12-01&sampai=2026-12-31", cookie)).text();
    expect(htmlDesember).toContain("Catatan Desember");
    expect(htmlDesember).not.toContain("Catatan November");

    const htmlFilterUkuran = await (await ambil(app, `/stok?ukuran_tabung_id=${ukuranO2}`, cookie)).text();
    expect(htmlFilterUkuran).toContain("Catatan November");
    expect(htmlFilterUkuran).not.toContain("Catatan Desember");
  });

  test("saldo selalu konsisten dengan jumlah delta di ledger", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await siapkanUkuran(app, cookie, db);
    const langkah = [
      [5, 2],
      [-2, 3],
      [1, -4],
      [0, 5]
    ];
    for (const [isi, kosong] of langkah) {
      const res = await kirimForm(
        app,
        "/stok/penyesuaian",
        { tanggal: "2026-12-19", ukuran_tabung_id: String(ukuranId), delta_isi: String(isi), delta_kosong: String(kosong), alasan: "Mutasi" },
        cookie
      );
      expect(res.status).toBe(303);
    }
    const saldo = db.query("SELECT * FROM stok_balance WHERE ukuran_tabung_id = ?").get(ukuranId) as any;
    const total = db
      .query("SELECT COALESCE(SUM(delta_isi),0) AS isi, COALESCE(SUM(delta_kosong),0) AS kosong FROM stok_movement WHERE ukuran_tabung_id = ?")
      .get(ukuranId) as { isi: number; kosong: number };
    expect(saldo.qty_isi).toBe(total.isi);
    expect(saldo.qty_kosong).toBe(total.kosong);
    expect(saldo.qty_isi).toBe(4);
    expect(saldo.qty_kosong).toBe(6);
  });
});
