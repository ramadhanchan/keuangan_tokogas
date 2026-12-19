export type KodeKesalahan =
  | "validasi"
  | "data_duplikat"
  | "tidak_ditemukan"
  | "stok_tidak_cukup"
  | "harga_tidak_aktif"
  | "item_sudah_selesai"
  | "pembayaran_melebihi_total"
  | "pelanggan_umum_terkunci"
  | "master_tidak_aktif"
  | "kesalahan_server";

function kodeDariStatus(status: number): KodeKesalahan {
  if (status === 404) return "tidak_ditemukan";
  if (status === 409) return "validasi";
  if (status === 500) return "kesalahan_server";
  return "validasi";
}

export class AppError extends Error {
  status: number;
  kode: KodeKesalahan;

  constructor(
    message: string,
    opsi: number | { status?: number; kode?: KodeKesalahan } = {}
  ) {
    super(message);
    this.name = "AppError";
    if (typeof opsi === "number") {
      const status = opsi === 400 ? 422 : opsi;
      this.status = status;
      this.kode = kodeDariStatus(status);
    } else {
      const status = opsi.status === 400 ? 422 : (opsi.status ?? 422);
      this.status = status;
      this.kode = opsi.kode ?? kodeDariStatus(status);
    }
  }
}
