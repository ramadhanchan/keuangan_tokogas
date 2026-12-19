import type { Child } from "hono/jsx";

export const TAB_PENGATURAN = [
  { href: "/pengaturan/gas", label: "Gas & Ukuran", kunci: "gas" },
  { href: "/pengaturan/ukuran", label: "Ukuran Tabung", kunci: "ukuran" },
  { href: "/pengaturan/harga", label: "Harga", kunci: "harga" },
  { href: "/pengaturan/metode-bayar", label: "Metode Bayar", kunci: "metode-bayar" },
  { href: "/pengaturan/kategori-biaya", label: "Kategori Biaya", kunci: "kategori-biaya" },
  { href: "/pengaturan/supplier", label: "Supplier", kunci: "supplier" },
  { href: "/pengaturan/akun", label: "Akun Pemilik", kunci: "akun" }
];

export function TabPengaturan(props: { aktif: string }) {
  return (
    <div class="mb-6 flex flex-wrap gap-2 border-b border-tinta/10 pb-3">
      {TAB_PENGATURAN.map((tab) => (
        <a
          href={tab.href}
          class={
            tab.kunci === props.aktif
              ? "btn-primary text-xs"
              : "btn text-xs"
          }
        >
          {tab.label}
        </a>
      ))}
    </div>
  );
}

export function JudulPengaturan(props: { judul: string; aktif: string; children?: Child }) {
  return (
    <div class="space-y-5">
      <div>
        <h1>Pengaturan</h1>
        <p class="mt-1 text-sm text-tinta/70">Kelola master data toko.</p>
      </div>
      <TabPengaturan aktif={props.aktif} />
      <h2>{props.judul}</h2>
      {props.children}
    </div>
  );
}
