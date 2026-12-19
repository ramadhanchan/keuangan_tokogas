# 09: Biaya Operasional

**What to build:** **Pemilik** bisa mencatat **Biaya Operasional** dengan kategori dan nominal yang valid, lalu melihat daftarnya sesuai periode.

**Blocked by:** 04 (Pelanggan, Pelanggan Umum, Supplier, dan Kategori Biaya)

**Status:** ready-for-agent

- [x] **Pemilik** dapat mencatat **Biaya Operasional** dengan tanggal, kategori aktif, nominal > 0, dan catatan opsional.
- [x] Nominal nol, negatif, atau bukan angka ditolak dengan pesan Bahasa Indonesia; kategori nonaktif tidak bisa dipilih.
- [x] Halaman daftar **Biaya Operasional** dengan filter periode menampilkan data sesuai tanggal pada zona Asia/Jakarta.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
