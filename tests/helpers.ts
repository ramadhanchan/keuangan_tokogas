import { Database } from "bun:sqlite";
import type { Hono } from "hono";
import { createApp, type AppEnv } from "../src/toko/app";
import { migrate } from "../src/toko/db";
import { seed } from "../src/toko/seed";

export interface AplikasiTest {
  app: Hono<AppEnv>;
}

export function buatApp(db = new Database(":memory:")): AplikasiTest {
  db.exec("PRAGMA foreign_keys = ON");
  migrate(db);
  seed(db);
  const app = createApp({ db });
  return { app };
}

export function ambilCookie(res: Response): string {
  const daftar = res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""];
  const pertama = daftar.find((x) => x && x.includes("=")) ?? "";
  return pertama.split(";")[0] ?? "";
}

export async function kirimForm(
  app: Hono<any>,
  path: string,
  data: Record<string, string | string[]>,
  cookie?: string
): Promise<Response> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(data)) {
    if (Array.isArray(v)) {
      for (const x of v) params.append(k, x);
    } else {
      params.append(k, v);
    }
  }
  return app.request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: params.toString()
  });
}

export async function ambil(app: Hono<any>, path: string, cookie?: string): Promise<Response> {
  return app.request(path, {
    headers: cookie ? { Cookie: cookie } : undefined
  });
}

export async function buatPemilikDanLogin(
  app: Hono<any>,
  data: { nama: string; username: string; password: string } = {
    nama: "Pak Budi",
    username: "pemilik",
    password: "rahasia123"
  }
): Promise<string> {
  const resSetup = await kirimForm(app, "/setup", data);
  if (resSetup.status >= 400) {
    throw new Error(`Setup gagal: ${resSetup.status} ${await resSetup.text()}`);
  }
  const resLogin = await kirimForm(app, "/login", {
    username: data.username,
    password: data.password
  });
  if (resLogin.status >= 400) {
    throw new Error(`Login gagal: ${resLogin.status} ${await resLogin.text()}`);
  }
  return ambilCookie(resLogin);
}

function dekodeAtribut(teks: string): string {
  return teks
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export function nilaiAtribut(tag: string, nama: string): string | null {
  const m = tag.match(new RegExp(`\\b${nama}="([^"]*)"`));
  return m ? dekodeAtribut(m[1] ?? "") : null;
}

export function tagsDenganAtribut(html: string, namaAtribut: string): string[] {
  const tags = html.match(/<[a-zA-Z][^>]*>/g) ?? [];
  return tags.filter((tag) => nilaiAtribut(tag, namaAtribut) !== null);
}

export function cariTagDenganAtribut(
  html: string,
  namaAtribut: string,
  nilai?: string
): string {
  const cocok = tagsDenganAtribut(html, namaAtribut).filter((tag) => {
    if (nilai === undefined) return true;
    return nilaiAtribut(tag, namaAtribut) === nilai;
  });
  if (cocok.length === 0) {
    throw new Error(`Tag dengan ${namaAtribut}${nilai !== undefined ? `="${nilai}"` : ""} tidak ditemukan`);
  }
  return cocok[0]!;
}

export function idDariTagDenganAtribut(
  html: string,
  namaAtribut: string,
  nilai: string,
  namaAtributId: string
): number {
  const tag = cariTagDenganAtribut(html, namaAtribut, nilai);
  const id = nilaiAtribut(tag, namaAtributId);
  if (!id || !/^\d+$/.test(id)) {
    throw new Error(`Atribut ${namaAtributId} tidak valid pada elemen ${nilai}`);
  }
  return Number(id);
}

export async function htmlHalaman(
  app: Hono<any>,
  path: string,
  cookie?: string
): Promise<string> {
  const res = await ambil(app, path, cookie);
  if (res.status !== 200) {
    throw new Error(`GET ${path} mengembalikan ${res.status}`);
  }
  return res.text();
}

function pastikanRedirect(res: Response, keterangan: string): string {
  if (res.status !== 303) {
    throw new Error(`${keterangan} gagal: status ${res.status}`);
  }
  return res.headers.get("location") ?? "";
}

export function idDariPath(location: string, prefix: string): number {
  const m = location.match(new RegExp(`^${prefix}/(\\d+)`));
  if (!m) throw new Error(`Redirect tidak cocok dengan ${prefix}/:id: ${location}`);
  return Number(m[1]);
}

export async function cariIdGas(
  app: Hono<any>,
  cookie: string,
  nama: string
): Promise<number> {
  const html = await htmlHalaman(app, "/pengaturan/gas", cookie);
  return idDariTagDenganAtribut(html, "data-nama", nama, "data-gas-id");
}

export async function tambahGas(
  app: Hono<any>,
  cookie: string,
  nama: string
): Promise<number> {
  pastikanRedirect(await kirimForm(app, "/pengaturan/gas", { nama }, cookie), "Tambah gas");
  return cariIdGas(app, cookie, nama);
}

export async function cariIdUkuran(
  app: Hono<any>,
  cookie: string,
  gasNama: string,
  label: string
): Promise<number> {
  const html = await htmlHalaman(app, "/pengaturan/ukuran", cookie);
  const tags = tagsDenganAtribut(html, "data-ukuran-id").filter(
    (tag) =>
      nilaiAtribut(tag, "data-gas") === gasNama && nilaiAtribut(tag, "data-label") === label
  );
  if (tags.length === 0) throw new Error(`Ukuran ${gasNama} — ${label} tidak ditemukan`);
  const id = nilaiAtribut(tags[0]!, "data-ukuran-id");
  return Number(id);
}

export async function tambahUkuran(
  app: Hono<any>,
  cookie: string,
  gasNama: string,
  label: string,
  satuan = "m3",
  urutan = "1"
): Promise<number> {
  const gasId = await cariIdGas(app, cookie, gasNama);
  pastikanRedirect(
    await kirimForm(
      app,
      "/pengaturan/ukuran",
      { gas_id: String(gasId), label, satuan, urutan },
      cookie
    ),
    "Tambah ukuran"
  );
  return cariIdUkuran(app, cookie, gasNama, label);
}

export async function tetapkanHarga(
  app: Hono<any>,
  cookie: string,
  ukuranId: number,
  tipe: string,
  nominal: string | number
): Promise<void> {
  pastikanRedirect(
    await kirimForm(
      app,
      "/pengaturan/harga",
      {
        ukuran_tabung_id: String(ukuranId),
        tipe_layanan: tipe,
        nominal: String(nominal)
      },
      cookie
    ),
    "Tetapkan harga"
  );
}

export async function cariIdHarga(
  app: Hono<any>,
  cookie: string,
  ukuranId: number,
  tipe: string
): Promise<number> {
  const html = await htmlHalaman(app, "/pengaturan/harga", cookie);
  const tags = tagsDenganAtribut(html, "data-harga-id").filter(
    (tag) =>
      nilaiAtribut(tag, "data-ukuran-id") === String(ukuranId) &&
      nilaiAtribut(tag, "data-tipe-layanan") === tipe
  );
  if (tags.length === 0) throw new Error(`Harga ukuran ${ukuranId} tipe ${tipe} tidak ditemukan`);
  return Number(nilaiAtribut(tags[0]!, "data-harga-id"));
}

export async function hppRataHalaman(
  app: Hono<any>,
  cookie: string,
  ukuranId: number
): Promise<number> {
  const html = await htmlHalaman(app, "/pengaturan/harga", cookie);
  const tags = tagsDenganAtribut(html, "data-harga-id").filter(
    (tag) => nilaiAtribut(tag, "data-ukuran-id") === String(ukuranId)
  );
  if (tags.length === 0) return 0;
  return Number(nilaiAtribut(tags[0]!, "data-hpp") ?? 0);
}

export async function cariIdMetodeBayar(
  app: Hono<any>,
  cookie: string,
  nama = "Tunai"
): Promise<number> {
  const html = await htmlHalaman(app, "/pengaturan/metode-bayar", cookie);
  return idDariTagDenganAtribut(html, "data-nama", nama, "data-metode-bayar-id");
}

export async function cariIdKategori(
  app: Hono<any>,
  cookie: string,
  nama: string
): Promise<number> {
  const html = await htmlHalaman(app, "/pengaturan/kategori-biaya", cookie);
  return idDariTagDenganAtribut(html, "data-nama", nama, "data-kategori-biaya-id");
}

export async function cariIdPelanggan(
  app: Hono<any>,
  cookie: string,
  nama: string
): Promise<number> {
  const html = await htmlHalaman(app, "/pelanggan", cookie);
  return idDariTagDenganAtribut(html, "data-nama", nama, "data-pelanggan-id");
}

export async function cariIdPelangganUmum(
  app: Hono<any>,
  cookie: string
): Promise<number> {
  return cariIdPelanggan(app, cookie, "Pelanggan Umum");
}

export async function tambahPelanggan(
  app: Hono<any>,
  cookie: string,
  data: Record<string, string>
): Promise<number> {
  const res = await kirimForm(app, "/pelanggan", { nama: data.nama ?? "", ...data }, cookie);
  const lokasi = pastikanRedirect(res, "Tambah pelanggan");
  return idDariPath(lokasi, "/pelanggan");
}

export async function cariIdSupplier(
  app: Hono<any>,
  cookie: string,
  nama: string
): Promise<number> {
  const html = await htmlHalaman(app, "/pengaturan/supplier", cookie);
  return idDariTagDenganAtribut(html, "data-nama", nama, "data-supplier-id");
}

export async function tambahSupplier(
  app: Hono<any>,
  cookie: string,
  nama: string,
  no_hp = "",
  catatan = ""
): Promise<number> {
  pastikanRedirect(
    await kirimForm(app, "/pengaturan/supplier", { nama, no_hp, catatan }, cookie),
    "Tambah supplier"
  );
  return cariIdSupplier(app, cookie, nama);
}

export async function buatTransaksi(
  app: Hono<any>,
  cookie: string,
  data: Record<string, string | string[]>
): Promise<number> {
  const res = await kirimForm(app, "/transaksi", data, cookie);
  const lokasi = pastikanRedirect(res, "Buat transaksi");
  return idDariPath(lokasi, "/transaksi");
}

export async function buatPembelian(
  app: Hono<any>,
  cookie: string,
  data: Record<string, string | string[]>
): Promise<number> {
  const res = await kirimForm(app, "/pembelian", data, cookie);
  const lokasi = pastikanRedirect(res, "Buat pembelian");
  return idDariPath(lokasi, "/pembelian");
}

export interface SaldoHalaman {
  isi: number;
  kosong: number;
}

export function saldoDariHalaman(html: string, ukuranId: number): SaldoHalaman {
  const tag = cariTagDenganAtribut(html, "data-stok-ukuran-id", String(ukuranId));
  return {
    isi: Number(nilaiAtribut(tag, "data-qty-isi")),
    kosong: Number(nilaiAtribut(tag, "data-qty-kosong"))
  };
}

export async function saldoHttp(
  app: Hono<any>,
  cookie: string,
  ukuranId: number
): Promise<SaldoHalaman> {
  const html = await htmlHalaman(app, "/stok", cookie);
  return saldoDariHalaman(html, ukuranId);
}

export interface PergerakanHalaman {
  id: number;
  ukuranId: number;
  sumber: string;
  deltaIsi: number;
  deltaKosong: number;
  tanggal: string;
}

export function pergerakanDariHalaman(html: string): PergerakanHalaman[] {
  return tagsDenganAtribut(html, "data-movement-id").map((tag) => ({
    id: Number(nilaiAtribut(tag, "data-movement-id")),
    ukuranId: Number(nilaiAtribut(tag, "data-ukuran-id")),
    sumber: nilaiAtribut(tag, "data-sumber") ?? "",
    deltaIsi: Number(nilaiAtribut(tag, "data-delta-isi")),
    deltaKosong: Number(nilaiAtribut(tag, "data-delta-kosong")),
    tanggal: nilaiAtribut(tag, "data-tanggal") ?? ""
  }));
}

export function detailTransaksiDariHalaman(html: string): {
  id: number;
  total: number;
  sisa: number;
  statusBayar: string;
  pelangganId: number;
} {
  const tag = cariTagDenganAtribut(html, "data-transaksi-detail");
  return {
    id: Number(nilaiAtribut(tag, "data-transaksi-detail")),
    total: Number(nilaiAtribut(tag, "data-total")),
    sisa: Number(nilaiAtribut(tag, "data-sisa")),
    statusBayar: nilaiAtribut(tag, "data-status-bayar") ?? "",
    pelangganId: Number(nilaiAtribut(tag, "data-pelanggan-id"))
  };
}

export function itemTransaksiDariHalaman(html: string): {
  id: number;
  tipe: string;
  qty: number;
  status: string;
  hargaSatuan: number;
  hppSatuan: number;
}[] {
  return tagsDenganAtribut(html, "data-item-id").map((tag) => ({
    id: Number(nilaiAtribut(tag, "data-item-id")),
    tipe: nilaiAtribut(tag, "data-tipe-layanan") ?? "",
    qty: Number(nilaiAtribut(tag, "data-qty")),
    status: nilaiAtribut(tag, "data-status") ?? "",
    hargaSatuan: Number(nilaiAtribut(tag, "data-harga-satuan")),
    hppSatuan: Number(nilaiAtribut(tag, "data-hpp-satuan"))
  }));
}

export function pembayaranDariHalaman(html: string): {
  id: number;
  metodeBayarId: number;
  nominal: number;
}[] {
  return tagsDenganAtribut(html, "data-pembayaran-id").map((tag) => ({
    id: Number(nilaiAtribut(tag, "data-pembayaran-id")),
    metodeBayarId: Number(nilaiAtribut(tag, "data-metode-bayar-id")),
    nominal: Number(nilaiAtribut(tag, "data-nominal"))
  }));
}

export function barisTransaksiDariHalaman(html: string): {
  id: number;
  statusBayar: string;
  total: number;
  sisa: number;
}[] {
  return tagsDenganAtribut(html, "data-transaksi-id").map((tag) => ({
    id: Number(nilaiAtribut(tag, "data-transaksi-id")),
    statusBayar: nilaiAtribut(tag, "data-status-bayar") ?? "",
    total: Number(nilaiAtribut(tag, "data-total")),
    sisa: Number(nilaiAtribut(tag, "data-sisa"))
  }));
}
