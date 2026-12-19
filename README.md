# Keuangan Toko Gas

Aplikasi web lokal satu pengguna untuk mengelola toko isi ulang gas: katalog Gas dan Ukuran Tabung, harga layanan, stok, Pembelian Supplier, Transaksi, pembayaran dan Piutang, Biaya Operasional, serta laporan harian/bulanan.

## Prasyarat

- [Bun](https://bun.sh) versi 1.x (diuji dengan Bun 1.4)
- Tidak memerlukan internet saat aplikasi berjalan; semua aset statis disajikan lokal.

## Instalasi

```bash
bun install
```

## Menjalankan Aplikasi

1. Jalankan migrasi dan seed awal:

```bash
bun run db:migrate
bun run db:seed
```

2. Compile Tailwind CSS dan salin HTMX ke `public/`:

```bash
bun run css:build
```

3. Jalankan aplikasi:

```bash
bun run dev      # mode pengembangan, watch file server
bun run start    # menjalankan server biasa
```

4. Buka `http://localhost:3000` di browser.

- Kunjungan pertama diarahkan ke halaman setup untuk membuat akun tunggal **Pemilik** (nama, username, password).
- Setelah akun dibuat, halaman setup tertutup dan Pemilik masuk lewat halaman login.
- Port dapat diubah lewat variabel lingkungan `PORT` (default `3000`).
- Rahasia cookie sesi dibaca dari `SESSION_SECRET` bila diset; jika tidak, aplikasi membuat dan menyimpannya sekali di `data/session-secret` agar sesi tetap berlaku setelah restart.
- Logout mencabut semua sesi (versi sesi di database dinaikkan); login dibatasi sementara setelah 5 percobaan gagal.

### Mode pengembangan CSS

`bun run dev` sudah membangun CSS sekali di awal. Untuk watch CSS saat mengubah tampilan, jalankan di terminal terpisah:

```bash
bun run css:watch
```

## Skrip Paket

| Skrip | Fungsi |
| --- | --- |
| `bun run dev` | Build CSS lalu jalankan server dengan watch |
| `bun run start` | Build CSS lalu jalankan server |
| `bun run css:build` | Compile Tailwind CSS ke `public/app.css` dan salin `htmx.min.js` |
| `bun run css:watch` | Watch perubahan Tailwind CSS |
| `bun run db:migrate` | Menjalankan migrasi SQL |
| `bun run db:seed` | Menjalankan seed awal (idempoten) |
| `bun run db:seed-demo` | Mengisi data demo (katalog, harga, supplier, pelanggan, transaksi) untuk uji coba lokal |
| `bun run db:backup` | Membuat backup SQLite konsisten ke `data/backup/` (bisa beri path tujuan) |
| `bun test` | Menjalankan seluruh test |
| `bun run typecheck` | Pemeriksaan tipe TypeScript |
| `bun run check` | Typecheck + seluruh test (dipakai juga oleh CI) |

## Database dan Backup

- Database SQLite tersimpan di `data/toko.sqlite` (default). Direktori `data/` di-gitignore dan dibuat dengan permission `0700`; file database `0600`.
- Lokasi database dapat diganti dengan variabel lingkungan `TOKO_DB_PATH`.
- Database memakai mode WAL dan foreign key aktif.
- Backup aman saat aplikasi berjalan:

```bash
bun run db:backup
bun run db:backup /path/backup-toko.sqlite
```

- Alternatif manual: hentikan aplikasi lalu salin `data/toko.sqlite`.

## Struktur Singkat

- `src/toko/server.ts` — entry point server Bun
- `src/toko/app.tsx` — aplikasi Hono, middleware autentikasi, dan route
- `src/toko/services/` — aturan domain (auth, katalog, referensi, pelanggan, stok, pembelian, pembayaran, transaksi, biaya, laporan)
- `src/toko/lib/` — format, validasi, domain (daftar tipe layanan & mutasi), filter query
- `src/toko/routes/` — handler HTTP dan tampilan halaman (Pengaturan dipecah per layar)
- `src/toko/migrations/` — migrasi SQL
- `tests/` — test integrasi melalui seam HTTP dengan SQLite `:memory:`; `tests/00-infrastruktur.test.ts` untuk invariant keamanan/skema dan `tests/00-konvensi.test.ts` untuk aturan mekanis
- `CODING_STANDARDS.md` dan `docs/agents/reviewing.md` — panduan review

## Pengujian

```bash
bun test
bun run check   # typecheck + semua test, dijalankan juga oleh CI
```

Setiap test perilaku membuat database SQLite `:memory:` baru, menjalankan migrasi dan seed, lalu berinteraksi lewat HTTP in-process (tanpa membuka port). Test skrip/infrastruktur di `01-fondasi` dan `00-infrastruktur` memakai file DB sementara di direktori temp; `00-konvensi` memeriksa aturan mekanis (seam HTTP dan pesan validasi).
