# 05: Stok Isi/Kosong, ledger pergerakan, dan Penyesuaian Stok

**What to build:** **Pemilik** bisa melihat saldo **Stok Isi** dan **Stok Kosong** per **Gas** dan **Ukuran Tabung**, menelusuri riwayat pergerakan stok, dan melakukan **Penyesuaian Stok** manual yang aman dan tercatat.

**Blocked by:** 02 (Katalog Gas dan Ukuran Tabung)

**Status:** ready-for-agent

- [x] Setiap **Ukuran Tabung** memiliki saldo **Stok Isi** dan **Stok Kosong** yang dimulai dari 0.
- [x] Setiap perubahan stok tercatat di ledger pergerakan berisi arah delta isi/kosong, sumber, referensi, catatan, dan waktu.
- [x] Halaman **Stok** menampilkan saldo per **Gas**/**Ukuran Tabung** dan riwayat pergerakan dengan filter tanggal dan ukuran.
- [x] Formulir **Penyesuaian Stok** menerima tanggal, **Ukuran Tabung**, delta isi dan/atau delta kosong, alasan wajib, dan catatan opsional; entri tercatat di ledger dengan sumber `penyesuaian`.
- [x] **Penyesuaian Stok** yang membuat saldo negatif ditolak utuh tanpa mengubah saldo atau ledger.
- [x] Saldo dan ledger selalu konsisten untuk setiap mutasi.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
