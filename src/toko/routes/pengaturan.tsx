import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { bulatSchema, parseDengan, teksWajib } from "../lib/validation";
import {
  aturAktifGas,
  aturAktifUkuran,
  daftarGas,
  daftarUkuran,
  hapusGas,
  hapusUkuran,
  tambahGas,
  tambahUkuran,
  ubahGas,
  ubahUkuran
} from "../services/katalog";
import { Layout, PesanSukses } from "../views/layout";
import { JudulPengaturan } from "../views/pengaturan";

export function daftarkanPengaturan(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;

  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  const skemaNama = z.object({ nama: teksWajib("Nama Gas", 100) });
  const skemaTambahUkuran = z.object({
    gas_id: bulatSchema("Gas", 1),
    label: teksWajib("Label", 100),
    satuan: z.enum(["m3", "kg", "liter"], { error: "Satuan harus m3, kg, atau liter" }),
    urutan: z
      .string()
      .trim()
      .optional()
      .transform((s) => (s && s.length > 0 ? s : "0"))
      .pipe(bulatSchema("Urutan", 0))
  });
  const skemaUbahUkuran = z.object({
    label: teksWajib("Label", 100),
    satuan: z.enum(["m3", "kg", "liter"], { error: "Satuan harus m3, kg, atau liter" }),
    urutan: z
      .string()
      .trim()
      .optional()
      .transform((s) => (s && s.length > 0 ? s : "0"))
      .pipe(bulatSchema("Urutan", 0))
  });

  app.get("/pengaturan", (c) => c.redirect("/pengaturan/gas", 303));

  app.get("/pengaturan/gas", (c) => {
    const pesan = c.req.query("pesan");
    const daftar = daftarGas(db);
    return c.html(
      <Layout judul="Pengaturan Gas" aktif="pengaturan" namaPemilik={pemilikDari(c).nama}>
        <JudulPengaturan judul="Gas" aktif="gas">
          <PesanSukses pesan={pesan} />
          <form method="post" action="/pengaturan/gas" class="card mb-5 flex flex-wrap items-end gap-3">
            <div class="min-w-52 flex-1">
              <label class="label" for="nama-gas-baru">
                Nama Gas Baru
              </label>
              <input class="input" id="nama-gas-baru" name="nama" type="text" required />
            </div>
            <button class="btn-primary" type="submit">
              Tambah Gas
            </button>
          </form>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((gas) => (
                  <tr data-gas-id={String(gas.id)} data-nama={gas.nama} data-aktif={String(gas.aktif)}>
                    <td>
                      <form
                        method="post"
                        action={`/pengaturan/gas/${gas.id}`}
                        class="flex flex-wrap items-center gap-2"
                      >
                        <input class="input max-w-52" name="nama" type="text" value={gas.nama} />
                        <button class="btn text-xs" type="submit">
                          Simpan
                        </button>
                      </form>
                    </td>
                    <td>{gas.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <div class="flex flex-wrap gap-2">
                        <form
                          method="post"
                          action={`/pengaturan/gas/${gas.id}/${gas.aktif ? "nonaktifkan" : "aktifkan"}`}
                        >
                          <button class="btn text-xs" type="submit">
                            {gas.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </form>
                        <form method="post" action={`/pengaturan/gas/${gas.id}/hapus`}>
                          <button class="btn-danger text-xs" type="submit">
                            Hapus
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </JudulPengaturan>
      </Layout>
    );
  });

  app.post("/pengaturan/gas", async (c) => {
    const body = await c.req.parseBody();
    const { nama } = parseDengan(skemaNama, body);
    tambahGas(db, nama);
    return c.redirect("/pengaturan/gas?pesan=Gas+berhasil+ditambahkan", 303);
  });

  app.post("/pengaturan/gas/:id", async (c) => {
    const body = await c.req.parseBody();
    const { nama } = parseDengan(skemaNama, body);
    ubahGas(db, Number(c.req.param("id")), nama);
    return c.redirect("/pengaturan/gas?pesan=Gas+berhasil+diubah", 303);
  });

  app.post("/pengaturan/gas/:id/nonaktifkan", (c) => {
    aturAktifGas(db, Number(c.req.param("id")), false);
    return c.redirect("/pengaturan/gas?pesan=Gas+dinonaktifkan", 303);
  });

  app.post("/pengaturan/gas/:id/aktifkan", (c) => {
    aturAktifGas(db, Number(c.req.param("id")), true);
    return c.redirect("/pengaturan/gas?pesan=Gas+diaktifkan", 303);
  });

  app.post("/pengaturan/gas/:id/hapus", (c) => {
    hapusGas(db, Number(c.req.param("id")));
    return c.redirect("/pengaturan/gas?pesan=Gas+dihapus", 303);
  });

  app.get("/pengaturan/ukuran", (c) => {
    const pesan = c.req.query("pesan");
    const gasAktif = daftarGas(db, { aktifSaja: true });
    const daftar = daftarUkuran(db);
    return c.html(
      <Layout judul="Pengaturan Ukuran Tabung" aktif="pengaturan" namaPemilik={pemilikDari(c).nama}>
        <JudulPengaturan judul="Ukuran Tabung" aktif="ukuran">
          <PesanSukses pesan={pesan} />
          <form
            method="post"
            action="/pengaturan/ukuran"
            class="card mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
          >
            <div>
              <label class="label" for="ukuran-gas">
                Gas
              </label>
              <select class="input" id="ukuran-gas" name="gas_id" required>
                {gasAktif.map((gas) => (
                  <option value={String(gas.id)}>{gas.nama}</option>
                ))}
              </select>
            </div>
            <div>
              <label class="label" for="ukuran-label">
                Label
              </label>
              <input class="input" id="ukuran-label" name="label" type="text" required />
            </div>
            <div>
              <label class="label" for="ukuran-satuan">
                Satuan
              </label>
              <select class="input" id="ukuran-satuan" name="satuan">
                <option value="m3">m3</option>
                <option value="kg">kg</option>
                <option value="liter">liter</option>
              </select>
            </div>
            <div>
              <label class="label" for="ukuran-urutan">
                Urutan
              </label>
              <input class="input" id="ukuran-urutan" name="urutan" type="number" min="0" value="0" />
            </div>
            <button class="btn-primary" type="submit">
              Tambah Ukuran
            </button>
          </form>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Gas</th>
                  <th>Label, Satuan, Urutan</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {daftar.map((ukuran) => (
                  <tr
                    data-ukuran-id={String(ukuran.id)}
                    data-gas={ukuran.gas_nama ?? ""}
                    data-label={ukuran.label}
                    data-satuan={ukuran.satuan}
                    data-urutan={String(ukuran.urutan)}
                    data-aktif={String(ukuran.aktif)}
                  >
                    <td>{ukuran.gas_nama}</td>
                    <td colSpan={1}>
                      <form
                        method="post"
                        action={`/pengaturan/ukuran/${ukuran.id}`}
                        class="flex flex-wrap items-center gap-2"
                      >
                        <input
                          class="input max-w-32"
                          name="label"
                          type="text"
                          value={ukuran.label}
                        />
                        <select class="input max-w-24" name="satuan">
                          {(["m3", "kg", "liter"] as const).map((s) => (
                            <option value={s} selected={s === ukuran.satuan}>
                              {s}
                            </option>
                          ))}
                        </select>
                        <input
                          class="input max-w-20"
                          name="urutan"
                          type="number"
                          min="0"
                          value={String(ukuran.urutan)}
                        />
                        <button class="btn text-xs" type="submit">
                          Simpan
                        </button>
                      </form>
                    </td>
                    <td>{ukuran.aktif ? "Aktif" : "Nonaktif"}</td>
                    <td>
                      <div class="flex flex-wrap gap-2">
                        <form
                          method="post"
                          action={`/pengaturan/ukuran/${ukuran.id}/${ukuran.aktif ? "nonaktifkan" : "aktifkan"}`}
                        >
                          <button class="btn text-xs" type="submit">
                            {ukuran.aktif ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                        </form>
                        <form method="post" action={`/pengaturan/ukuran/${ukuran.id}/hapus`}>
                          <button class="btn-danger text-xs" type="submit">
                            Hapus
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </JudulPengaturan>
      </Layout>
    );
  });

  app.post("/pengaturan/ukuran", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaTambahUkuran, body);
    tambahUkuran(db, input);
    return c.redirect("/pengaturan/ukuran?pesan=Ukuran+Tabung+berhasil+ditambahkan", 303);
  });

  app.post("/pengaturan/ukuran/:id", async (c) => {
    const body = await c.req.parseBody();
    const input = parseDengan(skemaUbahUkuran, body);
    ubahUkuran(db, Number(c.req.param("id")), input);
    return c.redirect("/pengaturan/ukuran?pesan=Ukuran+Tabung+berhasil+diubah", 303);
  });

  app.post("/pengaturan/ukuran/:id/nonaktifkan", (c) => {
    aturAktifUkuran(db, Number(c.req.param("id")), false);
    return c.redirect("/pengaturan/ukuran?pesan=Ukuran+Tabung+dinonaktifkan", 303);
  });

  app.post("/pengaturan/ukuran/:id/aktifkan", (c) => {
    aturAktifUkuran(db, Number(c.req.param("id")), true);
    return c.redirect("/pengaturan/ukuran?pesan=Ukuran+Tabung+diaktifkan", 303);
  });

  app.post("/pengaturan/ukuran/:id/hapus", (c) => {
    hapusUkuran(db, Number(c.req.param("id")));
    return c.redirect("/pengaturan/ukuran?pesan=Ukuran+Tabung+dihapus", 303);
  });
}
