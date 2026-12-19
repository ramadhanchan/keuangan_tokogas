# Toko

Konteks operasional toko isi ulang gas: katalog gas dan tabung, stok, transaksi layanan, pelanggan, dan keuangan toko.

## Language

**Pemilik**:
Orang yang memiliki dan mengoperasikan toko; pengguna tunggal aplikasi.
_Avoid_: User, admin, kasir, pegawai

**Gas**:
Jenis gas yang dilayani toko, misalnya O2, CO2, Argon, Nitrogen, Armmix, C2H2, dan LPG.
_Avoid_: Barang, produk

**Ukuran Tabung**:
Ukuran atau kapasitas **Tabung** untuk suatu **Gas**; menjadi bagian dari identitas stok dan harga.
_Avoid_: Tipe tabung, size

**Tabung**:
Wadah gas yang dikelola toko sebagai jumlah per **Gas** dan **Ukuran Tabung**, tanpa identitas unit fisik seperti nomor seri; kepemilikan dibedakan antara milik toko dan milik **Pelanggan**.
_Avoid_: Silinder, cylinder, tube

**Stok Isi**:
Jumlah **Tabung** milik toko yang berisi gas dan tersedia untuk **Tukar Tabung** atau **Jual Tabung**, dihitung per **Gas** dan **Ukuran Tabung**.
_Avoid_: Persediaan isi

**Stok Kosong**:
Jumlah **Tabung** milik toko yang kosong, dihitung per **Gas** dan **Ukuran Tabung**.
_Avoid_: Persediaan kosong

**Isi Ulang**:
Layanan mengisi ulang **Tabung** milik **Pelanggan**; **Tabung** ditahan toko selama proses lalu diambil kembali oleh **Pelanggan**.
_Avoid_: Refill, isi gas

**Tukar Tabung**:
Layanan menukar **Tabung** kosong milik **Pelanggan** dengan **Tabung** isi milik toko dalam satu peristiwa.
_Avoid_: Exchange, swap, tukar isi

**Jual Tabung**:
Penjualan **Tabung** isi milik toko kepada **Pelanggan**, tanpa **Tabung** kosong yang ditukarkan.
_Avoid_: Jual gas

**Pelanggan**:
Orang atau badan yang bertransaksi layanan gas dengan toko.
_Avoid_: Pembeli, customer, klien

**Pelanggan Umum**:
**Pelanggan** bawaan untuk **Transaksi** tunai yang tidak memerlukan identitas pelanggan.

**Transaksi**:
Satu peristiwa layanan gas untuk seorang **Pelanggan** yang berisi satu atau lebih layanan (**Isi Ulang**, **Tukar Tabung**, atau **Jual Tabung**) beserta pembayarannya.
_Avoid_: Order, penjualan, nota

**Piutang**:
Sisa kewajiban pembayaran seorang **Pelanggan** atas **Transaksi** yang belum lunas; dapat dilunasi sebagian.
_Avoid_: Bon, utang

**Metode Bayar**:
Cara pelunasan **Transaksi** atau **Piutang**, misalnya Tunai, Transfer, atau QRIS; daftarnya dapat ditambah **Pemilik**.
_Avoid_: Tipe bayar, payment method

**Biaya Operasional**:
Pengeluaran toko di luar pembelian stok, dikelompokkan per kategori seperti Bensin/Uang Jalan, Servis Kendaraan, Listrik & Utilitas, Kejadian Tak Terduga, dan Lain-lain.
_Avoid_: Pengeluaran, biaya

**Penyesuaian Stok**:
Perubahan manual jumlah **Stok Isi** atau **Stok Kosong** dengan catatan alasan.
_Avoid_: Koreksi stok, stock opname

**Penerimaan**:
Uang yang masuk ke toko dari pembayaran **Transaksi** dan pelunasan **Piutang**.

**Omzet**:
Total nilai **Transaksi** dalam suatu periode, termasuk yang masih menjadi **Piutang**.
_Avoid_: Pendapatan, penjualan

**Arus Kas Bersih**:
Selisih **Penerimaan** dikurangi **Biaya Operasional** dan **Pembelian Supplier** dalam suatu periode; berbeda dari **Laba Bersih**.
_Avoid_: Laba, profit, keuntungan

**Supplier**:
Pihak yang memasok gas atau **Tabung** ke toko.
_Avoid_: Pemasok, vendor

**Harga Beli**:
Harga per unit yang tercatat pada satu item **Pembelian Supplier**.
_Avoid_: Harga modal

**Pembelian Supplier**:
Transaksi pembelian gas atau **Tabung** dari **Supplier** yang dicatat dengan tanggal, item (**Gas**, **Ukuran Tabung**), qty, dan **Harga Beli** per unit; memengaruhi **Stok Isi** dan/atau **Stok Kosong** sesuai mutasinya.
_Avoid_: Restock, kulakan, purchase order

**HPP**:
Rata-rata **Harga Beli** per **Gas** dan **Ukuran Tabung** dari **Pembelian Supplier**, dikalikan jumlah unit layanan dalam suatu periode.
_Avoid_: Modal, harga pokok

**Nilai Stok Isi**:
Nilai rupiah **Stok Isi** berdasarkan **HPP** per **Gas** dan **Ukuran Tabung**.

**Laba Kotor**:
Selisih **Omzet** dikurangi **HPP** dalam suatu periode.
_Avoid_: Profit kotor, gross profit

**Laba Bersih**:
Selisih **Laba Kotor** dikurangi **Biaya Operasional** dalam suatu periode.
_Avoid_: Profit bersih, net profit
