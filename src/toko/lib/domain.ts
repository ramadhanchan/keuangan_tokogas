export const TIPE_LAYANAN = ["isi_ulang", "tukar_tabung", "jual_tabung"] as const;
export type TipeLayanan = (typeof TIPE_LAYANAN)[number];

export const LABEL_TIPE_LAYANAN: Record<TipeLayanan, string> = {
  isi_ulang: "Isi Ulang",
  tukar_tabung: "Tukar Tabung",
  jual_tabung: "Jual Tabung"
};

export const MUTASI_PEMBELIAN = ["isi_masuk", "kosong_ke_isi", "kosong_masuk"] as const;
export type MutasiPembelian = (typeof MUTASI_PEMBELIAN)[number];

export const LABEL_MUTASI: Record<MutasiPembelian, string> = {
  isi_masuk: "Isi masuk",
  kosong_ke_isi: "Kosong→Isi",
  kosong_masuk: "Kosong masuk"
};
