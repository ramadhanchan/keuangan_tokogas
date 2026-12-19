import { describe, expect, test } from "bun:test";
import { seed } from "../src/toko/seed";
import { ambil, buatApp, buatPemilikDanLogin, kirimForm } from "./helpers";

describe("Pelanggan, Pelanggan Umum, Supplier, dan Kategori Biaya", () => {
  test("Pemilik dapat menambah dan mengubah Pelanggan beserta detailnya", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);

    const res = await kirimForm(
      app,
      "/pelanggan",
      {
        nama: "Bu Sari",
        no_hp: "08123456789",
        alamat: "Jl. Mawar 1",
        catatan: "Pelanggan setia"
      },
      cookie
    );
    expect(res.status).toBe(303);
    const row = db.query("SELECT * FROM pelanggan WHERE nama = 'Bu Sari'").get() as any;
    expect(row.no_hp).toBe("08123456789");
    expect(row.alamat).toBe("Jl. Mawar 1");
    expect(row.catatan).toBe("Pelanggan setia");

    const htmlList = await (await ambil(app, "/pelanggan", cookie)).text();
    expect(htmlList).toContain("Bu Sari");

    const htmlDetail = await (await ambil(app, `/pelanggan/${row.id}`, cookie)).text();
    expect(htmlDetail).toContain("Total Piutang");
    expect(htmlDetail).toContain("Transaksi");
    expect(htmlDetail).toContain("08123456789");

    const ubah = await kirimForm(
      app,
      `/pelanggan/${row.id}`,
      { nama: "Bu Sari Baru", no_hp: "", alamat: "", catatan: "" },
      cookie
    );
    expect(ubah.status).toBe(303);
    const setelah = db.query("SELECT * FROM pelanggan WHERE id = ?").get(row.id) as any;
    expect(setelah.nama).toBe("Bu Sari Baru");
    expect(setelah.no_hp).toBeNull();
  });

  test("nama Pelanggan kosong ditolak dengan pesan Bahasa Indonesia", async () => {
    const { app } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const res = await kirimForm(app, "/pelanggan", { nama: "   " }, cookie);
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("wajib diisi");
  });

  test("Pelanggan Umum ter-seed idempoten dan tidak dapat dihapus atau dinonaktifkan", async () => {
    const { app, db } = buatApp();
    seed(db);
    const umum = db.query("SELECT * FROM pelanggan WHERE umum = 1").all() as any[];
    expect(umum.length).toBe(1);
    expect(umum[0].nama).toBe("Pelanggan Umum");
    const cookie = await buatPemilikDanLogin(app);

    const nonaktif = await kirimForm(app, `/pelanggan/${umum[0].id}/nonaktifkan`, {}, cookie);
    expect(nonaktif.status).toBe(422);
    expect(await nonaktif.text()).toContain("tidak dapat dinonaktifkan");

    const hapus = await kirimForm(app, `/pelanggan/${umum[0].id}/hapus`, {}, cookie);
    expect(hapus.status).toBe(422);
    expect(await hapus.text()).toContain("tidak dapat dihapus");

    const html = await (await ambil(app, "/pelanggan", cookie)).text();
    expect(html).toContain("Pelanggan Umum");
  });

  test("Pemilik dapat menambah, mengubah, menonaktifkan, dan menghapus Supplier belum direferensikan", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const res = await kirimForm(
      app,
      "/pengaturan/supplier",
      { nama: "CV Gas Jaya", no_hp: "0811", catatan: "Pasok O2" },
      cookie
    );
    expect(res.status).toBe(303);
    const row = db.query("SELECT * FROM supplier WHERE nama = 'CV Gas Jaya'").get() as any;
    expect(row.no_hp).toBe("0811");

    const kosong = await kirimForm(app, "/pengaturan/supplier", { nama: "" }, cookie);
    expect(kosong.status).toBe(422);

    const ubah = await kirimForm(
      app,
      `/pengaturan/supplier/${row.id}`,
      { nama: "CV Gas Jaya Abadi", no_hp: "", catatan: "" },
      cookie
    );
    expect(ubah.status).toBe(303);
    expect((db.query("SELECT nama FROM supplier WHERE id = ?").get(row.id) as { nama: string }).nama).toBe(
      "CV Gas Jaya Abadi"
    );

    const nonaktif = await kirimForm(app, `/pengaturan/supplier/${row.id}/nonaktifkan`, {}, cookie);
    expect(nonaktif.status).toBe(303);
    expect((db.query("SELECT aktif FROM supplier WHERE id = ?").get(row.id) as { aktif: number }).aktif).toBe(0);

    const hapus = await kirimForm(app, `/pengaturan/supplier/${row.id}/hapus`, {}, cookie);
    expect(hapus.status).toBe(303);
    expect(db.query("SELECT id FROM supplier WHERE id = ?").get(row.id)).toBeNull();
  });

  test("lima Kategori Biaya ter-seed idempoten dan dapat ditambah atau dinonaktifkan", async () => {
    const { app, db } = buatApp();
    seed(db);
    const daftar = db.query("SELECT nama FROM kategori_biaya ORDER BY id").all() as { nama: string }[];
    expect(daftar.map((k) => k.nama)).toEqual([
      "Bensin/Uang Jalan",
      "Servis Kendaraan",
      "Listrik & Utilitas",
      "Kejadian Tak Terduga",
      "Lain-lain"
    ]);
    const cookie = await buatPemilikDanLogin(app);

    const tambah = await kirimForm(app, "/pengaturan/kategori-biaya", { nama: "Sewa Tempat" }, cookie);
    expect(tambah.status).toBe(303);
    const dup = await kirimForm(app, "/pengaturan/kategori-biaya", { nama: "lain-lain" }, cookie);
    expect(dup.status).toBe(422);

    const row = db.query("SELECT id FROM kategori_biaya WHERE nama = 'Sewa Tempat'").get() as { id: number };
    const nonaktif = await kirimForm(app, `/pengaturan/kategori-biaya/${row.id}/nonaktifkan`, {}, cookie);
    expect(nonaktif.status).toBe(303);
    expect(
      (db.query("SELECT aktif FROM kategori_biaya WHERE id = ?").get(row.id) as { aktif: number }).aktif
    ).toBe(0);
  });

  test("Pelanggan Umum dapat diubah datanya tetapi tetap terkunci dari hapus/nonaktif", async () => {
    const { app, db } = buatApp();
    const cookie = await buatPemilikDanLogin(app);
    const umum = db.query("SELECT id FROM pelanggan WHERE umum = 1").get() as { id: number };
    const res = await kirimForm(
      app,
      `/pelanggan/${umum.id}`,
      { nama: "Pelanggan Umum", no_hp: "0800", alamat: "Toko", catatan: "Bawaan" },
      cookie
    );
    expect(res.status).toBe(303);
    const html = await (await ambil(app, `/pelanggan/${umum.id}`, cookie)).text();
    expect(html).toContain("0800");
    const row = db.query("SELECT * FROM pelanggan WHERE id = ?").get(umum.id) as any;
    expect(row.umum).toBe(1);
    expect(row.aktif).toBe(1);
  });
});
