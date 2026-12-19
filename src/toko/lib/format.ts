export const ZONA_WAKTU = "Asia/Jakarta";

export function tanggalHariIni(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_WAKTU,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

export function bulanBerjalan(): string {
  return tanggalHariIni().slice(0, 7);
}

export function validTanggal(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function validBulan(s: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(s)) return false;
  const m = Number(s.slice(5, 7));
  return m >= 1 && m <= 12;
}

export function rentangBulan(bulan: string): { dari: string; sampai: string } {
  const [y, m] = bulan.split("-").map(Number);
  const akhir = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { dari: `${bulan}-01`, sampai: `${bulan}-${String(akhir).padStart(2, "0")}` };
}

export function bulatkanRupiah(n: number): number {
  if (n >= 0) return Math.floor(n + 0.5);
  return -Math.floor(Math.abs(n) + 0.5);
}

export function formatRupiah(n: number): string {
  const bulat = bulatkanRupiah(n);
  const negatif = bulat < 0;
  const teks = Math.abs(bulat)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negatif ? "-" : ""}Rp ${teks}`;
}

export function formatTanggal(iso: string): string {
  if (!iso) return "-";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function labelTipeLayanan(tipe: string): string {
  switch (tipe) {
    case "isi_ulang":
      return "Isi Ulang";
    case "tukar_tabung":
      return "Tukar Tabung";
    case "jual_tabung":
      return "Jual Tabung";
    default:
      return tipe;
  }
}

export function labelMutasi(mutasi: string): string {
  switch (mutasi) {
    case "isi_masuk":
      return "Isi masuk";
    case "kosong_ke_isi":
      return "Kosong→Isi";
    case "kosong_masuk":
      return "Kosong masuk";
    default:
      return mutasi;
  }
}

export function labelSumber(sumber: string): string {
  switch (sumber) {
    case "transaksi":
      return "Transaksi";
    case "pembelian_supplier":
      return "Pembelian Supplier";
    case "penyesuaian":
      return "Penyesuaian";
    default:
      return sumber;
  }
}
