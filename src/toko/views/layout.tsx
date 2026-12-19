import type { Child } from "hono/jsx";
import { AppError } from "../errors";

export const MENU = [
  { href: "/", label: "Dashboard", kunci: "dashboard" },
  { href: "/transaksi", label: "Transaksi", kunci: "transaksi" },
  { href: "/stok", label: "Stok", kunci: "stok" },
  { href: "/pembelian", label: "Pembelian", kunci: "pembelian" },
  { href: "/pelanggan", label: "Pelanggan", kunci: "pelanggan" },
  { href: "/biaya", label: "Biaya", kunci: "biaya" },
  { href: "/laporan", label: "Laporan", kunci: "laporan" },
  { href: "/pengaturan", label: "Pengaturan", kunci: "pengaturan" }
];

export function Layout(props: {
  judul: string;
  aktif?: string;
  namaPemilik: string;
  children: Child;
}) {
  return (
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.judul} · Toko Gas</title>
        <link rel="stylesheet" href="/assets/app.css" />
        <script src="/assets/htmx.min.js" defer></script>
      </head>
      <body class="min-h-screen">
        <header class="border-b border-tinta/10 bg-white">
          <div class="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4">
            <div class="flex items-center justify-between gap-4">
              <a href="/" class="text-lg font-semibold tracking-tight">
                Toko Gas
              </a>
              <div class="flex items-center gap-3 text-sm text-tinta/70">
                <span>{props.namaPemilik}</span>
                <form method="post" action="/logout">
                  <button class="btn text-xs" type="submit">
                    Keluar
                  </button>
                </form>
              </div>
            </div>
            <nav class="flex flex-wrap gap-1">
              {MENU.map((item) => (
                <a
                  href={item.href}
                  class={
                    item.kunci === props.aktif
                      ? "nav-link bg-krem text-tinta"
                      : "nav-link"
                  }
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        </header>
        <main class="mx-auto max-w-5xl px-4 py-6">{props.children}</main>
      </body>
    </html>
  );
}

export function AuthLayout(props: { judul: string; children: Child }) {
  return (
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{props.judul} · Toko Gas</title>
        <link rel="stylesheet" href="/assets/app.css" />
      </head>
      <body class="min-h-screen">
        <main class="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
          <div class="mb-6 text-center">
            <p class="text-sm uppercase tracking-widest text-terakota">Toko Isi Ulang Gas</p>
            <h1 class="mt-1 text-2xl">Toko Gas</h1>
          </div>
          <div class="card">{props.children}</div>
        </main>
      </body>
    </html>
  );
}

export function HalamanError(props: {
  judul?: string;
  pesan: string;
  kembali: string;
  kembaliLabel?: string;
  namaPemilik: string;
  aktif?: string;
}) {
  return (
    <Layout judul={props.judul ?? "Gagal"} aktif={props.aktif} namaPemilik={props.namaPemilik}>
      <div class="space-y-4">
        <h1>{props.judul ?? "Gagal"}</h1>
        <div class="alert">{props.pesan}</div>
        <a href={props.kembali} class="btn">
          {props.kembaliLabel ?? "Kembali"}
        </a>
      </div>
    </Layout>
  );
}

export function pesanErrorAtauLempar(
  c: any,
  err: unknown,
  kembali: string,
  namaPemilik = ""
) {
  if (err instanceof AppError) {
    return c.html(
      <HalamanError pesan={err.message} kembali={kembali} namaPemilik={namaPemilik} />,
      err.status
    );
  }
  throw err;
}

export function PesanSukses(props: { pesan?: string | null }) {
  if (!props.pesan) return null;
  return (
    <div class="mb-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
      {props.pesan}
    </div>
  );
}

export function formatRp(n: number): string {
  const bulat = Math.floor(n + 0.5);
  const neg = bulat < 0;
  const s = Math.abs(bulat)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "-" : ""}Rp ${s}`;
}
