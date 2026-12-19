# 06: Pembelian Supplier dan HPP rata-rata

**What to build:** **Pemilik** bisa mencatat **Pembelian Supplier** multi-item yang menggerakkan **Stok Isi** dan **Stok Kosong** sesuai mutasi, lalu memakai **HPP** rata-rata tertimbang per **Ukuran Tabung** dari pembelian tersebut.

**Blocked by:** 02 (Katalog Gas dan Ukuran Tabung), 03 (Harga layanan dan Metode Bayar), 04 (Pelanggan, Pelanggan Umum, Supplier, dan Kategori Biaya), 05 (Stok Isi/Kosong, ledger pergerakan, dan Penyesuaian Stok)

**Status:** ready-for-agent

- [x] **Pemilik** dapat mencatat **Pembelian Supplier** dengan tanggal, **Supplier** wajib, **Metode Bayar** wajib, catatan opsional, dan satu atau lebih item.
- [x] Setiap item berisi **Ukuran Tabung**, mutasi (`isi_masuk`, `kosong_ke_isi`, `kosong_masuk`), qty > 0, dan **Harga Beli** per unit ≥ 0; subtotal dan total pembelian dihitung otomatis.
- [x] Efek stok sesuai mutasi: `isi_masuk` menambah **Stok Isi**, `kosong_ke_isi` menambah **Stok Isi** dan mengurangi **Stok Kosong**, `kosong_masuk` menambah **Stok Kosong**; seluruh efek atomik dan ditolak utuh bila `kosong_ke_isi` membuat **Stok Kosong** negatif.
- [x] Semua pergerakan stok dari pembelian tercatat di ledger dengan sumber `pembelian_supplier`.
- [x] **HPP** rata-rata per **Ukuran Tabung** dihitung dari seluruh item `isi_masuk` dan `kosong_ke_isi` (`avg_cost = total_nilai / total_qty`); item `kosong_masuk` tidak mengubah pool **HPP**.
- [x] Halaman daftar dengan filter periode dan halaman detail **Pembelian Supplier** tersedia.
- [x] Pembelian dianggap lunas dengan **Metode Bayar** yang dipilih.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
