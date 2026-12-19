# 08: Pembayaran, Piutang, dan aturan Pelanggan Umum

**What to build:** **Pemilik** bisa mencatat pembayaran saat transaksi dibuat maupun ditambahkan kemudian, melihat sisa **Piutang** dan status pelunasan transaksi, serta memastikan **Pelanggan Umum** selalu lunas.

**Blocked by:** 03 (Harga layanan dan Metode Bayar), 07 (Transaksi multi-item dengan snapshot harga dan efek stok)

**Status:** ready-for-agent

- [x] Pembayaran memiliki tanggal, **Metode Bayar** wajib dan aktif, nominal > 0, serta catatan opsional, dan terikat pada satu **Transaksi**.
- [x] Pembayaran bisa dicatat saat transaksi dibuat atau ditambah belakangan dari detail transaksi, termasuk saat item **Isi Ulang** masih `diterima`.
- [x] Pembayaran sebagian diperbolehkan; total pembayaran yang melebihi total transaksi ditolak dengan pesan Bahasa Indonesia.
- [x] Sisa (**Piutang**) = total transaksi − Σ pembayaran; status turunan `lunas` bila sisa 0, selain itu **Piutang**.
- [x] Transaksi dengan **Pelanggan Umum** wajib lunas saat dibuat dan tidak boleh memiliki **Piutang**; transaksi **Pelanggan** lain boleh berpiutang.
- [x] Detail **Pelanggan** menampilkan transaksi miliknya dan total sisa **Piutang** pelanggan tersebut.
- [x] Daftar **Transaksi** dapat difilter berdasarkan status pelunasan.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
