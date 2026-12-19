# Pembelian Supplier dicatat dengan HPP rata-rata

**Pembelian Supplier** jarang terjadi (mingguan/bulanan), tetapi tetap dicatat per transaksi dengan tanggal, item (**Gas**, **Ukuran Tabung**), qty, dan **Harga Beli** per unit. **HPP** dihitung dari rata-rata **Harga Beli** per (**Gas**, **Ukuran Tabung**) dan dipakai untuk menghitung **Laba Kotor** serta **Laba Bersih** di rekap bulanan; sisa **Stok Isi** dinilai dengan HPP yang sama.

## Considered Options

- **Cash basis**: hanya menjumlahkan total pembelian sebagai uang keluar dan tidak menghitung HPP. Ditolak karena bulan dengan pembelian besar tetapi penjualan kecil akan terlihat rugi padahal sisa stok masih ada, dan sebaliknya bulan berikutnya terlihat untung padahal modalnya dari bulan sebelumnya.

## Consequences

- Setiap item **Pembelian Supplier** wajib mengisi **Harga Beli** per unit.
- Rekap bulanan membedakan **Arus Kas Bersih** (berbasis kas) dari **Laba Bersih** (berbasis HPP).
