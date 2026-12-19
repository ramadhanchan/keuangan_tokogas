# 11: Dashboard, verifikasi end-to-end, dan README

**What to build:** **Pemilik** membuka **Dashboard** dan langsung melihat ringkasan hari ini dan bulan berjalan yang sama dengan laporan, ditambah verifikasi alur penuh dari setup sampai laporan dan panduan menjalankan aplikasi di lokal.

**Blocked by:** 10 (Laporan Harian dan Bulanan)

**Status:** ready-for-agent

- [x] **Dashboard** menampilkan ringkasan hari ini dan bulan berjalan (omzet, penerimaan, biaya, **Laba Kotor**, **Laba Bersih**, **Arus Kas Bersih**), jumlah item **Isi Ulang** belum selesai, total **Piutang**, dan ringkasan **Stok Isi**/**Stok Kosong**.
- [x] Angka **Dashboard** identik dengan angka laporan untuk periode yang sama.
- [x] Test integrasi route utama lulus: setup/login → master → stok → **Pembelian Supplier** → **Transaksi** → pembayaran/**Piutang** → **Biaya Operasional** → laporan.
- [x] Test skenario tepi lulus: stok kurang ditolak atomik, transaksi multi-item campuran, pembayaran sebagian dan kelebihan bayar, **Pelanggan Umum** tidak boleh berpiutang, item **Isi Ulang** diselesaikan, **Penyesuaian Stok** negatif ditolak, `Kosong masuk` tidak memengaruhi **HPP**.
- [x] `bun test` penuh lulus tanpa kegagalan.
- [x] README menjelaskan prasyarat, instalasi, migrasi, seed, build CSS, menjalankan aplikasi, lokasi database SQLite, dan cara backup file database.
