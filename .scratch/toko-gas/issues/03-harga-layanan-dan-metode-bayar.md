# 03: Harga layanan dan Metode Bayar

**What to build:** **Pemilik** bisa menetapkan **Harga** per (**Ukuran Tabung**, tipe layanan) untuk **Isi Ulang**, **Tukar Tabung**, dan **Jual Tabung**, serta mengelola **Metode Bayar** dengan seed Tunai, Transfer, dan QRIS.

**Blocked by:** 02 (Katalog Gas dan Ukuran Tabung)

**Status:** ready-for-agent

- [x] **Pemilik** dapat menambah dan mengubah **Harga** untuk kombinasi **Ukuran Tabung** dan tipe layanan (`isi_ulang`, `tukar_tabung`, `jual_tabung`).
- [x] Nominal **Harga** wajib integer ≥ 0; nominal negatif atau bukan angka ditolak dengan pesan Bahasa Indonesia.
- [x] **Harga** nonaktif tidak muncul sebagai harga yang bisa dipilih pada formulir transaksi.
- [x] **Metode Bayar** seed Tunai, Transfer, dan QRIS ter-seed secara idempoten; **Pemilik** dapat menambah, mengubah, dan menonaktifkannya.
- [x] **Metode Bayar** yang sudah direferensikan tidak bisa dihapus permanen; nama kosong atau duplikat ditolak.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
