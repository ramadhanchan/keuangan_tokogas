# 10: Laporan Harian dan Bulanan

**What to build:** **Pemilik** bisa membuka laporan **Harian** dan **Bulanan** yang menghitung **Omzet**, **Penerimaan**, **HPP**, **Biaya Operasional**, **Pembelian Supplier**, **Laba Kotor**, **Laba Bersih**, **Arus Kas Bersih**, **Piutang**, dan **Nilai Stok Isi** beserta rinciannya.

**Blocked by:** 05 (Stok Isi/Kosong, ledger pergerakan, dan Penyesuaian Stok), 06 (Pembelian Supplier dan HPP rata-rata), 08 (Pembayaran, Piutang, dan aturan Pelanggan Umum), 09 (Biaya Operasional)

**Status:** ready-for-agent

- [x] Halaman **Laporan** punya tab **Harian** (pilih tanggal) dan **Bulanan** (pilih bulan) dengan batas periode Asia/Jakarta.
- [x] Metrik periode sesuai definisi: **Omzet** = Σ(qty × `harga_satuan`) item **Transaksi**; **Penerimaan** = Σ nominal **Pembayaran**; **HPP** = Σ(qty × `hpp_satuan`) item **Transaksi**; **Biaya Operasional** = Σ biaya; **Pembelian Supplier** = Σ total pembelian; **Laba Kotor** = **Omzet** − **HPP**; **Laba Bersih** = **Laba Kotor** − **Biaya Operasional**; **Arus Kas Bersih** = **Penerimaan** − **Biaya Operasional** − **Pembelian Supplier**.
- [x] Rincian laporan menampilkan **Omzet** per tipe layanan dan per **Gas**/**Ukuran Tabung**, **HPP** per **Ukuran Tabung**, dan **Biaya Operasional** per kategori.
- [x] Laporan menampilkan daftar item **Isi Ulang** yang masih `diterima`, daftar **Piutang** per **Pelanggan** beserta totalnya, serta ringkasan **Stok Isi**/**Stok Kosong** dan **Nilai Stok Isi** saat ini.
- [x] **Nilai Stok Isi** = Σ(**Stok Isi** × **HPP** rata-rata terbaru per **Ukuran Tabung**).
- [x] Pergantian periode harian/bulanan mengubah angka sesuai batas WIB.
- [x] Seluruh rumus diverifikasi dengan fixture test pada seam HTTP aplikasi.
