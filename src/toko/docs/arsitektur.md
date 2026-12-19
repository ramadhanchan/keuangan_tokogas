# System Design & Arsitektur — Toko Isi Ulang Gas

Dokumen ini merancang bentuk sistem sebelum implementasi. Istilah domain mengikuti
[GLOSSARY.md](../GLOSSARY.md); istilah desain mengikuti kamus **codebase-design**:
**module**, **interface**, **depth**, **seam**, **adapter**, **leverage**, **locality**.

Keputusan stack dan **HPP** tetap merujuk [ADR-0001](./adr/0001-stack-ringan-bun-hono-sqlite.md)
dan [ADR-0002](./adr/0002-pembelian-supplier-dan-hpp-rata-rata.md).

> **Catatan implementasi aktual:** struktur kode saat ini memakai `services/{auth,katalog,referensi,pelanggan,stok,pembelian,pembayaran,transaksi,biaya,laporan}.ts`
> dan `lib/{format,validation,domain,filter}.ts`; Harga berada di `katalog`, Supplier/Metode Bayar/Kategori Biaya di `referensi`, Pelanggan di `pelanggan`.
> `laporan` hanya orkestrasi tanpa SQL. Tabel `seed_meta` (migrasi 002) dan kolom `pemilik.session_version` (migrasi 003) ditambahkan.
> Mapping error menambah 403 (CSRF) dan 429 (rate-limit); tidak ada port `Jam` terpisah — test batas WIB memakai `setSystemTime`.
> Test skrip memakai DB file sementara di `tests/01-fondasi.test.ts`; konvensi mekanis dicek lewat `tests/00-konvensi.test.ts` dan invariant keamanan/skema lewat `tests/00-infrastruktur.test.ts`.
> Bagian di bawah tetap menjadi niat desain; jika berbeda dengan catatan ini, catatan ini yang mencerminkan kode.

---

## 1. Bentuk Sistem

- Aplikasi web lokal satu proses untuk satu **Pemilik**, berjalan dengan Bun + Hono +
  `bun:sqlite` (SQL langsung, tanpa ORM) + Hono JSX server-rendered + HTMX + Tailwind
  statis (hasil compile, bukan CDN).
- Tanpa internet, tanpa layanan eksternal. Database adalah satu file SQLite yang bisa
  dibackup dengan menyalin file.
- Satu **seam** eksternal yang diuji: aplikasi HTTP Hono, dipanggil in-process tanpa
  membuka port. Seluruh aturan domain diverifikasi lewat seam ini.

## 2. Lapisan dan Arah Ketergantungan

```
Browser (HTML + HTMX)
        │ HTTP
┌───────▼─────────────────────────────────────────────┐
│ HTTP adapter — routes, views, Zod, mapping error    │  ← seam eksternal (diuji)
│ (src/toko/routes, src/toko/views)                   │
└───────┬─────────────────────────────────────────────┘
        │ memanggil interface module
┌───────▼─────────────────────────────────────────────┐
│ Domain modules (deep)                               │
│                                                     │
│ auth   katalog   referensi   pelanggan              │
│ stok   pembelian(+HPP)   transaksi(+pembayaran)     │
│ biaya  laporan(+dashboard)                          │
└───────┬─────────────────────────────────────────────┘
        │ SQL langsung, db.transaction()
┌───────▼─────────────────────────────────────────────┐
│ Infrastruktur: db, waktu (WIB), uang, kesalahan     │
└─────────────────────────────────────────────────────┘
```

Aturan arah:

- Route/view tidak boleh berisi aturan domain. Ia hanya: parse input (Zod), panggil
  interface module, render hasil/error, dan urus cookie sesi.
- Module hanya memanggil module lain lewat interface-nya, tidak pernah membaca tabel
  milik module lain — kecuali `laporan`, satu-satunya module read-only lintas-tabel
  (lihat §4.10).
- Tidak ada dependency melingkar.

## 3. Seam dan Adapter yang Nyata

Prinsip *satu adapter = seam hipotetis, dua adapter = seam nyata* dipakai secara ketat:

| Seam | Adapter produksi | Adapter uji | Alasan |
| --- | --- | --- | --- |
| Database | file SQLite `data/toko.sqlite` (WAL, FK aktif) | SQLite `:memory:` per test | Dua adapter nyata; memungkinkan test terisolasi tanpa mock |
| Jam (`waktu`) | jam sistem | jam tetap (dipasang di test) | Dashboard/laporan bergantung "hari ini"; test butuh waktu deterministik |
| HTTP application | server Hono di port lokal | `app.request(...)` in-process | Seam eksternal tunggal; dipakai semua test perilaku |

Tidak ada port/adapter tambahan untuk framework (Hono dipakai langsung) atau untuk
module domain itu sendiri — perbedaan implementasi tidak bervariasi di sana, jadi
indireksi hanya akan menambah noise.

## 4. Module dan Interface

Prinsip yang dijaga: **depth** = banyak perilaku di balik interface kecil. Interface
sebuah module mencakup signature, invariant, urutan, mode error, dan konfigurasi wajib.
Module boleh punya **internal seam** (fungsi privat, dipakai test internalnya); test
utama tetap lewat seam HTTP.

| Module | Interface utama (ringkas) | Menyembunyikan | Bergantung pada |
| --- | --- | --- | --- |
| `auth` | setup, login, verifikasi sesi | hash password argon2id, tanda tangan cookie, tabel `pemilik` | `db` |
| `katalog` | kelola **Gas**, **Ukuran Tabung**, **Harga**; `hargaAktif` | validasi unik, aturan nonaktif-vs-hapus, snapshot lookup | `db`, `stok.pastikanSaldo` |
| `referensi` | kelola **Metode Bayar**, **Kategori Biaya**, **Supplier** | seed idempoten, aturan nonaktif | `db` |
| `pelanggan` | kelola **Pelanggan**, `pelangganUmum` | aturan **Pelanggan Umum** terkunci | `db` |
| `stok` | saldo, riwayat, `penyesuaian`, `terapkanPergerakan` | ledger + saldo atomik, penolakan saldo negatif | `db`, `waktu` |
| `pembelian` | `catat`, daftar, detail, `hpp`, `hppSemua` | pemetaan mutasi → efek stok, pool **HPP** rata-rata | `db`, `waktu`, `stok`, `katalog`, `referensi` |
| `transaksi` | `buat`, `tambahPembayaran`, `selesaikanItem`, baca/ringkasan | snapshot harga & **HPP**, efek stok, **Piutang**, status turunan, aturan **Pelanggan Umum**, status **Isi Ulang** | `db`, `waktu`, `katalog`, `pelanggan`, `stok`, `pembelian` |
| `biaya` | `catat`, daftar, `sumPeriode`, `sumPerKategori` | validasi kategori aktif & nominal | `db`, `waktu` |
| `laporan` | `harian`, `bulanan`, `dashboard` | seluruh rumus laporan, batas periode WIB, pembulatan tampilan | semua module read-only |
| `app` | `buatApp({ db, jam, rahasiaSesi }) → Hono` | composition root, middleware, mapping error | semua module |

### 4.1 `auth`

```ts
interface AuthModule {
  belumAdaPemilik(): boolean;
  setup(input: { nama: string; username: string; password: string }): void;
  login(input: { username: string; password: string }): string; // nilai cookie bertanda tangan
  verifikasiSesi(nilaiCookie: string | undefined): Sesi | null;
}
```

- Invariant: `setup` hanya sekali (lahirnya **Pemilik** pertama); setelah ada **Pemilik**,
  setup tertutup. Password di-hash `Bun.password` (argon2id) dan tidak pernah keluar
  dari module. Sesi = cookie bertanda tangan (HMAC), HttpOnly, SameSite=Lax.
- Error: `SudahAdaPemilik`, `KredensialSalah`, `Validasi`.
- Menyembunyikan: parameter hashing, format token sesi, tabel `pemilik`.

### 4.2 `katalog`

```ts
interface KatalogModule {
  tambahGas(input: { nama: string }): Gas;
  ubahGas(id: number, input: { nama: string }): void;
  nonaktifkanGas(id: number): void;
  daftarGas(opsi?: { termasukNonaktif?: boolean }): Gas[];

  tambahUkuran(input: { gasId: number; label: string; satuan: 'm3' | 'kg' | 'liter'; urutan: number }): UkuranTabung;
  ubahUkuran(id: number, input: { label: string; satuan: 'm3' | 'kg' | 'liter'; urutan: number; aktif: boolean }): void;
  nonaktifkanUkuran(id: number): void;
  daftarUkuran(gasId?: number): UkuranTabung[];

  aturHarga(input: { ukuranId: number; layanan: Layanan; nominal: number }): Harga;
  nonaktifkanHarga(ukuranId: number, layanan: Layanan): void;
  hargaAktif(ukuranId: number, layanan: Layanan): Harga | null;
  daftarHarga(ukuranId?: number): Harga[];
  katalogAktif(): { gas: Gas; ukuran: UkuranTabung; layanan: Layanan; harga: Harga }[];
}
```

- Invariant: nama **Gas** unik; label **Ukuran Tabung** unik per **Gas**; `nominal`
  integer ≥ 0; master yang sudah direferensikan tidak dihapus permanen (hanya
  `nonaktifkan*`); data nonaktif tidak muncul di `katalogAktif`/`hargaAktif` sehingga
  tidak bisa dipilih di formulir baru, tetapi riwayat tetap utuh.
- `tambahUkuran` memanggil `stok.pastikanSaldo(ukuranId)` agar saldo awal 0.
- Error: `NamaDuplikat`, `UkuranDuplikat`, `NominalTidakValid`, `TidakDitemukan`.

### 4.3 `referensi`

```ts
interface ReferensiModule {
  // pola sama untuk metodeBayar, kategoriBiaya, supplier
  tambahMetodeBayar(input: { nama: string }): MetodeBayar;
  ubahMetodeBayar(id: number, input: { nama: string; aktif: boolean }): void;
  nonaktifkanMetodeBayar(id: number): void;
  metodeBayarAktif(): MetodeBayar[];

  tambahKategoriBiaya(input: { nama: string }): KategoriBiaya;
  ubahKategoriBiaya(id: number, input: { nama: string; aktif: boolean }): void;
  nonaktifkanKategoriBiaya(id: number): void;
  kategoriBiayaAktif(): KategoriBiaya[];

  tambahSupplier(input: { nama: string; noHp?: string; catatan?: string }): Supplier;
  ubahSupplier(id: number, input: { nama: string; noHp?: string; catatan?: string; aktif: boolean }): void;
  nonaktifkanSupplier(id: number): void;
  supplierAktif(): Supplier[];
}
```

- Invariant: nama wajib dan unik; data nonaktif tidak bisa dipilih di formulir baru;
  referensi lama tidak dihapus permanen.
- Seed idempoten: **Metode Bayar** (Tunai, Transfer, QRIS) dan **Kategori Biaya**
  (Bensin/Uang Jalan, Servis Kendaraan, Listrik & Utilitas, Kejadian Tak Terduga,
  Lain-lain) memakai `INSERT OR IGNORE` pada kolom unik.

### 4.4 `pelanggan`

```ts
interface PelangganModule {
  tambah(input: { nama: string; noHp?: string; alamat?: string; catatan?: string }): Pelanggan;
  ubah(id: number, input: { nama: string; noHp?: string; alamat?: string; catatan?: string }): void;
  nonaktifkan(id: number): void;
  daftar(opsi?: { termasukNonaktif?: boolean }): Pelanggan[];
  detail(id: number): Pelanggan;
  pelangganUmum(): Pelanggan;
}
```

- Invariant: nama wajib; **Pelanggan Umum** hasil seed idempoten dan tidak bisa
  diubah menjadi nonaktif atau dihapus. Tidak ada operasi hapus permanen.
- Halaman detail **Pelanggan** dirangkai di route/view dari `pelanggan.detail` +
  `transaksi.daftar({ pelangganId })` + `transaksi.piutangPerPelanggan(id)`.
- Error: `NamaKosong`, `PelangganUmumTerkunci`, `TidakDitemukan`.

### 4.5 `stok`

Satu-satunya pintu perubahan stok:

```ts
interface StokModule {
  pastikanSaldo(ukuranId: number): void;
  saldo(ukuranId?: number): SaldoStok[];
  riwayat(filter: { dari?: string; sampai?: string; ukuranId?: number }): PergerakanStok[];
  penyesuaian(input: {
    tanggal: string;          // YYYY-MM-DD, WIB
    ukuranId: number;
    deltaIsi: number;
    deltaKosong: number;
    alasan: string;           // wajib
    catatan?: string;
  }): { id: number };

  // Internal seam antar-module: dipanggil pemilik transaksi/pembelian
  // DI DALAM db.transaction miliknya sendiri; menolak dengan StokTidakCukup
  // yang otomatis membatalkan seluruh transaksi luar.
  terapkanPergerakan(input: {
    ukuranId: number;
    deltaIsi: number;
    deltaKosong: number;
    sumber: 'transaksi' | 'pembelian_supplier' | 'penyesuaian';
    referensi: { jenis: string; id: number };
    catatan?: string;
    waktu: string;            // ISO UTC
  }): void;
}
```

- Invariant: saldo tidak pernah negatif; setiap mutasi menulis satu baris ledger dan
  mengubah saldo dalam satu transaksi SQLite; `penyesuaian` wajib alasan, sumber
  `penyesuaian`, dan menolak saldo negatif tanpa mengubah apa pun.
- Menyembunyikan: sinkronisasi saldo ↔ ledger, pembuatan baris saldo awal, pengecekan
  negatif, filter tanggal.

### 4.6 `pembelian` (termasuk pool **HPP**)

```ts
interface PembelianModule {
  catat(input: {
    tanggal: string;
    supplierId: number;
    metodeBayarId: number;
    catatan?: string;
    item: {
      ukuranId: number;
      mutasi: 'isi_masuk' | 'kosong_ke_isi' | 'kosong_masuk';
      qty: number;            // > 0
      hargaBeli: number;      // integer ≥ 0
    }[];
  }): { id: number; total: number };
  daftar(filter: { dari?: string; sampai?: string }): RingkasanPembelian[];
  detail(id: number): DetailPembelian;

  hpp(ukuranId: number): number;          // 0 bila belum ada pool
  hppSemua(): { ukuranId: number; avgCost: number }[];
  totalPeriode(dari: string, sampai: string): number;
}
```

- Invariant & urutan dalam satu `db.transaction`:
  1. Validasi **Supplier** dan **Metode Bayar** aktif, minimal satu item, `qty > 0`,
     `hargaBeli ≥ 0`; hitung `subtotal = qty × hargaBeli` dan `total = Σ subtotal`.
  2. Insert `pembelian_supplier` lalu `pembelian_item`.
  3. Petakan mutasi ke `stok.terapkanPergerakan`:
     - `isi_masuk`: **Stok Isi** +qty
     - `kosong_ke_isi`: **Stok Isi** +qty, **Stok Kosong** −qty
     - `kosong_masuk`: **Stok Kosong** +qty
  4. Update pool **HPP** hanya untuk `isi_masuk` dan `kosong_ke_isi`:
     `total_qty += qty`, `total_nilai += qty × hargaBeli`,
     `avg_cost = total_qty > 0 ? total_nilai / total_qty : 0`. `kosong_masuk` tidak
     menyentuh pool.
  5. Gagal di langkah mana pun (mis. **Stok Kosong** kurang pada `kosong_ke_isi`)
     → seluruh transaksi SQLite di-rollback.
- **Pembelian Supplier** dianggap lunas dengan **Metode Bayar** terpilih; tidak ada
  utang supplier.
- Menyembunyikan: pemetaan mutasi, matematika pool rata-rata tertimbang, penulisan
  ledger dengan referensi pembelian.

### 4.7 `transaksi` (termasuk **Pembayaran** & **Piutang**)

```ts
interface TransaksiModule {
  buat(input: {
    pelangganId: number;
    tanggal: string;
    catatan?: string;
    item: { ukuranId: number; layanan: Layanan; qty: number }[];
    pembayaranAwal?: { tanggal: string; metodeBayarId: number; nominal: number; catatan?: string };
  }): { id: number; total: number; peringatanHppNol: number[] };

  tambahPembayaran(transaksiId: number, input: {
    tanggal: string;
    metodeBayarId: number;
    nominal: number;
    catatan?: string;
  }): { id: number; sisa: number };

  selesaikanItem(transaksiItemId: number): void;

  daftar(filter: { dari?: string; sampai?: string; status?: 'lunas' | 'piutang'; pelangganId?: number }): RingkasanTransaksi[];
  detail(id: number): DetailTransaksi;
  piutangPerPelanggan(pelangganId?: number): PiutangPelanggan[];
  totalPiutang(): number;
  itemIsiUlangTerbuka(): ItemIsiUlangTerbuka[];

  // bacaan untuk laporan
  ringkasanPeriode(dari: string, sampai: string): {
    omzet: number;
    hpp: number;
    penerimaan: number;
    omzetPerLayanan: { layanan: Layanan; nilai: number }[];
    omzetPerUkuran: { ukuranId: number; nilai: number }[];
    hppPerUkuran: { ukuranId: number; nilai: number }[];
  };
}
```

- `buat`, seluruh langkah dalam satu `db.transaction`:
  1. Validasi **Pelanggan** ada dan aktif (default **Pelanggan Umum**), item ≥ 1,
     `qty > 0`.
  2. Untuk tiap item, ambil `katalog.hargaAktif(ukuranId, layanan)`; tolak bila tidak
     ada. Snapshot `harga_satuan`; snapshot `hpp_satuan = pembelian.hpp(ukuranId)`.
     Bila `hpp_satuan = 0`, catat `ukuranId` di `peringatanHppNol` tetapi transaksi
     tetap boleh dibuat.
  3. Status item: `isi_ulang` → `diterima`; `tukar_tabung` dan `jual_tabung` →
     `selesai` (dengan `selesai_at`).
  4. Efek stok via `stok.terapkanPergerakan`:
     - **Tukar Tabung**: Δisi −qty, Δkosong +qty
     - **Jual Tabung**: Δisi −qty, Δkosong 0
     - **Isi Ulang**: tidak ada mutasi stok
  5. `total = Σ(qty × harga_satuan)`. Bila ada `pembayaranAwal`, validasi **Metode
     Bayar** aktif, nominal > 0, dan nominal tidak melebihi total.
  6. Aturan **Pelanggan Umum**: transaksi wajib lunas saat dibuat — `pembayaranAwal`
     wajib ada dan total pembayaran = total transaksi.
  7. Semua gagal = rollback utuh, tidak ada transaksi setengah jadi.
- `tambahPembayaran`: validasi **Metode Bayar** aktif, nominal > 0, dan
  `Σ pembayaran + nominal ≤ total transaksi`. Boleh dicatat meskipun item **Isi Ulang**
  masih `diterima`. Sisa (**Piutang**) = `total − Σ pembayaran`; status turunan
  `lunas` bila sisa 0, selain itu **Piutang** (tidak ada kolom status tersimpan untuk
  pelunasan – dihitung agar selalu konsisten).
- `selesaikanItem`: hanya untuk item `isi_ulang` berstatus `diterima`; mengisi status
  `selesai` dan `selesai_at`.
- Invariant: **Transaksi** tersimpan tidak bisa diedit/dihapus; `harga_satuan` dan
  `hpp_satuan` terkunci; **Pelanggan Umum** tidak pernah berpiutang.
- Error: `HargaTidakAktif`, `StokTidakCukup`, `PembayaranMelebihiTotal`,
  `PelangganUmumHarusLunas`, `ItemSudahSelesai`, `Validasi`, `TidakDitemukan`.

### 4.8 `biaya`

```ts
interface BiayaModule {
  catat(input: { tanggal: string; kategoriBiayaId: number; nominal: number; catatan?: string }): { id: number };
  daftar(filter: { dari?: string; sampai?: string }): BiayaOperasional[];
  sumPeriode(dari: string, sampai: string): number;
  sumPerKategori(dari: string, sampai: string): { kategoriId: number; nama: string; nilai: number }[];
}
```

- Invariant: kategori aktif, nominal integer > 0, tanggal WIB. Tidak terikat ke
  transaksi atau kendaraan.

### 4.9 `laporan` (dan **Dashboard**)

Satu-satunya module yang membaca lintas module (read-only) untuk memastikan definisi
metrik hanya ada di satu tempat — **leverage** untuk laporan & dashboard, **locality**
untuk rumus.

```ts
interface LaporanModule {
  harian(tanggal: string): Laporan;
  bulanan(bulan: string): Laporan;       // YYYY-MM
  dashboard(jam: Jam): Dashboard;        // hari ini + bulan berjalan, memakai
                                         // perhitungan yang sama dengan harian/bulanan
}
```

- Periode ditentukan oleh `waktu` dalam Asia/Jakarta; **Harian** = satu tanggal,
  **Bulanan** = satu bulan kalender. Pergantian batas periode hanya berubah di
  `waktu` + module ini.
- Metrik (dihitung dari module pemilik data):
  - **Omzet**, **HPP**, **Penerimaan** per periode, rincian per layanan/ukuran →
    `transaksi.ringkasanPeriode`
  - **Biaya Operasional** dan rinciannya per kategori → `biaya.sumPeriode`,
    `biaya.sumPerKategori`
  - **Pembelian Supplier** → `pembelian.totalPeriode`
  - **Piutang** per **Pelanggan** & total, item **Isi Ulang** terbuka →
    `transaksi.piutangPerPelanggan`, `transaksi.totalPiutang`,
    `transaksi.itemIsiUlangTerbuka`
  - Ringkasan **Stok Isi**/**Stok Kosong** → `stok.saldo`
  - **Nilai Stok Isi** = Σ(**Stok Isi** × **HPP** rata-rata terbaru) →
    `stok.saldo` × `pembelian.hppSemua()`
- Metrik turunan dihitung di sini dari nilai mentah sebelum pembulatan:
  **Laba Kotor** = **Omzet** − **HPP**;
  **Laba Bersih** = **Laba Kotor** − **Biaya Operasional**;
  **Arus Kas Bersih** = **Penerimaan** − **Biaya Operasional** − **Pembelian Supplier**.
  Tampilan rupiah dibulatkan ke rupiah terdekat (half-up) di lapisan view/format.
- **Dashboard** memanggil perhitungan `harian` untuk tanggal WIB hari ini dan
  `bulanan` untuk bulan WIB berjalan, sehingga angkanya dijamin identik dengan
  halaman **Laporan** (tidak ada jalur hitung kedua).

### 4.10 `app` (composition root & HTTP adapter)

```ts
function buatApp(konfigurasi: {
  db: Database;
  jam?: Jam;                  // default: jam sistem
  rahasiaSesi: string;
}): Hono;
```

- Semua route aplikasi dilindungi middleware sesi. Tanpa **Pemilik** → redirect ke
  `/setup`; sudah ada **Pemilik** dan belum login → redirect ke `/login`; `/setup`
  tertutup setelah **Pemilik** ada. Hanya `/setup`, `/login`, dan aset statis yang
  terbuka.
- Handler tipis: validasi bentuk input dengan Zod (pesan Bahasa Indonesia) → panggil
  satu method module → render JSX penuh atau partial HTMX. Alur utama tetap berfungsi
  tanpa JavaScript berat.
- Mapping error domain ke HTTP dipusatkan di satu fungsi adapter (bukan tersebar di
  tiap handler):

| Kategori `KesalahanDomain` | HTTP | Tampilan |
| --- | --- | --- |
| validasi input / aturan bisnis (nominal, alasan wajib, duplikat, overpay, **Pelanggan Umum** harus lunas) | 422 | form dirender ulang + pesan Indonesia |
| konflik state (stok tidak cukup, harga tidak aktif, item sudah selesai) | 409 | pesan error di halaman asal |
| tidak ditemukan | 404 | halaman tidak ditemukan |
| belum login / belum setup | 302 | redirect `/login` atau `/setup` |
| error tak terduga | 500 | pesan umum, detail hanya di log |

## 5. Aturan Lintas-Module

### Atomisitas
Semua use case yang mengubah stok/**Transaksi**/**Pembayaran**/**Pembelian Supplier**/
**Penyesuaian Stok** dibungkus `db.transaction(fn)` milik module pemilik use case.
`stok.terapkanPergerakan` tidak membuka transaksi sendiri; ia menulis lewat koneksi
SQLite yang sama di dalam transaksi luar, sehingga kegagalan apa pun (termasuk
`StokTidakCukup`) me-rollback seluruh operasi. `stok.penyesuaian` membungkus
transaksinya sendiri.

### Kesalahan domain
`KesalahanDomain` membawa `kode` (union string stabil) dan `pesan` Bahasa Indonesia.
Module melempar error ini untuk pelanggaran invariant; HTTP adapter memetakannya ke
tabel di §4.10. Dengan begitu pesan & status konsisten di semua halaman.

### Uang
Semua nominal disimpan integer Rupiah. **HPP** rata-rata (`avg_cost`) adalah bilangan
pecahan (`total_nilai / total_qty`, 0 bila `total_qty = 0`); `transaksi_item.hpp_satuan`
di-snapshot sebagai pecahan. Penjumlahan laporan memakai nilai pecahan eksak, lalu
pembulatan half-up hanya dilakukan saat tampil (lihat `uang.ts`), sehingga tidak ada
galat pembulatan bertingkat.

### Waktu
Kolom `tanggal` pada transaksi, pembelian, pembayaran, biaya, penyesuaian, dan periode
laporan adalah tanggal WIB (`YYYY-MM-DD`), sehingga filter periode = perbandingan
rentang teks. Timestamp audit (`dibuat_at`, `selesai_at`) disimpan ISO-8601 UTC secara
konsisten. Modul `waktu` menyediakan `Jam` (`sekarang(): Date`), `tanggalWIB(jam)`,
`rentangHari(tanggal)`, `rentangBulan(bulan)`, dan `bulanWIB(jam)`.

### Validasi dua lapis
- Lapisan HTTP (Zod): bentuk input, tipe, wajib/opsional, pesan Indonesia.
- Lapisan domain (invariant): aturan yang butuh state — harga aktif, stok cukup,
  batas pembayaran, kategori/metode aktif, **Pelanggan Umum** terkunci, data
  nonaktif tidak bisa dipilih. Domain tetap memeriksa ulang meski adapter sudah
  memvalidasi bentuk input.

## 6. Model Data (SQLite)

Semua tabel di bawah dimiliki module di kanan kolom modul; FK aktif, WAL aktif pada
database file. Migrasi berupa file SQL bernomor di `src/toko/migrations/`.

**auth / `pemilik`**
- `pemilik(id, nama, username UNIQUE, password_hash, dibuat_at)`

**katalog**
- `gas(id, nama UNIQUE, aktif)`
- `ukuran_tabung(id, gas_id FK, label, satuan CHECK IN ('m3','kg','liter'), urutan, aktif, UNIQUE(gas_id, label))`
- `harga(id, ukuran_tabung_id FK, layanan CHECK IN ('isi_ulang','tukar_tabung','jual_tabung'), nominal INTEGER CHECK(nominal >= 0), aktif, UNIQUE(ukuran_tabung_id, layanan))`

**referensi**
- `metode_bayar(id, nama UNIQUE, aktif)`
- `kategori_biaya(id, nama UNIQUE, aktif)`
- `supplier(id, nama, no_hp, catatan, aktif)`

**pelanggan**
- `pelanggan(id, nama, no_hp, alamat, catatan, umum INTEGER NOT NULL DEFAULT 0, aktif)`
  — tepat satu `umum = 1` hasil seed; tidak bisa dinonaktifkan.

**stok**
- `stok_balance(ukuran_tabung_id PK FK, qty_isi INTEGER CHECK(qty_isi >= 0), qty_kosong INTEGER CHECK(qty_kosong >= 0))`
- `stok_movement(id, ukuran_tabung_id FK, delta_isi INTEGER, delta_kosong INTEGER, sumber CHECK IN ('transaksi','pembelian_supplier','penyesuaian'), referensi_jenis, referensi_id, alasan, catatan, dibuat_at)`
  — indeks `(ukuran_tabung_id, dibuat_at)` dan `(referensi_jenis, referensi_id)`.

**pembelian / HPP**
- `pembelian_supplier(id, tanggal, supplier_id FK, metode_bayar_id FK, catatan, total INTEGER, dibuat_at)`
- `pembelian_item(id, pembelian_id FK, ukuran_tabung_id FK, mutasi CHECK IN ('isi_masuk','kosong_ke_isi','kosong_masuk'), qty INTEGER CHECK(qty > 0), harga_beli INTEGER CHECK(harga_beli >= 0), subtotal INTEGER)`
- `hpp_pool(ukuran_tabung_id PK FK, total_qty INTEGER, total_nilai INTEGER, avg_cost REAL)`

**transaksi**
- `transaksi(id, pelanggan_id FK, tanggal, catatan, total INTEGER, dibuat_at)`
- `transaksi_item(id, transaksi_id FK, ukuran_tabung_id FK, layanan CHECK, qty INTEGER CHECK(qty > 0), harga_satuan INTEGER CHECK(harga_satuan >= 0), hpp_satuan REAL CHECK(hpp_satuan >= 0), status CHECK IN ('diterima','selesai'), selesai_at)`
  — indeks `(transaksi_id)`, `(status)` untuk daftar **Isi Ulang** terbuka.
- `pembayaran(id, transaksi_id FK, tanggal, metode_bayar_id FK, nominal INTEGER CHECK(nominal > 0), catatan, dibuat_at)`
  — indeks `(transaksi_id)`, `(tanggal)`.

**biaya**
- `biaya_operasional(id, tanggal, kategori_biaya_id FK, nominal INTEGER CHECK(nominal > 0), catatan, dibuat_at)`
  — indeks `(tanggal)`.

**laporan** tidak memiliki tabel; ia hanya membaca.

## 7. Alur Utama

### Membuat **Transaksi** (satu request)
```
Route POST /transaksi
  → validasi bentuk (Zod) → transaksi.buat(...)
      db.transaction:
        validasi pelanggan & item
        per item: katalog.hargaAktif → snapshot harga_satuan & hpp_satuan
        insert transaksi + transaksi_item (status sesuai layanan)
        stok.terapkanPergerakan(...) untuk Tukar/Jual Tabung
        validasi + insert pembayaranAwal (aturan Pelanggan Umum)
        gagal → rollback total
  → 303 redirect ke detail transaksi (atau render ulang form + pesan error)
```
View detail menampilkan item, pembayaran, sisa **Piutang**, tombol Selesaikan
**Isi Ulang**, dan form tambah pembayaran — semuanya memanggil interface `transaksi`.

### **Pembelian Supplier**
`pembelian.catat` melakukan validasi, insert dokumen + item, `stok.terapkanPergerakan`
untuk setiap item, dan update `hpp_pool` dalam satu transaksi SQLite. Setelah sukses,
`transaksi.buat` berikutnya membaca `pembelian.hpp(...)` sebagai snapshot **HPP**.

### **Laporan** & **Dashboard**
`laporan.harian(tanggal)` / `laporan.bulanan(bulan)` memanggil bacaan module-domain,
menghitung metrik turunan dan **Nilai Stok Isi** di satu tempat. `laporan.dashboard(jam)`
memanggil perhitungan yang sama untuk tanggal/bulan WIB berjalan — konsistensi angka
dashboard ↔ laporan dijamin oleh konstruksi, bukan oleh disiplin manual.

## 8. Struktur Direktori

```
src/toko/
  index.ts                 # entry: konfigurasi, buka DB, migrasi, seed, serve
  app.ts                   # composition root buatApp({ db, jam, rahasiaSesi })
  db/                      # koneksi SQLite, db.transaction, runner migrasi, seed
  waktu.ts                 # Jam (port), batas hari/bulan WIB
  uang.ts                  # pembulatan half-up format rupiah
  kesalahan.ts             # KesalahanDomain + kode error
  auth/                    # module auth
  katalog/                 # module katalog
  referensi/               # module referensi
  pelanggan/               # module pelanggan
  stok/                    # module stok
  pembelian/               # module pembelian + pool HPP
  transaksi/               # module transaksi + pembayaran + piutang
  biaya/                   # module biaya
  laporan/                 # module laporan + dashboard
  routes/                  # HTTP adapter: route Hono, skema Zod, mapping error
  views/                   # Hono JSX: layout, halaman, partial HTMX
  migrations/              # file SQL bernomor
  public/                  # CSS hasil compile Tailwind, aset statis
tests/
  helpers/                 # buatApp + DB :memory:, migrasi+seed, helper login
  *.test.ts
data/                      # database SQLite lokal (gitignored)
```

Setiap folder module mengekspor factory yang menerima dependensi (`db`, `jam`, dan
module lain yang dibutuhkan) dan mengembalikan objek interface-nya; module tidak
mengimpor internal module lain.

## 9. Strategi Pengujian

- **Seam tunggal**: `buatApp({ db: Database(':memory:'), jam, rahasiaSesi })` dipanggil
  lewat `app.request(...)` in-process. Tiap test membuat database baru, menjalankan
  migrasi + seed, lalu berinteraksi lewat HTTP (termasuk cookie sesi).
- **Yang diuji**: perilaku yang terlihat pengguna — status respons, redirect, isi
  halaman (angka laporan, saldo, pesan validasi Indonesia), dan efek pada request
  berikutnya (transaksi ditolak setelah stok habis, **Piutang** berkurang setelah
  pembayaran, rollback atomik, dll.).
- **Yang tidak diuji/di-mock**: query internal, nama fungsi privat, bentuk baris tabel,
  database tidak pernah di-mock. Module tidak diuji terpisah karena interface module
  adalah internal seam; test utama tetap di seam HTTP (sesuai spec).
- Helper minimal: pembuat aplikasi uji, login untuk cookie sesi, pembuat fixture
  (pembelian, transaksi campuran, pembayaran sebagian, biaya, penyesuaian).
- Jam tetap dipasang pada test untuk skenario dashboard/periode WIB.

## 10. Keputusan Desain & Alternatif yang Ditolak

- **Service layer tipis per entitas / repository pattern** — ditolak: menambah
  indireksi tanpa **depth**; SQLite lokal tidak bervariasi. Module domain langsung
  memakai SQL dan `db.transaction`, satu-satunya adapter DB adalah file vs `:memory:`.
- **Status pelunasan disimpan sebagai kolom** — ditolak: bisa drift dengan jumlah
  pembayaran. Status `lunas`/`Piutang` selalu diturunkan dari `total − Σ pembayaran`.
- **Dashboard punya query sendiri** — ditolak: berisiko selisih dengan **Laporan**.
  Dashboard memakai perhitungan `laporan` yang sama.
- **`laporan` membaca lintas tabel** — diterima sebagai pengecualian tunggal read-only,
  supaya rumus metrik punya satu lokasi (**locality**) dan tidak tersebar di route.
- **Pembayaran sebagai module terpisah** — digabung ke `transaksi` karena
  **Pembayaran** adalah bagian dari agregat **Transaksi** dan creation-time payment
  wajib atomik dengan pembuatan transaksi; memisahkannya hanya menambah koordinasi
  transaksi lintas module tanpa manfaat.
- **HPP sebagai module terpisah** — pool **HPP** dimiliki `pembelian` (satu-satunya
  penulis) dan diekspos lewat `hpp`/`hppSemua`; pemisahan hanya akan menjadi
  pass-through (gagal deletion test).

Catatan terbuka dari spec yang tetap berlaku: **HPP** dipakai bersama untuk semua tipe
layanan pada **Ukuran Tabung** yang sama; bila kelak modal **Isi Ulang** harus berbeda
dari **Jual Tabung**, model pool perlu dipecah per tipe layanan.
