import { describe, expect, test } from "bun:test";
import {
  buatApp,
  buatPemilikDanLogin,
  htmlHalaman,
  kirimForm,
  pergerakanDariHalaman,
  saldoDariHalaman,
  saldoHttp,
  tambahUkuran
} from "./helpers";

describe("Stok dan Penyesuaian Stok", () => {
  test("Stok baru dimulai dari nol dan Penyesuaian Stok mengubah saldo serta ledger", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");

    const htmlAwal = await htmlHalaman(app, "/stok", cookie);
    expect(htmlAwal).toContain("Stok Isi");
    expect(htmlAwal).toContain("Stok Kosong");
    expect(saldoDariHalaman(htmlAwal, ukuranId)).toEqual({ isi: 0, kosong: 0 });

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

    const html = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(html, ukuranId)).toEqual({ isi: 5, kosong: 3 });
    const gerak = pergerakanDariHalaman(html).filter((m) => m.ukuranId === ukuranId);
    expect(gerak.length).toBe(1);
    expect(gerak[0]!.deltaIsi).toBe(5);
    expect(gerak[0]!.deltaKosong).toBe(3);
    expect(gerak[0]!.sumber).toBe("penyesuaian");
    expect(gerak[0]!.tanggal).toBe("2026-12-19");
    expect(html).toContain("Stok awal opname");
    expect(html).toContain("Hitung fisik");
    expect(html).toContain("Penyesuaian");
  });

  test("Penyesuaian Stok yang membuat saldo negatif ditolak utuh", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
    await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "2",
        delta_kosong: "0",
        alasan: "Awal"
      },
      cookie
    );

    const gagal = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "-3",
        delta_kosong: "0",
        alasan: "Lebih"
      },
      cookie
    );
    expect(gagal.status).toBe(409);
    expect((await gagal.text()).toLowerCase()).toContain("negatif");

    const html = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(html, ukuranId)).toEqual({ isi: 2, kosong: 0 });
    expect(pergerakanDariHalaman(html).filter((m) => m.ukuranId === ukuranId).length).toBe(1);

    const gagalKosong = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "0",
        delta_kosong: "-1",
        alasan: "Kurang kosong"
      },
      cookie
    );
    expect(gagalKosong.status).toBe(409);
    const htmlSetelah = await htmlHalaman(app, "/stok", cookie);
    expect(saldoDariHalaman(htmlSetelah, ukuranId)).toEqual({ isi: 2, kosong: 0 });
  });

  test("alasan wajib dan minimal satu delta harus diisi", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");

    const tanpaAlasan = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "1",
        delta_kosong: "0",
        alasan: " "
      },
      cookie
    );
    expect(tanpaAlasan.status).toBe(422);
    expect(await tanpaAlasan.text()).toContain("wajib diisi");

    const nol = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "0",
        delta_kosong: "0",
        alasan: "Nol"
      },
      cookie
    );
    expect(nol.status).toBe(422);

    const catatanPanjang = await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-19",
        ukuran_tabung_id: String(ukuranId),
        delta_isi: "1",
        delta_kosong: "0",
        alasan: "Valid",
        catatan: "c".repeat(600)
      },
      cookie
    );
    expect(catatanPanjang.status).toBe(422);
    const teksCatatan = await catatanPanjang.text();
    expect(teksCatatan).toContain("Catatan maksimal 500 karakter");
    expect(teksCatatan).not.toContain("Too big");
  });

  test("riwayat pergerakan stok dapat difilter tanggal dan ukuran", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranO2 = await tambahUkuran(app, cookie, "O2", "6 m3");
    const ukuranCo2 = await tambahUkuran(app, cookie, "CO2", "10 kg", "kg");

    await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-11-01",
        ukuran_tabung_id: String(ukuranO2),
        delta_isi: "1",
        delta_kosong: "0",
        alasan: "Catatan November"
      },
      cookie
    );
    await kirimForm(
      app,
      "/stok/penyesuaian",
      {
        tanggal: "2026-12-15",
        ukuran_tabung_id: String(ukuranCo2),
        delta_isi: "4",
        delta_kosong: "0",
        alasan: "Catatan Desember"
      },
      cookie
    );

    const htmlDesember = await htmlHalaman(
      app,
      "/stok?dari=2026-12-01&sampai=2026-12-31",
      cookie
    );
    expect(htmlDesember).toContain("Catatan Desember");
    expect(htmlDesember).not.toContain("Catatan November");

    const htmlFilterUkuran = await htmlHalaman(
      app,
      `/stok?ukuran_tabung_id=${ukuranO2}`,
      cookie
    );
    expect(htmlFilterUkuran).toContain("Catatan November");
    expect(htmlFilterUkuran).not.toContain("Catatan Desember");

    const htmlPenuh = await htmlHalaman(app, "/stok", cookie);
    const gerak = pergerakanDariHalaman(htmlPenuh);
    expect(gerak.some((m) => m.ukuranId === ukuranO2 && m.deltaIsi === 1)).toBe(true);
    expect(gerak.some((m) => m.ukuranId === ukuranCo2 && m.deltaIsi === 4)).toBe(true);
  });

  test("saldo selalu konsisten dengan jumlah delta di ledger", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const ukuranId = await tambahUkuran(app, cookie, "O2", "6 m3");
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
        {
          tanggal: "2026-12-19",
          ukuran_tabung_id: String(ukuranId),
          delta_isi: String(isi),
          delta_kosong: String(kosong),
          alasan: "Mutasi"
        },
        cookie
      );
      expect(res.status).toBe(303);
    }
    const html = await htmlHalaman(app, "/stok", cookie);
    const saldo = saldoDariHalaman(html, ukuranId);
    const total = pergerakanDariHalaman(html)
      .filter((m) => m.ukuranId === ukuranId)
      .reduce(
        (a, m) => ({ isi: a.isi + m.deltaIsi, kosong: a.kosong + m.deltaKosong }),
        { isi: 0, kosong: 0 }
      );
    expect(saldo.isi).toBe(total.isi);
    expect(saldo.kosong).toBe(total.kosong);
    expect(saldo).toEqual({ isi: 4, kosong: 6 });
  });
});
