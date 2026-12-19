# 07: Transaksi multi-item dengan snapshot harga dan efek stok

**What to build:** **Pemilik** bisa mencatat **Transaksi** multi-item untuk seorang **Pelanggan** dengan harga dan **HPP** yang di-snapshot, melihat efeknya terhadap stok, dan menyelesaikan item **Isi Ulang**.

**Blocked by:** 03 (Harga layanan dan Metode Bayar), 04 (Pelanggan, Pelanggan Umum, Supplier, dan Kategori Biaya), 05 (Stok Isi/Kosong, ledger pergerakan, dan Penyesuaian Stok), 06 (Pembelian Supplier dan HPP rata-rata)

**Status:** ready-for-agent

- [x] **Pemilik** dapat membuat **Transaksi** untuk satu **Pelanggan** (default **Pelanggan Umum**) dengan tanggal, catatan opsional, dan satu atau lebih item.
- [x] Setiap item memilih **Ukuran Tabung**, tipe layanan (`isi_ulang`, `tukar_tabung`, `jual_tabung`), dan qty > 0; kombinasi tanpa **Harga** aktif tidak bisa dipilih.
- [x] `harga_satuan` di-snapshot dari master **Harga** dan `hpp_satuan` di-snapshot dari **HPP** rata-rata saat transaksi dibuat; total transaksi = Σ(qty × `harga_satuan`); perubahan master tidak mengubah transaksi lama.
- [x] Efek stok atomik: **Tukar Tabung** mengurangi **Stok Isi** dan menambah **Stok Kosong**; **Jual Tabung** mengurangi **Stok Isi**; **Isi Ulang** tidak mengubah stok; transaksi ditolak utuh bila **Stok Isi** kurang.
- [x] Item **Tukar Tabung** dan **Jual Tabung** langsung berstatus `selesai`; item **Isi Ulang** dibuat `diterima` dan bisa diselesaikan lewat aksi Selesaikan yang mengisi status `selesai` dan waktu selesai.
- [x] Bila **HPP** suatu **Ukuran Tabung** masih 0, transaksi tetap bisa dicatat dan UI menampilkan peringatan.
- [x] Halaman daftar **Transaksi** dengan filter periode dan status, formulir baru, dan halaman detail tersedia; transaksi tersimpan tidak bisa diedit atau dihapus.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
