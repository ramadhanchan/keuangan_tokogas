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
import { daftarHarga, daftarUkuran } from "../services/katalog";
import { ambilPelangganUmum, daftarPelanggan } from "../services/pelanggan";
import { daftarMetodeBayar } from "../services/referensi";
import { TIPE_LAYANAN } from "../lib/domain";
import { ambilHpp } from "../services/pembelian";
import {
  ambilTransaksi,
  catatTransaksi,
  daftarTransaksi,
  selesaikanItemIsiUlang,
  type ItemTransaksiInput
} from "../services/transaksi";
import { catatPembayaran } from "../services/pembayaran";
import {
  formatRupiah,
  formatTanggal,
  labelTipeLayanan,
  tanggalHariIni,
  validTanggal
} from "../lib/format";
import { Layout, PesanSukses } from "../views/layout";

const skemaHeader = z.object({
  pelanggan_id: z
    .coerce.number({ error: "Pelanggan wajib dipilih" })
    .int()
    .min(1, "Pelanggan wajib dipilih"),
  tanggal: tanggalSchema("Tanggal"),
  catatan: teksOpsional("Catatan", 500)
});

const skemaItem = z.object({
  ukuran_tabung_id: z
    .coerce.number({ error: "Ukuran Tabung wajib dipilih" })
    .int()
    .min(1, "Ukuran Tabung wajib dipilih"),
  tipe_layanan: z.enum([...TIPE_LAYANAN], {
    error: "Tipe layanan tidak valid"
  }),
  qty: bulatSchema("Qty", 1)
});

const skemaPembayaran = z.object({
  tanggal: tanggalSchema("Tanggal Pembayaran"),
  metode_bayar_id: z
    .coerce.number({ error: "Metode Bayar wajib dipilih" })
    .int()
    .min(1, "Metode Bayar wajib dipilih"),
  nominal: uangSchema("Nominal Pembayaran", 1),
  catatan: teksOpsional("Catatan", 500)
});

function dataBarisTransaksi(db: Database) {
  const hargaAktif = daftarHarga(db, { aktifSaja: true });
  const ukuranIdsBerharga = new Set(hargaAktif.map((h) => h.ukuran_tabung_id));
  const ukuranList = daftarUkuran(db, { aktifSaja: true }).filter((u) =>
    ukuranIdsBerharga.has(u.id)
  );
  return { ukuranList, hargaAktif };
}

function barisItemTransaksi(
  ukuranList: ReturnType<typeof daftarUkuran>,
  hargaList: ReturnType<typeof daftarHarga>,
  ukuranTerpilih?: number,
  qty = "1"
) {
  const idTerpilih = ukuranTerpilih ?? ukuranList[0]?.id;
  const layananTersedia = hargaList
    .filter((h) => h.ukuran_tabung_id === idTerpilih)
    .map((h) => h.tipe_layanan);
  return (
    <tr class="item-transaksi">
      <td>
        <select
          class="input"
          name="item_ukuran_tabung_id"
          hx-get="/transaksi/baris-item"
          hx-trigger="change"
          hx-target="closest tr"
          hx-swap="outerHTML"
          hx-include="closest tr"
        >
          {ukuranList.map((u) => (
            <option value={String(u.id)} selected={u.id === idTerpilih}>
              {u.gas_nama} — {u.label} ({u.satuan})
            </option>
          ))}
        </select>
      </td>
      <td>
        <select class="input" name="item_tipe_layanan">
          {layananTersedia.length === 0 ? (
            <option value="">Tidak ada Harga aktif</option>
          ) : (
            layananTersedia.map((t) => (
              <option value={t}>{labelTipeLayanan(t)}</option>
            ))
          )}
        </select>
      </td>
      <td>
        <input class="input" name="item_qty" type="number" min="1" value={qty} />
      </td>
    </tr>
  );
}

export function daftarkanTransaksi(app: Hono<any>, deps: { db: Database }) {
  const { db } = deps;
  const pemilikDari = (c: Context) => c.get("pemilik") as Pemilik;

  app.get("/transaksi", (c) => {
    const pesan = c.req.query("pesan");
    const dari = c.req.query("dari") ?? "";
    const sampai = c.req.query("sampai") ?? "";
    const statusParam = c.req.query("status") ?? "";
    const status =
      statusParam === "lunas" || statusParam === "piutang" ? statusParam : "";
    const daftar = daftarTransaksi(db, {
      dari: validTanggal(dari) ? dari : undefined,
      sampai: validTanggal(sampai) ? sampai : undefined,
      status
    });
    return c.html(
      <Layout judul="Transaksi" aktif="transaksi" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1>Transaksi</h1>
              <p class="mt-1 text-sm text-tinta/70">Catatan layanan gas untuk Pelanggan.</p>
            </div>
            <a class="btn-primary" href="/transaksi/baru">
              Transaksi Baru
            </a>
          </div>
          <PesanSukses pesan={pesan} />
          <form method="get" action="/transaksi" class="card grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
            <div>
              <label class="label" for="trx-dari">
                Dari Tanggal
              </label>
              <input class="input" id="trx-dari" name="dari" type="date" value={dari} />
            </div>
            <div>
              <label class="label" for="trx-sampai">
                Sampai Tanggal
              </label>
              <input class="input" id="trx-sampai" name="sampai" type="date" value={sampai} />
            </div>
            <div>
              <label class="label" for="trx-status">
                Status Pelunasan
              </label>
              <select class="input" id="trx-status" name="status">
                <option value="">Semua</option>
                <option value="lunas" selected={status === "lunas"}>
                  Lunas
                </option>
                <option value="piutang" selected={status === "piutang"}>
                  Piutang
                </option>
              </select>
            </div>
            <button class="btn" type="submit">
              Terapkan Filter
            </button>
          </form>
          {daftar.length === 0 ? (
            <p class="text-sm text-tinta/60">Belum ada Transaksi pada filter ini.</p>
          ) : (
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Pelanggan</th>
                    <th class="text-right">Total</th>
                    <th class="text-right">Sisa Piutang</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {daftar.map((t) => (
                    <tr
                      data-transaksi-id={String(t.id)}
                      data-status-bayar={t.status_bayar}
                      data-total={String(t.total)}
                      data-sisa={String(t.sisa)}
                    >
                      <td>{formatTanggal(t.tanggal)}</td>
                      <td>{t.pelanggan_nama}</td>
                      <td class="text-right">{formatRupiah(t.total)}</td>
                      <td class="text-right">{formatRupiah(t.sisa)}</td>
                      <td>{t.status_bayar === "lunas" ? "Lunas" : "Piutang"}</td>
                      <td>
                        <a class="btn text-xs" href={`/transaksi/${t.id}`}>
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

  app.get("/transaksi/baris-item", (c) => {
    const { ukuranList, hargaAktif } = dataBarisTransaksi(db);
    const ukuranParam = c.req.query("item_ukuran_tabung_id") ?? "";
    const ukuranId = /^\d+$/.test(ukuranParam) ? Number(ukuranParam) : undefined;
    const qtyParam = c.req.query("item_qty") ?? "";
    const qty = /^\d+$/.test(qtyParam) && Number(qtyParam) > 0 ? qtyParam : "1";
    return c.html(barisItemTransaksi(ukuranList, hargaAktif, ukuranId, qty));
  });

  app.get("/transaksi/baru", (c) => {
    const { ukuranList, hargaAktif } = dataBarisTransaksi(db);
    const pelangganList = daftarPelanggan(db, { aktifSaja: true });
    const metodeList = daftarMetodeBayar(db, { aktifSaja: true });
    const umum = ambilPelangganUmum(db);
    const ukuranHppNol = ukuranList.filter((u) => ambilHpp(db, u.id) === 0);
    return c.html(
      <Layout judul="Transaksi Baru" aktif="transaksi" namaPemilik={pemilikDari(c).nama}>
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h1>Transaksi Baru</h1>
            <a class="btn" href="/transaksi">
              Kembali
            </a>
          </div>
          {ukuranHppNol.length > 0 ? (
            <div class="alert-kuning">
              Peringatan: HPP untuk{" "}
              {ukuranHppNol.map((u) => `${u.gas_nama} — ${u.label}`).join(", ")} masih Rp 0.
              Laba Kotor belum bermakna sebelum ada Pembelian Supplier untuk ukuran tersebut.
            </div>
          ) : null}
          <form method="post" action="/transaksi" class="space-y-5">
            <div class="card grid gap-3 sm:grid-cols-2">
              <div>
                <label class="label" for="trx-pelanggan">
                  Pelanggan
                </label>
                <select class="input" id="trx-pelanggan" name="pelanggan_id" required>
                  {pelangganList.map((p) => (
                    <option value={String(p.id)} selected={p.id === umum.id}>
                      {p.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label class="label" for="trx-tanggal">
                  Tanggal
                </label>
                <input
                  class="input"
                  id="trx-tanggal"
                  name="tanggal"
                  type="date"
                  value={tanggalHariIni()}
                  required
                />
              </div>
              <div class="sm:col-span-2">
                <label class="label" for="trx-catatan">
                  Catatan (opsional)
                </label>
                <input class="input" id="trx-catatan" name="catatan" type="text" />
              </div>
            </div>
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Ukuran Tabung</th>
                    <th>Tipe Layanan</th>
                    <th>Qty</th>
                  </tr>
                </thead>
                <tbody id="daftar-item-transaksi">
                  {barisItemTransaksi(ukuranList, hargaAktif)}
                </tbody>
              </table>
            </div>
            <p class="text-xs text-tinta/60">
              Harga satuan diambil otomatis dari master Harga dan tidak dapat diubah di formulir.
            </p>

            <div class="card space-y-3">
              <div>
                <h2>Pembayaran Saat Transaksi (opsional)</h2>
                <p class="mt-1 text-xs text-tinta/60">
                  Transaksi dengan Pelanggan Umum wajib lunas saat dibuat. Pembayaran sebagian hanya
                  untuk Pelanggan lain dan menjadi Piutang.
                </p>
              </div>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
                <div>
                  <label class="label" for="trx-bayar-tanggal">
                    Tanggal Pembayaran
                  </label>
                  <input
                    class="input"
                    id="trx-bayar-tanggal"
                    name="bayar_tanggal"
                    type="date"
                    value={tanggalHariIni()}
                  />
                </div>
                <div>
                  <label class="label" for="trx-bayar-metode">
                    Metode Bayar
                  </label>
                  <select class="input" id="trx-bayar-metode" name="bayar_metode_bayar_id">
                    <option value="">Tanpa pembayaran</option>
                    {metodeList.map((m) => (
                      <option value={String(m.id)}>{m.nama}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label class="label" for="trx-bayar-nominal">
                    Nominal (Rp)
                  </label>
                  <input
                    class="input"
                    id="trx-bayar-nominal"
                    name="bayar_nominal"
                    type="number"
                    min="1"
                    placeholder="Sama dengan total untuk Pelanggan Umum"
                  />
                </div>
                <div>
                  <label class="label" for="trx-bayar-catatan">
                    Catatan Pembayaran
                  </label>
                  <input class="input" id="trx-bayar-catatan" name="bayar_catatan" type="text" />
                </div>
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              <button
                type="button"
                class="btn"
                hx-get="/transaksi/baris-item"
                hx-target="#daftar-item-transaksi"
                hx-swap="beforeend"
              >
                Tambah Item
              </button>
              <button class="btn-primary" type="submit">
                Simpan Transaksi
              </button>
            </div>
          </form>
        </div>
      </Layout>
    );
  });

  app.post("/transaksi", async (c) => {
    const fd = await bacaFormData(c);
    const objek = formObjek(fd);
    const header = parseDengan(skemaHeader, objek);
    const ukuranArr = formBanyak(fd, "item_ukuran_tabung_id");
    const tipeArr = formBanyak(fd, "item_tipe_layanan");
    const qtyArr = formBanyak(fd, "item_qty");
    const items: ItemTransaksiInput[] = [];
    const jumlahBaris = Math.max(ukuranArr.length, tipeArr.length, qtyArr.length);
    for (let i = 0; i < jumlahBaris; i++) {
      const mentah = {
        ukuran_tabung_id: ukuranArr[i] ?? "",
        tipe_layanan: tipeArr[i] ?? "",
        qty: qtyArr[i] ?? ""
      };
      const semuaKosong = !mentah.ukuran_tabung_id && !mentah.tipe_layanan && !mentah.qty;
      if (semuaKosong) continue;
      items.push(parseDengan(skemaItem, mentah));
    }
    if (items.length === 0) throw new AppError("Minimal satu item Transaksi harus diisi");

    const bayarMetode = (objek.bayar_metode_bayar_id ?? "").trim();
    const bayarNominal = (objek.bayar_nominal ?? "").trim();
    let pembayaran = null;
    if (bayarMetode || bayarNominal) {
      const dataBayar = parseDengan(skemaPembayaran, {
        tanggal: objek.bayar_tanggal && objek.bayar_tanggal.trim() ? objek.bayar_tanggal : header.tanggal,
        metode_bayar_id: bayarMetode,
        nominal: bayarNominal,
        catatan: objek.bayar_catatan ?? ""
      });
      pembayaran = dataBayar;
    }

    const id = catatTransaksi(db, {
      pelanggan_id: header.pelanggan_id,
      tanggal: header.tanggal,
      catatan: header.catatan,
      items,
      pembayaran
    });
    return c.redirect(`/transaksi/${id}?pesan=Transaksi+berhasil+disimpan`, 303);
  });

  app.post("/transaksi/:id/pembayaran", async (c) => {
    const id = Number(c.req.param("id"));
    const body = await c.req.parseBody();
    const input = parseDengan(skemaPembayaran, {
      tanggal:
        typeof body.tanggal === "string" && body.tanggal.trim() ? body.tanggal : tanggalHariIni(),
      metode_bayar_id: body.metode_bayar_id ?? "",
      nominal: body.nominal ?? "",
      catatan: typeof body.catatan === "string" ? body.catatan : ""
    });
    catatPembayaran(db, {
      transaksi_id: id,
      tanggal: input.tanggal,
      metode_bayar_id: input.metode_bayar_id,
      nominal: input.nominal,
      catatan: input.catatan
    });
    return c.redirect(`/transaksi/${id}?pesan=Pembayaran+berhasil+disimpan`, 303);
  });

  app.get("/transaksi/:id", (c) => {
    const data = ambilTransaksi(db, Number(c.req.param("id")));
    const pesan = c.req.query("pesan");
    const metodeList = daftarMetodeBayar(db, { aktifSaja: true });
    const hppNol = data.items.filter((i) => i.hpp_satuan === 0);
    return c.html(
      <Layout
        judul={`Transaksi #${data.transaksi.id}`}
        aktif="transaksi"
        namaPemilik={pemilikDari(c).nama}
      >
        <div class="space-y-5">
          <PesanSukses pesan={pesan} />
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1>Transaksi #{data.transaksi.id}</h1>
              <p class="mt-1 text-sm text-tinta/70">
                {formatTanggal(data.transaksi.tanggal)} · {data.transaksi.pelanggan_nama}
              </p>
            </div>
            <a class="btn" href="/transaksi">
              Kembali
            </a>
          </div>
          {hppNol.length > 0 ? (
            <div class="alert-kuning">
              Peringatan: HPP untuk{" "}
              {hppNol
                .map((i) => `${i.gas_nama} — ${i.ukuran_label}`)
                .filter((v, i, a) => a.indexOf(v) === i)
                .join(", ")}{" "}
              masih Rp 0 saat Transaksi dibuat.
            </div>
          ) : null}
          <div
            class="card grid gap-2 text-sm sm:grid-cols-2"
            data-transaksi-detail={String(data.transaksi.id)}
            data-total={String(data.transaksi.total)}
            data-sisa={String(data.sisa)}
            data-status-bayar={data.status_bayar}
            data-pelanggan-id={String(data.transaksi.pelanggan_id)}
          >
            <p>
              <span class="text-tinta/60">Pelanggan:</span>{" "}
              <a class="underline" href={`/pelanggan/${data.transaksi.pelanggan_id}`}>
                {data.transaksi.pelanggan_nama}
              </a>
            </p>
            <p>
              <span class="text-tinta/60">Catatan:</span> {data.transaksi.catatan || "-"}
            </p>
            <p class="font-semibold">
              Total: {formatRupiah(data.transaksi.total)}
            </p>
            <p>
              <span class="text-tinta/60">Status Pelunasan:</span>{" "}
              {data.status_bayar === "lunas" ? "Lunas" : "Piutang"}
            </p>
            <p>
              <span class="text-tinta/60">Dibayar:</span> {formatRupiah(data.dibayar)}
            </p>
            <p class="font-semibold">
              Sisa Piutang: {formatRupiah(data.sisa)}
            </p>
          </div>

          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Gas / Ukuran</th>
                  <th>Layanan</th>
                  <th class="text-right">Qty</th>
                  <th class="text-right">Harga Satuan</th>
                  <th class="text-right">HPP Satuan</th>
                  <th class="text-right">Subtotal</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr
                    data-item-id={String(item.id)}
                    data-tipe-layanan={item.tipe_layanan}
                    data-qty={String(item.qty)}
                    data-status={item.status}
                    data-selesai-at={item.selesai_at ?? ""}
                    data-harga-satuan={String(item.harga_satuan)}
                    data-hpp-satuan={String(item.hpp_satuan)}
                  >
                    <td>
                      {item.gas_nama} — {item.ukuran_label} ({item.satuan})
                    </td>
                    <td>{labelTipeLayanan(item.tipe_layanan)}</td>
                    <td class="text-right">{item.qty}</td>
                    <td class="text-right">{formatRupiah(item.harga_satuan)}</td>
                    <td class="text-right">{formatRupiah(item.hpp_satuan)}</td>
                    <td class="text-right">{formatRupiah(item.qty * item.harga_satuan)}</td>
                    <td>{item.status === "diterima" ? "Diterima" : "Selesai"}</td>
                    <td>
                      {item.tipe_layanan === "isi_ulang" && item.status === "diterima" ? (
                        <form
                          method="post"
                          action={`/transaksi/${data.transaksi.id}/item/${item.id}/selesaikan`}
                        >
                          <button class="btn-primary text-xs" type="submit">
                            Selesaikan
                          </button>
                        </form>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div class="card space-y-4">
            <h2>Pembayaran</h2>
            {data.pembayaran.length === 0 ? (
              <p class="text-sm text-tinta/60">Belum ada pembayaran.</p>
            ) : (
              <div class="table-wrap">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>Metode Bayar</th>
                      <th class="text-right">Nominal</th>
                      <th>Catatan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.pembayaran.map((p) => (
                      <tr
                        data-pembayaran-id={String(p.id)}
                        data-metode-bayar-id={String(p.metode_bayar_id)}
                        data-nominal={String(p.nominal)}
                      >
                        <td>{formatTanggal(p.tanggal)}</td>
                        <td>{p.metode_nama}</td>
                        <td class="text-right">{formatRupiah(p.nominal)}</td>
                        <td>{p.catatan || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.sisa > 0 ? (
              <form
                method="post"
                action={`/transaksi/${data.transaksi.id}/pembayaran`}
                class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
              >
                <div>
                  <label class="label" for="bayar-tanggal">
                    Tanggal
                  </label>
                  <input
                    class="input"
                    id="bayar-tanggal"
                    name="tanggal"
                    type="date"
                    value={tanggalHariIni()}
                    required
                  />
                </div>
                <div>
                  <label class="label" for="bayar-metode">
                    Metode Bayar
                  </label>
                  <select class="input" id="bayar-metode" name="metode_bayar_id" required>
                    {metodeList.map((m) => (
                      <option value={String(m.id)}>{m.nama}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label class="label" for="bayar-nominal">
                    Nominal (Rp)
                  </label>
                  <input
                    class="input"
                    id="bayar-nominal"
                    name="nominal"
                    type="number"
                    min="1"
                    value={String(data.sisa)}
                    required
                  />
                </div>
                <div>
                  <label class="label" for="bayar-catatan">
                    Catatan (opsional)
                  </label>
                  <input class="input" id="bayar-catatan" name="catatan" type="text" />
                </div>
                <div class="sm:col-span-2 lg:col-span-4">
                  <button class="btn-primary" type="submit">
                    Tambah Pembayaran
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </Layout>
    );
  });

  app.post("/transaksi/:id/item/:itemId/selesaikan", (c) => {
    const id = Number(c.req.param("id"));
    selesaikanItemIsiUlang(db, id, Number(c.req.param("itemId")));
    return c.redirect(`/transaksi/${id}?pesan=Item+Isi+Ulang+selesai`, 303);
  });
}
