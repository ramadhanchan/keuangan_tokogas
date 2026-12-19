# 01: Fondasi aplikasi, setup dan login Pemilik

**What to build:** Aplikasi lokal satu proses yang bisa dijalankan, menyajikan layout dengan navigasi utama, dan mengunci seluruh halaman di balik akun tunggal **Pemilik**. Kunjungan pertama diarahkan ke setup untuk membuat nama, username, dan password; setelah itu **Pemilik** login, melihat shell aplikasi, dan bisa logout. Fondasi ini sekaligus menghadirkan ranah pengujian HTTP tingkat atas dengan database SQLite `:memory:` per test.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Aplikasi berjalan lokal dengan runtime Bun, framework Hono, dan database SQLite; foreign key dan WAL aktif; migrasi SQL dan seed idempoten dapat dijalankan lewat skrip.
- [x] Tailwind di-compile statis ke aset lokal (bukan CDN) dan tersedia skrip build serta watch CSS.
- [x] Skrip paket untuk dev, start, build CSS, migrasi, seed, dan test tersedia dan bekerja dari nol.
- [x] First-run mengarahkan semua route ke halaman setup; setelah **Pemilik** dibuat, halaman setup tertutup.
- [x] Setup membuat **Pemilik** dengan nama, username, dan password; password di-hash dengan `Bun.password` (argon2id); validasi Zod berpesan Bahasa Indonesia.
- [x] Login membuat session cookie bertanda tangan (HttpOnly, SameSite=Lax); logout menghapus session; route aplikasi mengarahkan ke login bila belum terautentikasi.
- [x] Layout dasar menampilkan navigasi Dashboard, Transaksi, Stok, Pembelian, Pelanggan, Biaya, Laporan, dan Pengaturan dengan tema terang hangat maksimal tiga warna utama dan whitespace lega.
- [x] Harness test tersedia: aplikasi HTTP dipanggil in-process dengan database SQLite `:memory:` baru per test; test setup, login, logout, dan proteksi route lulus.
