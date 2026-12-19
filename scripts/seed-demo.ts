import { DB_PATH, migrate, openDb } from "../src/toko/db";
import { ambilPemilik } from "../src/toko/services/auth";
import { daftarGas, tambahUkuran, tetapkanHarga } from "../src/toko/services/katalog";
import { ambilPelangganUmum, tambahPelanggan } from "../src/toko/services/pelanggan";
import {
  daftarKategoriBiaya,
  daftarMetodeBayar,
  tambahSupplier
} from "../src/toko/services/referensi";
import { catatPembelian } from "../src/toko/services/pembelian";
import { ambilTransaksi, catatTransaksi, selesaikanItemIsiUlang } from "../src/toko/services/transaksi";
import { catatPembayaran } from "../src/toko/services/pembayaran";
import { catatBiaya } from "../src/toko/services/biaya";
import { tanggalHariIni } from "../src/toko/lib/format";

const MARKER = "demo:v1";

function geserHari(tanggal: string, delta: number): string {
  const [y, m, d] = tanggal.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function wajib<T>(nilai: T | undefined | null, pesan: string): T {
  if (nilai === undefined || nilai === null) throw new Error(pesan);
  return nilai;
}

const db = openDb(DB_PATH);
migrate(db);

if (!ambilPemilik(db)) {
  console.error("Akun Pemilik belum dibuat. Jalankan aplikasi dan selesaikan setup terlebih dahulu.");
  process.exit(1);
}
if (db.query("SELECT 1 FROM seed_meta WHERE kunci = ?").get(MARKER)) {
  console.log("Data demo sudah pernah dimasukkan. Tidak ada perubahan.");
  db.close();
  process.exit(0);
}
if ((db.query("SELECT COUNT(*) AS n FROM ukuran_tabung").get() as { n: number }).n > 0) {
  console.error("Katalog sudah berisi data. Seed demo dibatalkan agar tidak menggandakan data.");
  db.close();
  process.exit(1);
}

const hariIni = tanggalHariIni();
const kemarin = geserHari(hariIni, -1);
const gas = new Map(daftarGas(db).map((g) => [g.nama, g.id]));
const metode = new Map(daftarMetodeBayar(db).map((m) => [m.nama, m.id]));
const kategori = new Map(daftarKategoriBiaya(db).map((k) => [k.nama, k.id]));
const tunai = wajib(metode.get("Tunai"), "Metode Tunai tidak ada");
const transfer = wajib(metode.get("Transfer"), "Metode Transfer tidak ada");

const ukuran = new Map<string, number>();
const daftarUkuran: { gas: string; label: string; satuan: "m3" | "kg" | "liter" }[] = [
  { gas: "O2", label: "6 m3", satuan: "m3" },
  { gas: "CO2", label: "10 kg", satuan: "kg" },
  { gas: "Argon", label: "6 m3", satuan: "m3" },
  { gas: "Nitrogen", label: "6 m3", satuan: "m3" },
  { gas: "LPG", label: "12 kg", satuan: "kg" }
];
for (const u of daftarUkuran) {
  const id = tambahUkuran(db, {
    gas_id: wajib(gas.get(u.gas), `Gas ${u.gas} tidak ada`),
    label: u.label,
    satuan: u.satuan,
    urutan: 1
  });
  ukuran.set(`${u.gas}|${u.label}`, id);
}

const hargaDemo: [string, string, number, number, number][] = [
  ["O2", "6 m3", 25000, 30000, 350000],
  ["CO2", "10 kg", 45000, 55000, 450000],
  ["Argon", "6 m3", 40000, 50000, 450000],
  ["Nitrogen", "6 m3", 35000, 45000, 400000],
  ["LPG", "12 kg", 22000, 26000, 300000]
];
for (const [g, label, isi, tukar, jual] of hargaDemo) {
  const id = wajib(ukuran.get(`${g}|${label}`), `Ukuran ${g} ${label} tidak ada`);
  tetapkanHarga(db, { ukuran_tabung_id: id, tipe_layanan: "isi_ulang", nominal: isi });
  tetapkanHarga(db, { ukuran_tabung_id: id, tipe_layanan: "tukar_tabung", nominal: tukar });
  tetapkanHarga(db, { ukuran_tabung_id: id, tipe_layanan: "jual_tabung", nominal: jual });
}

const supplierJaya = tambahSupplier(db, {
  nama: "CV Gas Jaya",
  no_hp: "081234500001",
  catatan: "Pasok O2, CO2, Argon, Nitrogen"
});
const supplierSumber = tambahSupplier(db, {
  nama: "PT Sumber Gas Mandiri",
  no_hp: "085600001111",
  catatan: "Pasok LPG"
});
const buSari = tambahPelanggan(db, {
  nama: "Bu Sari",
  no_hp: "081234567890",
  alamat: "Jl. Melati No. 12",
  catatan: "Pelanggan langganan"
});
const warungAndi = tambahPelanggan(db, {
  nama: "Warung Pak Andi",
  no_hp: "081298765432",
  alamat: "Pasar Minggu",
  catatan: null
});
const bengkelMaju = tambahPelanggan(db, {
  nama: "Bengkel Maju",
  no_hp: "085612345678",
  alamat: "Jl. Raya Industri 8",
  catatan: "Butuh O2 dan Argon"
});
const pelangganUmum = ambilPelangganUmum(db);

catatPembelian(db, {
  tanggal: kemarin,
  supplier_id: supplierJaya,
  metode_bayar_id: tunai,
  catatan: "Kulakan harian",
  items: [
    {
      ukuran_tabung_id: wajib(ukuran.get("O2|6 m3"), "O2 tidak ada"),
      mutasi: "isi_masuk",
      qty: 10,
      harga_beli: 15000
    },
    {
      ukuran_tabung_id: wajib(ukuran.get("O2|6 m3"), "O2 tidak ada"),
      mutasi: "kosong_masuk",
      qty: 4,
      harga_beli: 2000
    },
    {
      ukuran_tabung_id: wajib(ukuran.get("CO2|10 kg"), "CO2 tidak ada"),
      mutasi: "isi_masuk",
      qty: 8,
      harga_beli: 28000
    },
    {
      ukuran_tabung_id: wajib(ukuran.get("Argon|6 m3"), "Argon tidak ada"),
      mutasi: "isi_masuk",
      qty: 5,
      harga_beli: 25000
    },
    {
      ukuran_tabung_id: wajib(ukuran.get("Nitrogen|6 m3"), "Nitrogen tidak ada"),
      mutasi: "isi_masuk",
      qty: 5,
      harga_beli: 22000
    }
  ]
});
catatPembelian(db, {
  tanggal: kemarin,
  supplier_id: supplierSumber,
  metode_bayar_id: transfer,
  catatan: "Stok LPG",
  items: [
    {
      ukuran_tabung_id: wajib(ukuran.get("LPG|12 kg"), "LPG tidak ada"),
      mutasi: "isi_masuk",
      qty: 10,
      harga_beli: 13000
    }
  ]
});

const trxSari = catatTransaksi(db, {
  pelanggan_id: buSari,
  tanggal: kemarin,
  catatan: "Isi ulang + tukar O2",
  items: [
    {
      ukuran_tabung_id: wajib(ukuran.get("O2|6 m3"), "O2 tidak ada"),
      tipe_layanan: "isi_ulang",
      qty: 2
    },
    {
      ukuran_tabung_id: wajib(ukuran.get("O2|6 m3"), "O2 tidak ada"),
      tipe_layanan: "tukar_tabung",
      qty: 1
    }
  ]
});
catatPembayaran(db, {
  transaksi_id: trxSari,
  tanggal: kemarin,
  metode_bayar_id: tunai,
  nominal: 50000,
  catatan: "DP"
});

catatTransaksi(db, {
  pelanggan_id: pelangganUmum.id,
  tanggal: hariIni,
  catatan: "Jual tabung LPG",
  items: [
    {
      ukuran_tabung_id: wajib(ukuran.get("LPG|12 kg"), "LPG tidak ada"),
      tipe_layanan: "jual_tabung",
      qty: 1
    }
  ],
  pembayaran: {
    tanggal: hariIni,
    metode_bayar_id: tunai,
    nominal: 300000,
    catatan: "Lunas"
  }
});

const trxAndi = catatTransaksi(db, {
  pelanggan_id: warungAndi,
  tanggal: hariIni,
  catatan: "Isi ulang CO2",
  items: [
    {
      ukuran_tabung_id: wajib(ukuran.get("CO2|10 kg"), "CO2 tidak ada"),
      tipe_layanan: "isi_ulang",
      qty: 2
    }
  ]
});
catatPembayaran(db, {
  transaksi_id: trxAndi,
  tanggal: hariIni,
  metode_bayar_id: tunai,
  nominal: 50000,
  catatan: "Bayar sebagian"
});

const trxBengkel = catatTransaksi(db, {
  pelanggan_id: bengkelMaju,
  tanggal: kemarin,
  catatan: "Tukar O2 dan isi Argon",
  items: [
    {
      ukuran_tabung_id: wajib(ukuran.get("O2|6 m3"), "O2 tidak ada"),
      tipe_layanan: "tukar_tabung",
      qty: 1
    },
    {
      ukuran_tabung_id: wajib(ukuran.get("Argon|6 m3"), "Argon tidak ada"),
      tipe_layanan: "isi_ulang",
      qty: 1
    }
  ]
});
catatPembayaran(db, {
  transaksi_id: trxBengkel,
  tanggal: hariIni,
  metode_bayar_id: transfer,
  nominal: 30000,
  catatan: "Cicilan"
});
const argonItem = ambilTransaksi(db, trxBengkel).items.find(
  (item) => item.tipe_layanan === "isi_ulang"
);
if (argonItem) selesaikanItemIsiUlang(db, trxBengkel, argonItem.id);

catatBiaya(db, {
  tanggal: kemarin,
  kategori_biaya_id: wajib(kategori.get("Listrik & Utilitas"), "Kategori listrik tidak ada"),
  nominal: 150000,
  catatan: "Token listrik"
});
catatBiaya(db, {
  tanggal: hariIni,
  kategori_biaya_id: wajib(kategori.get("Bensin/Uang Jalan"), "Kategori bensin tidak ada"),
  nominal: 25000,
  catatan: "Isi bensin motor"
});
catatBiaya(db, {
  tanggal: hariIni,
  kategori_biaya_id: wajib(kategori.get("Servis Kendaraan"), "Kategori servis tidak ada"),
  nominal: 75000,
  catatan: "Servis rem motor"
});

db.query("INSERT INTO seed_meta (kunci, dibuat_at) VALUES (?, ?)").run(MARKER, new Date().toISOString());
db.close();
console.log("Data demo siap: 5 ukuran tabung, 2 supplier, 3 pelanggan, 2 pembelian, 4 transaksi, 3 biaya.");
