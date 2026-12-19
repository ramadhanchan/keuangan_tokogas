# 04: Pelanggan, Pelanggan Umum, Supplier, dan Kategori Biaya

**What to build:** **Pemilik** bisa mengelola **Pelanggan**, **Supplier**, dan **Kategori Biaya**, dengan **Pelanggan Umum** yang selalu tersedia sebagai pelanggan bawaan dan lima kategori biaya hasil seed.

**Blocked by:** 01 (Fondasi aplikasi, setup dan login Pemilik)

**Status:** ready-for-agent

- [x] **Pelanggan** dapat ditambah dan diubah dengan nama wajib serta no HP, alamat, dan catatan opsional; nama kosong ditolak.
- [x] **Pelanggan Umum** ter-seed secara idempoten, selalu tersedia, menjadi pilihan default pada formulir transaksi, dan tidak dapat dihapus atau dinonaktifkan.
- [x] **Pemilik** dapat menambah, mengubah, dan menonaktifkan **Supplier** (nama, no HP, catatan, aktif); supplier yang sudah direferensikan tidak dihapus permanen.
- [x] Lima **Kategori Biaya** (Bensin/Uang Jalan, Servis Kendaraan, Listrik & Utilitas, Kejadian Tak Terduga, Lain-lain) ter-seed secara idempoten dan bisa ditambah atau dinonaktifkan; kategori nonaktif tidak bisa dipilih pada formulir biaya baru.
- [x] Halaman daftar dan detail **Pelanggan** tersedia; detail menyiapkan area transaksi dan sisa **Piutang** untuk diisi oleh irisan berikutnya.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
