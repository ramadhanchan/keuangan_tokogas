import type { Context, Hono } from "hono";
import type { Database } from "bun:sqlite";
import { z } from "zod";
import type { Pemilik } from "../services/auth";
import { AppError } from "../errors";
import {
  bacaFormData,
  formBanyak,
  formObjek,
  parseDengan,
  tanggalSchema,
  teksOpsional,
  uangSchema,
  bulatSchema
} from "../lib/validation";
import { daftarUkuran } from "../services/katalog";
import { daftarMetodeBayar, daftarSupplier } from "../services/master";
import {
  ambilPembelian,
  catatPembelian,
  daftarPembelian,
  type ItemPembelianInput
} from "../services/pembelian";
import {
  formatRupiah,
  formatTanggal,
  labelMutasi,
  tanggalHariIni,
  validTanggal
} from "../lib/format";
import { Layout, PesanSukses } from "../views/layout";

const skemaHeader = z.object({
  tanggal: tanggalSchema("Tanggal"),
  supplier_id: z
    .coerce.number({ error: "Supplier wajib dipilih" })
    .int()
    .min(1, "Supplier wajib dipilih"),
  metode_bayar_id: z
    .coerce.number({ error: "Metode Bayar wajib dipilih" })
    .int()
    .min(1, "Metode Bayar wajib dipilih"),
  catatan: teksOpsional("Catatan", 500)
});

const skemaItem = z.object({
  ukuran_tabung_id: z
    .coerce.number({ error: "Ukuran Tabung wajib dipilih" })
    .int()
    .min(1, "Ukuran Tabung wajib dipilih"),
  mutasi: z.enum(["isi_masuk", "kosong_ke_isi", "kosong_masuk"], {
    error: "Mutasi tidak valid"
  }),
  qty: bulatSchema("Qty", 1),
  harga_beli: uangSchema("Harga Beli", 0)
});

function barisItemPembelian(ukuranList: ReturnType<typeof daftarUkuran>) {
  return (
    <tr class="item-pembelian">
      <td>
        <select class="input" name="item_ukuran_tabung_id">
          {ukuranList.map((u) => (
            <option value={String(u.id)}>
              {u.gas_nama} — {u.label} ({u.satuan})
            </option>
          ))}
        </select>
      </td>
      <td>
        <select class="input" name="item_mutasi">
          <option value="isi_masuk">Isi masuk</option>
          <option value="kosong_ke_isi">Kosong→Isi</option>
          <option value="kosong_masuk">Kosong masuk</option>
        </select>
      </td>
      <td>
        <input class="input" name="item_qty" type="number" min="1" value="1" />
      </td>
      <td>
        <input class="input" name="item_harga_beli" type="number" min="0" value="0" />
      </td>
    </tr>
  );
}

export function daftarkanPembelian(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/pembelian", (c) => {
    const pesan = c.req.query("pesan");
    const dari = c.req.query("dari") ?? "";
    const sampai = c.req.query("sampai") ?? "";
    const daftar = daftarPembelian(db, {
      dari: validTanggal(dari) ? dari : undefined,
      sampai: validTanggal(sampai) ? sampai : undefined
    });
    return c.html(
      <Layout judul="Pembelian Supplier" aktif="pembelian" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1>Pembelian Supplier</h1>
              <p class="mt-1 text-sm text-tinta/70">Catatan pembelian gas dan tabung dari Supplier.</p>
            </div>
            <a class="btn-primary" href="/pembelian/baru">
              Pembelian Baru
            </a>
          </div>
          <PesanSukses pesan={pesan} />
          <form method="get" action="/pembelian" class="card flex flex-wrap items-end gap-3">
            <div>
              <label class="label" for="beli-dari">
                Dari Tanggal
              </label>
              <input class="input" id="beli-dari" name="dari" type="date" value={dari} />
            </div>
            <div>
              <label class="label" for="beli-sampai">
                Sampai Tanggal
              </label>
              <input class="input" id="beli-sampai" name="sampai" type="date" value={sampai} />
            </div>
            <button class="btn" type="submit">
              Terapkan Filter
            </button>
          </form>
          {daftar.length === 0 ? (
            <p class="text-sm text-tinta/60">Belum ada Pembelian Supplier pada periode ini.</p>
          ) : (
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Supplier</th>
                    <th>Metode Bayar</th>
                    <th class="text-right">Total</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {daftar.map((p) => (
                    <tr
                      data-pembelian-id={String(p.id)}
                      data-tanggal={p.tanggal}
                      data-total={String(p.total)}
                    >
                      <td>{formatTanggal(p.tanggal)}</td>
                      <td>{p.supplier_nama}</td>
                      <td>{p.metode_nama}</td>
                      <td class="text-right">{formatRupiah(p.total)}</td>
                      <td>
                        <a class="btn text-xs" href={`/pembelian/${p.id}`}>
                          Detail
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Layout>
    );
  });

  app.get("/pembelian/baris-item", (c) => {
    const ukuranList = daftarUkuran(db, { aktifSaja: true });
    return c.html(barisItemPembelian(ukuranList));
  });

  app.get("/pembelian/baru", (c) => {
    const ukuranList = daftarUkuran(db, { aktifSaja: true });
    const supplierList = daftarSupplier(db, { aktifSaja: true });
    const metodeList = daftarMetodeBayar(db, { aktifSaja: true });
    return c.html(
      <Layout judul="Pembelian Baru" aktif="pembelian" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h1>Pembelian Supplier Baru</h1>
            <a class="btn" href="/pembelian">
              Kembali
            </a>
          </div>
          <form method="post" action="/pembelian" class="space-y-5">
            <div class="card grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label" for="beli-tanggal">
                  Tanggal
                </label>
                <input
                  class="input"
                  id="beli-tanggal"
                  name="tanggal"
                  type="date"
                  value={tanggalHariIni()}
                  required
                />
              </div>
              <div>
                <label class="label" for="beli-supplier">
                  Supplier
                </label>
                <select class="input" id="beli-supplier" name="supplier_id" required>
                  {supplierList.map((s) => (
                    <option value={String(s.id)}>{s.nama}</option>
                  ))}
                </select>
              </div>
              <div>
                <label class="label" for="beli-metode">
                  Metode Bayar
                </label>
                <select class="input" id="beli-metode" name="metode_bayar_id" required>
                  {metodeList.map((m) => (
                    <option value={String(m.id)}>{m.nama}</option>
                  ))}
                </select>
              </div>
              <div>
                <label class="label" for="beli-catatan">
                  Catatan (opsional)
                </label>
                <input class="input" id="beli-catatan" name="catatan" type="text" />
              </div>
            </div>

            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Ukuran Tabung</th>
                    <th>Mutasi</th>
                    <th>Qty</th>
                    <th>Harga Beli / unit</th>
                  </tr>
                </thead>
                <tbody id="daftar-item-pembelian">
                  {barisItemPembelian(ukuranList)}
                </tbody>
              </table>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="btn"
                hx-get="/pembelian/baris-item"
                hx-target="#daftar-item-pembelian"
                hx-swap="beforeend"
              >
                Tambah Item
              </button>
              <button class="btn-primary" type="submit">
                Simpan Pembelian
              </button>
            </div>
          </form>
        </div>
      </Layout>
    );
  });

  app.post("/pembelian", async (c) => {
    const fd = await bacaFormData(c);
    const header = parseDengan(skemaHeader, formObjek(fd));

    const ukuranArr = formBanyak(fd, "item_ukuran_tabung_id");
    const mutasiArr = formBanyak(fd, "item_mutasi");
    const qtyArr = formBanyak(fd, "item_qty");
    const hargaArr = formBanyak(fd, "item_harga_beli");
    const items: ItemPembelianInput[] = [];
    const jumlahBaris = Math.max(ukuranArr.length, mutasiArr.length, qtyArr.length, hargaArr.length);
    for (let i = 0; i < jumlahBaris; i++) {
      const barisMentah = {
        ukuran_tabung_id: ukuranArr[i] ?? "",
        mutasi: mutasiArr[i] ?? "",
        qty: qtyArr[i] ?? "",
        harga_beli: hargaArr[i] ?? ""
      };
      const semuaKosong =
        !barisMentah.ukuran_tabung_id &&
        !barisMentah.mutasi &&
        !barisMentah.qty &&
        !barisMentah.harga_beli;
      if (semuaKosong) continue;
      const item = parseDengan(skemaItem, barisMentah);
      items.push(item);
    }
    if (items.length === 0) throw new AppError("Minimal satu item Pembelian Supplier harus diisi");

    const id = catatPembelian(db, {
      tanggal: header.tanggal,
      supplier_id: header.supplier_id,
      metode_bayar_id: header.metode_bayar_id,
      catatan: header.catatan,
      items
    });
    return c.redirect(`/pembelian/${id}?pesan=Pembelian+Supplier+berhasil+disimpan`, 303);
  });

  app.get("/pembelian/:id", (c) => {
    const { pembelian, items } = ambilPembelian(db, Number(c.req.param("id")));
    const pesan = c.req.query("pesan");
    return c.html(
      <Layout judul={`Pembelian #${pembelian.id}`} aktif="pembelian" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <PesanSukses pesan={pesan} />
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h1>Pembelian #{pembelian.id}</h1>
            <a class="btn" href="/pembelian">
              Kembali
            </a>
          </div>
          <div
            class="card grid gap-2 text-sm sm:grid-cols-2"
            data-pembelian-detail={String(pembelian.id)}
            data-total={String(pembelian.total)}
            data-status="lunas"
          >
            <p>
              <span class="text-tinta/60">Tanggal:</span> {formatTanggal(pembelian.tanggal)}
            </p>
            <p>
              <span class="text-tinta/60">Supplier:</span> {pembelian.supplier_nama}
            </p>
            <p>
              <span class="text-tinta/60">Metode Bayar:</span> {pembelian.metode_nama}
            </p>
            <p>
              <span class="text-tinta/60">Catatan:</span> {pembelian.catatan || "-"}
            </p>
            <p class="font-semibold">
              Total: {formatRupiah(pembelian.total)}
            </p>
            <p class="text-tinta/70">Status: Lunas</p>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Gas / Ukuran</th>
                  <th>Mutasi</th>
                  <th class="text-right">Qty</th>
                  <th class="text-right">Harga Beli</th>
                  <th class="text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    data-pembelian-item-id={String(item.id)}
                    data-mutasi={item.mutasi}
                    data-qty={String(item.qty)}
                    data-harga-beli={String(item.harga_beli)}
                  >
                    <td>
                      {item.gas_nama} — {item.ukuran_label} ({item.satuan})
                    </td>
                    <td>{labelMutasi(item.mutasi)}</td>
                    <td class="text-right">{item.qty}</td>
                    <td class="text-right">{formatRupiah(item.harga_beli)}</td>
                    <td class="text-right">{formatRupiah(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Layout>
    );
  });
}
