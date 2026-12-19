# Spec: Manajemen Toko Isi Ulang Gas

Status: ready-for-agent

## Problem Statement

**Pemilik** toko isi ulang gas mengoperasikan toko kecil dengan banyak jenis **Gas** dan **Ukuran Tabung** yang berbeda. Saat ini pencatatan **Stok Isi** dan **Stok Kosong**, **Transaksi** harian (**Isi Ulang**, **Tukar Tabung**, **Jual Tabung**), pembayaran dan **Piutang** per **Pelanggan**, **Pembelian Supplier**, **Biaya Operasional**, serta rekap laba semuanya dilakukan manual. Cara manual ini mudah salah hitung: stok fisik tidak cocok dengan catatan, **HPP** sulit dihitung ulang, **Piutang** pelanggan tidak terpantau, dan **Pemilik** tidak bisa melihat **Laba Kotor**, **Laba Bersih**, dan **Arus Kas Bersih** dengan cepat untuk periode harian maupun bulanan.

## Solution

Aplikasi web lokal satu pengguna untuk **Pemilik** yang dijalankan di browser, ringan, dan mobile-first. **Pemilik** masuk dengan satu akun, mengelola katalog **Gas**, **Ukuran Tabung**, dan harga layanan, lalu mencatat **Transaksi** multi-item, pembayaran, **Pembelian Supplier**, **Biaya Operasional**, dan **Penyesuaian Stok** dari satu tempat. **Stok Isi** dan **Stok Kosong** selalu dihitung dari ledger pergerakan, **HPP** dihitung sebagai rata-rata tertimbang dari **Pembelian Supplier**, dan laporan harian/bulanan serta dashboard langsung menampilkan **Omzet**, **HPP**, **Biaya Operasional**, **Laba Kotor**, **Laba Bersih**, **Arus Kas Bersih**, **Piutang**, dan **Nilai Stok Isi** sesuai batas hari/bulan WIB. Aplikasi berjalan lokal dengan satu proses, SQLite, dan aset statis lokal, tanpa ketergantungan internet.

## User Stories

1. Sebagai **Pemilik**, saya ingin membuat akun pertama kali lewat halaman setup, sehingga aplikasi siap dipakai tanpa perlu registrasi.
2. Sebagai **Pemilik**, saya ingin diarahkan otomatis ke setup jika belum ada akun, sehingga tidak ada akses tanpa pemilik.
3. Sebagai **Pemilik**, saya ingin login dengan username dan password, sehingga hanya saya yang dapat mengakses data toko.
4. Sebagai **Pemilik**, saya ingin logout dengan aman, sehingga sesi di perangkat bersama tidak tertinggal.
5. Sebagai **Pemilik**, saya ingin semua halaman aplikasi menolak akses tanpa login, sehingga data keuangan toko terlindungi.
6. Sebagai **Pemilik**, saya ingin halaman setup tertutup setelah akun ada, sehingga akun tidak bisa dibuat ulang.
7. Sebagai **Pemilik**, saya ingin melihat navigasi utama ke Dashboard, Transaksi, Stok, Pembelian, Pelanggan, Biaya, Laporan, dan Pengaturan, sehingga semua modul mudah dijangkau dari ponsel maupun desktop.
8. Sebagai **Pemilik**, saya ingin **Gas** yang sudah tersedia (O2, CO2, Argon, Nitrogen, Armmix, C2H2, LPG) langsung ter-seed, sehingga bisa langsung mengisi katalog tanpa mengetik ulang.
9. Sebagai **Pemilik**, saya ingin menambah **Gas** baru, sehingga jenis gas di luar seed bisa dijual.
10. Sebagai **Pemilik**, saya ingin mengubah nama **Gas**, sehingga koreksi ejaan dapat dilakukan.
11. Sebagai **Pemilik**, saya ingin menonaktifkan **Gas** yang tidak dijual lagi, sehingga gas lama tidak muncul sebagai pilihan baru tetapi riwayatnya tetap ada.
12. Sebagai **Pemilik**, saya ingin menambah **Ukuran Tabung** per **Gas** dengan label, satuan (`m3`, `kg`, `liter`), dan urutan, sehingga katalog ukuran sesuai kondisi toko.
13. Sebagai **Pemilik**, saya ingin ukuran dengan label sama pada **Gas** yang sama ditolak, sehingga tidak ada data ganda.
14. Sebagai **Pemilik**, saya ingin menonaktifkan **Ukuran Tabung** tanpa menghapus riwayatnya, sehingga laporan lama tetap utuh.
15. Sebagai **Pemilik**, saya ingin mengatur **Harga** untuk setiap kombinasi **Ukuran Tabung** dan tipe layanan (**Isi Ulang**, **Tukar Tabung**, **Jual Tabung**), sehingga transaksi memakai harga yang benar.
16. Sebagai **Pemilik**, saya ingin nominal **Harga** negatif ditolak, sehingga harga tidak pernah tidak valid.
17. Sebagai **Pemilik**, saya ingin mengelola **Metode Bayar** (dengan seed Tunai, Transfer, QRIS), sehingga cara pembayaran sesuai kebiasaan toko.
18. Sebagai **Pemilik**, saya ingin menambah atau menonaktifkan **Metode Bayar**, sehingga metode lama tetap tercatat tetapi tidak dipakai transaksi baru.
19. Sebagai **Pemilik**, saya ingin mengelola **Kategori Biaya** (dengan seed Bensin/Uang Jalan, Servis Kendaraan, Listrik & Utilitas, Kejadian Tak Terduga, Lain-lain), sehingga **Biaya Operasional** terkategorisasi dengan benar.
20. Sebagai **Pemilik**, saya ingin menambah atau menonaktifkan **Kategori Biaya**, sehingga kategori bisa menyesuaikan kebutuhan toko.
21. Sebagai **Pemilik**, saya ingin mengelola **Supplier** (nama, no HP, catatan, aktif), sehingga **Pembelian Supplier** mencatat sumber pasokan dengan jelas.
22. Sebagai **Pemilik**, saya ingin data master yang sudah dipakai transaksi hanya bisa dinonaktifkan, sehingga riwayat tidak rusak.
23. Sebagai **Pemilik**, saya ingin melihat saldo **Stok Isi** dan **Stok Kosong** per **Gas** dan **Ukuran Tabung**, sehingga saya tahu persediaan tabung milik toko saat ini.
24. Sebagai **Pemilik**, saya ingin melihat riwayat pergerakan stok dengan filter tanggal dan ukuran, sehingga setiap perubahan stok dapat ditelusuri.
25. Sebagai **Pemilik**, saya ingin melakukan **Penyesuaian Stok** dengan alasan wajib dan catatan opsional, sehingga selisih stok fisik dapat dikoreksi tanpa mengubah transaksi lama.
26. Sebagai **Pemilik**, saya ingin **Penyesuaian Stok** yang membuat saldo negatif ditolak, sehingga stok tidak pernah bernilai minus.
27. Sebagai **Pemilik**, saya ingin setiap penyesuaian tercatat di ledger sebagai sumber `penyesuaian`, sehingga audit stok lengkap.
28. Sebagai **Pemilik**, saya ingin melihat daftar **Pelanggan** dan menambah atau mengubah datanya (nama wajib, no HP, alamat, catatan), sehingga pelanggan tetap terdata.
29. Sebagai **Pemilik**, saya ingin **Pelanggan Umum** selalu tersedia sebagai pelanggan bawaan, sehingga transaksi tunai tanpa identitas tetap tercatat.
30. Sebagai **Pemilik**, saya ingin **Pelanggan Umum** tidak bisa dihapus atau dinonaktifkan, sehingga transaksi lama tidak kehilangan pelanggan.
31. Sebagai **Pemilik**, saya ingin melihat semua **Transaksi** dengan filter periode dan status, sehingga aktivitas harian mudah diperiksa.
32. Sebagai **Pemilik**, saya ingin membuat **Transaksi** multi-item dalam satu formulir, sehingga beberapa layanan untuk satu **Pelanggan** cukup dicatat sekali.
33. Sebagai **Pemilik**, saya ingin memilih **Pelanggan** (dengan default **Pelanggan Umum**), sehingga transaksi umum lebih cepat dicatat.
34. Sebagai **Pemilik**, saya ingin memilih **Ukuran Tabung**, tipe layanan, dan qty pada setiap item, sehingga transaksi campuran (**Isi Ulang**, **Tukar Tabung**, **Jual Tabung**) bisa dicatat sekaligus.
35. Sebagai **Pemilik**, saya ingin harga satuan diambil otomatis dari master **Harga**, sehingga harga tidak perlu diketik ulang dan tidak bisa diubah manual di formulir.
36. Sebagai **Pemilik**, saya ingin kombinasi ukuran dan tipe layanan tanpa harga aktif tidak bisa dipilih, sehingga transaksi selalu memiliki harga valid.
37. Sebagai **Pemilik**, saya ingin harga satuan di-snapshot ke item transaksi saat transaksi dibuat, sehingga perubahan harga di master tidak mengubah transaksi lama.
38. Sebagai **Pemilik**, saya ingin **HPP** satuan di-snapshot ke item transaksi saat transaksi dibuat, sehingga **HPP** historis tidak berubah ketika ada pembelian baru.
39. Sebagai **Pemilik**, saya ingin **Tukar Tabung** mengurangi **Stok Isi** dan menambah **Stok Kosong** sebesar qty, sehingga perpindahan tabung tercatat otomatis.
40. Sebagai **Pemilik**, saya ingin **Jual Tabung** mengurangi **Stok Isi** sebesar qty, sehingga tabung yang keluar mengurangi persediaan.
41. Sebagai **Pemilik**, saya ingin **Isi Ulang** tidak mengubah stok toko, sehingga tabung milik **Pelanggan** tidak dihitung sebagai stok toko.
42. Sebagai **Pemilik**, saya ingin transaksi ditolak utuh jika **Stok Isi** tidak cukup untuk **Tukar Tabung** atau **Jual Tabung**, sehingga saldo tidak pernah negatif dan tidak ada transaksi setengah jadi.
43. Sebagai **Pemilik**, saya ingin item **Isi Ulang** dibuat berstatus `diterima`, sehingga saya bisa memantau tabung pelanggan yang masih dikerjakan.
44. Sebagai **Pemilik**, saya ingin menyelesaikan item **Isi Ulang** dengan aksi Selesaikan yang mengisi waktu selesai, sehingga status pekerjaan akurat.
45. Sebagai **Pemilik**, saya ingin **Tukar Tabung** dan **Jual Tabung** langsung berstatus `selesai`, sehingga tidak ada pekerjaan tertunda palsu.
46. Sebagai **Pemilik**, saya ingin mencatat pembayaran saat transaksi dibuat, sehingga transaksi tunai selesai dalam satu langkah.
47. Sebagai **Pemilik**, saya ingin menambah pembayaran belakangan, termasuk saat item **Isi Ulang** belum selesai, sehingga pelunasan fleksibel.
48. Sebagai **Pemilik**, saya ingin pembayaran sebagian diperbolehkan, sehingga **Piutang** tercermin sesuai uang yang benar-benar diterima.
49. Sebagai **Pemilik**, saya ingin pembayaran yang melebihi total transaksi ditolak, sehingga kelebihan bayar tidak tersimpan.
50. Sebagai **Pemilik**, saya ingin status transaksi turunan `lunas` atau **Piutang** dihitung dari total dikurangi jumlah pembayaran, sehingga status selalu konsisten.
51. Sebagai **Pemilik**, saya ingin transaksi dengan **Pelanggan Umum** wajib lunas saat dibuat, sehingga tidak ada **Piutang** tanpa identitas pelanggan.
52. Sebagai **Pemilik**, saya ingin melihat detail transaksi berisi item, pembayaran, sisa **Piutang**, tombol selesaikan **Isi Ulang**, dan tombol tambah pembayaran, sehingga semua aksi ada di satu halaman.
53. Sebagai **Pemilik**, saya ingin halaman detail **Pelanggan** menampilkan transaksi dan total sisa **Piutang** pelanggan tersebut, sehingga saya tahu siapa yang masih berutang.
54. Sebagai **Pemilik**, saya ingin **Transaksi** yang sudah tersimpan tidak bisa diedit atau dihapus, sehingga jejak keuangan tidak berubah diam-diam.
55. Sebagai **Pemilik**, saya ingin mencatat **Pembelian Supplier** multi-item dengan tanggal, **Supplier**, **Metode Bayar**, catatan, dan item, sehingga pasokan tercatat lengkap.
56. Sebagai **Pemilik**, saya ingin setiap item pembelian memilih mutasi (`Isi masuk`, `Kosong→Isi`, `Kosong masuk`), qty, dan **Harga Beli** per unit, sehingga dampak stok dan modal tercatat tepat.
57. Sebagai **Pemilik**, saya ingin `Isi masuk` menambah **Stok Isi** sebesar qty, sehingga tabung isi baru masuk persediaan.
58. Sebagai **Pemilik**, saya ingin `Kosong→Isi` menambah **Stok Isi** dan mengurangi **Stok Kosong** sebesar qty, sehingga tabung kosong yang diisi berpindah status.
59. Sebagai **Pemilik**, saya ingin `Kosong→Isi` ditolak jika **Stok Kosong** tidak cukup, sehingga saldo tidak negatif.
60. Sebagai **Pemilik**, saya ingin `Kosong masuk` menambah **Stok Kosong** sebesar qty, sehingga tabung kosong yang dikembalikan supplier tercatat.
61. Sebagai **Pemilik**, saya ingin seluruh efek stok pembelian berjalan atomik, sehingga tidak ada item yang tersimpan sebagian.
62. Sebagai **Pemilik**, saya ingin **HPP** rata-rata per **Ukuran Tabung** dihitung dari `Isi masuk` dan `Kosong→Isi`, sehingga modal layanan mengikuti harga beli terkini.
63. Sebagai **Pemilik**, saya ingin `Kosong masuk` tidak mengubah **HPP**, sehingga tabung kosong tidak mengacaukan rata-rata modal isi.
64. Sebagai **Pemilik**, saya ingin total pembelian dihitung otomatis dari jumlah qty dikali **Harga Beli**, sehingga tidak perlu hitung manual.
65. Sebagai **Pemilik**, saya ingin melihat daftar **Pembelian Supplier** dengan filter periode beserta detailnya, sehingga riwayat kulakan mudah diperiksa.
66. Sebagai **Pemilik**, saya ingin setiap pembelian dianggap lunas dengan **Metode Bayar** yang dipilih, sehingga tidak ada utang supplier yang perlu dilacak.
67. Sebagai **Pemilik**, saya ingin mencatat **Biaya Operasional** dengan tanggal, kategori, nominal, dan catatan opsional, sehingga pengeluaran di luar stok tercatat.
68. Sebagai **Pemilik**, saya ingin nominal biaya nol atau negatif ditolak, sehingga data biaya valid.
69. Sebagai **Pemilik**, saya ingin melihat daftar **Biaya Operasional** dengan filter periode, sehingga pengeluaran mudah dicek.
70. Sebagai **Pemilik**, saya ingin melihat laporan **Harian** untuk tanggal tertentu, sehingga performa satu hari langsung terlihat.
71. Sebagai **Pemilik**, saya ingin melihat laporan **Bulanan** untuk bulan kalender terpilih, sehingga rekap bulanan tersedia tanpa hitung manual.
72. Sebagai **Pemilik**, saya ingin **Omzet** dihitung dari total nilai item **Transaksi** pada periode, termasuk yang masih **Piutang**, sehingga penjualan terlihat utuh.
73. Sebagai **Pemilik**, saya ingin **Penerimaan** dihitung dari jumlah nominal **Pembayaran** pada periode, sehingga kas masuk dibedakan dari **Omzet**.
74. Sebagai **Pemilik**, saya ingin **HPP** laporan dihitung dari qty dikali **HPP** snapshot pada item transaksi periode itu, sehingga **Laba Kotor** akurat.
75. Sebagai **Pemilik**, saya ingin **Pembelian Supplier** periode dijumlahkan terpisah dalam laporan, sehingga modal persediaan terlihat.
76. Sebagai **Pemilik**, saya ingin **Laba Kotor** = **Omzet** − **HPP**, sehingga margin kotor dapat dipantau.
77. Sebagai **Pemilik**, saya ingin **Laba Bersih** = **Laba Kotor** − **Biaya Operasional**, sehingga laba setelah biaya operasional terlihat.
78. Sebagai **Pemilik**, saya ingin **Arus Kas Bersih** = **Penerimaan** − **Biaya Operasional** − **Pembelian Supplier**, sehingga perbedaan laba dan kas dipahami.
79. Sebagai **Pemilik**, saya ingin rincian **Omzet** per tipe layanan dan per **Gas**/**Ukuran Tabung** di laporan, sehingga saya tahu layanan yang paling menghasilkan.
80. Sebagai **Pemilik**, saya ingin rincian **HPP** per **Ukuran Tabung** di laporan, sehingga biaya pokok tiap ukuran terlihat.
81. Sebagai **Pemilik**, saya ingin rincian **Biaya Operasional** per kategori di laporan, sehingga kategori pengeluaran terbesar diketahui.
82. Sebagai **Pemilik**, saya ingin daftar item **Isi Ulang** yang masih `diterima`, sehingga pekerjaan yang belum selesai tidak terlupakan.
83. Sebagai **Pemilik**, saya ingin daftar **Piutang** per **Pelanggan** beserta totalnya, sehingga penagihan terarah.
84. Sebagai **Pemilik**, saya ingin ringkasan **Stok Isi**/**Stok Kosong** dan **Nilai Stok Isi** saat ini di laporan, sehingga nilai persediaan diketahui.
85. Sebagai **Pemilik**, saya ingin **Dashboard** menampilkan ringkasan hari ini dan bulan berjalan (omzet, penerimaan, biaya, laba kotor/bersih, arus kas), jumlah **Isi Ulang** belum selesai, total **Piutang**, dan ringkasan stok, sehingga kondisinya terlihat begitu dibuka.
86. Sebagai **Pemilik**, saya ingin angka **Dashboard** sama dengan angka laporan untuk periode terkait, sehingga tidak ada selisih perhitungan.
87. Sebagai **Pemilik**, saya ingin batas hari dan bulan menghormati zona waktu Asia/Jakarta, sehingga transaksi dini hari tetap masuk periode yang benar.
88. Sebagai **Pemilik**, saya ingin semua nominal disimpan sebagai integer Rupiah dan tampilan dibulatkan ke rupiah terdekat, sehingga tidak ada galat pembulatan.
89. Sebagai **Pemilik**, saya ingin peringatan muncul saat **HPP** suatu **Ukuran Tabung** masih nol ketika bertransaksi, sehingga saya tahu **Laba Kotor** belum bermakna sebelum ada pembelian.
90. Sebagai **Pemilik**, saya ingin **HPP** = 0 dipakai bila belum ada **Pembelian Supplier** untuk ukuran tersebut, sehingga transaksi tetap bisa dicatat meski modal belum diketahui.
91. Sebagai **Pemilik**, saya ingin pesan validasi dan label UI berbahasa Indonesia, sehingga aplikasi mudah digunakan.
92. Sebagai **Pemilik**, saya ingin formulir transaksi dan pembelian nyaman dipakai di ponsel, sehingga pencatatan cepat dilakukan di toko.
93. Sebagai **Pemilik**, saya ingin interaksi pembaruan sebagian memakai HTMX namun alur utama tetap berfungsi tanpa JavaScript berat, sehingga aplikasi ringan.
94. Sebagai **Pemilik**, saya ingin tema terang hangat dengan paling banyak tiga warna utama dan whitespace lega, sehingga tampilan enak dilihat seharian.
95. Sebagai **Pemilik**, saya ingin seed awal idempoten saat dijalankan ulang, sehingga setup berulang tidak menggandakan data.
96. Sebagai **Pemilik**, saya ingin database tersimpan sebagai satu file SQLite yang mudah dibackup, sehingga data toko bisa disalin berkala.
97. Sebagai **Pemilik**, saya ingin aplikasi bisa dijalankan dan diuji di lokal dengan perintah yang jelas (dev, start, build CSS, migrasi, seed, test), sehingga saya tidak bergantung pada internet.
98. Sebagai **Pemilik**, saya ingin **Pembayaran** mencatat tanggal, **Metode Bayar** wajib, nominal > 0, dan catatan opsional, sehingga bukti pembayaran lengkap.
99. Sebagai **Pemilik**, saya ingin daftar transaksi juga menunjukkan status pelunasan, sehingga transaksi berpiutang mudah disaring.
100. Sebagai **Pemilik**, saya ingin memperbaiki kesalahan input yang sudah tersimpan lewat **Penyesuaian Stok** dan pembayaran tambahan, sehingga riwayat tetap dapat dikoreksi tanpa menghapus data.

## Implementation Decisions

- **Stack**: mengikuti ADR-0001 — Bun, Hono, `bun:sqlite` dengan SQL langsung dan migrasi SQL tanpa ORM, view Hono JSX server-rendered + HTMX, Tailwind yang di-compile statis ke aset lokal (bukan CDN). Satu proses, hemat RAM.
- **Autentikasi**: satu akun **Pemilik**; first-run diarahkan ke halaman setup untuk membuat nama, username, dan password. Password di-hash dengan `Bun.password` (argon2id). Session berupa cookie bertanda tangan, HttpOnly, SameSite=Lax. Semua route aplikasi dilindungi middleware; hanya setup dan login yang terbuka. Halaman setup tertutup setelah user ada. Tidak ada registrasi, reset password, atau manajemen user.
- **Validasi & format**: validasi input dengan Zod; pesan error berbahasa Indonesia. Uang disimpan sebagai integer Rupiah; total transaksi/pembelian/biaya integer. `avg_cost` **HPP** disimpan sebagai bilangan pecahan untuk perhitungan dan ditampilkan dibulatkan ke Rupiah terdekat (half-up). Tanggal laporan memakai zona Asia/Jakarta; timestamp audit disimpan konsisten (ISO UTC atau WIB) di seluruh aplikasi.
- **Koneksi database**: database SQLite di direktori data yang di-gitignore, foreign key dan WAL diaktifkan. Semua aksi yang mengubah stok, transaksi, pembayaran, pembelian, dan penyesuaian dijalankan dalam satu transaksi SQLite atomik.
- **Katalog**: tabel `gas` (nama unik, aktif), `ukuran_tabung` (terkait satu **Gas**; label, satuan `m3`/`kg`/`liter`, urutan, aktif; unik per gas+label), `harga` (per **Ukuran Tabung** dan tipe layanan `isi_ulang`/`tukar_tabung`/`jual_tabung`; nominal integer ≥ 0; aktif). Master yang sudah direferensikan tidak dihapus permanen, hanya dinonaktifkan. Kombinasi tanpa harga aktif tidak bisa dipilih di transaksi.
- **Master lain**: `metode_bayar` (seed Tunai, Transfer, QRIS), `kategori_biaya` (seed Bensin/Uang Jalan, Servis Kendaraan, Listrik & Utilitas, Kejadian Tak Terduga, Lain-lain), `supplier` (nama, no HP, catatan, aktif), `pelanggan` (nama, no HP, alamat, catatan, flag umum, aktif). Seed awal **Gas**: O2, CO2, Argon, Nitrogen, Armmix, C2H2, LPG. Seed idempoten.
- **Pelanggan Umum**: pelanggan bawaan hasil seed, tidak bisa dihapus atau dinonaktifkan, menjadi default formulir transaksi. Transaksi dengan **Pelanggan Umum** wajib lunas saat dibuat (tidak boleh **Piutang**).
- **Schema stok**: saldo per **Ukuran Tabung** di `stok_balance` (`ukuran_tabung_id`, `qty_isi`, `qty_kosong`), saldo awal 0 saat **Ukuran Tabung** dibuat. Semua perubahan dicatat di ledger `stok_movement` (delta isi/kosong, sumber, referensi, catatan, waktu). Sumber pergerakan: transaksi, pembelian supplier, penyesuaian.
- **Aturan efek stok**:

| Kejadian | Δ **Stok Isi** | Δ **Stok Kosong** |
| --- | --- | --- |
| **Tukar Tabung** | −qty | +qty |
| **Jual Tabung** | −qty | 0 |
| **Isi Ulang** | 0 | 0 |
| **Pembelian Supplier** — `Isi masuk` | +qty | 0 |
| **Pembelian Supplier** — `Kosong→Isi` | +qty | −qty |
| **Pembelian Supplier** — `Kosong masuk` | 0 | +qty |
| **Penyesuaian Stok** | delta_isi | delta_kosong |

- **Aturan atomik stok**: operasi yang membuat saldo negatif ditolak seluruhnya. **Tukar Tabung**/**Jual Tabung** butuh **Stok Isi** cukup; `Kosong→Isi` butuh **Stok Kosong** cukup; **Penyesuaian Stok** tidak boleh membuat saldo negatif. **Penyesuaian Stok** wajib punya alasan, catatan opsional, dan dicatat di ledger dengan sumber `penyesuaian`.
- **Schema & aturan transaksi**: `transaksi` (satu **Pelanggan**, tanggal, catatan, total) berisi satu atau lebih `transaksi_item` (**Ukuran Tabung**, tipe layanan, qty > 0, `harga_satuan` snapshot dari master **Harga**, `hpp_satuan` snapshot dari **HPP** rata-rata saat transaksi dibuat, status, waktu selesai). Total transaksi = Σ(qty × `harga_satuan`). **Isi Ulang** dibuat `diterima` lalu diselesaikan lewat aksi Selesaikan yang mengisi status `selesai` dan `selesai_at`; **Tukar Tabung** dan **Jual Tabung** langsung `selesai`. Harga dan total dikunci saat transaksi dibuat. Transaksi tersimpan tidak bisa diedit atau dihapus di MVP.
- **Schema & aturan pembayaran**: `pembayaran` (tanggal, metode bayar wajib, nominal > 0, catatan opsional, terikat satu **Transaksi**). Pembayaran bisa dicatat saat transaksi dibuat atau ditambah kemudian, termasuk saat item **Isi Ulang** masih `diterima`. Pembayaran sebagian diperbolehkan; total pembayaran tidak boleh melebihi total transaksi. Sisa (**Piutang**) transaksi = total − Σ pembayaran; status turunan `lunas` jika sisa 0, selain itu **Piutang**. Saldo **Piutang** per **Pelanggan** = Σ sisa transaksi milik pelanggan tersebut.
- **Pembelian Supplier & HPP**: mengikuti ADR-0002 — `pembelian_supplier` (tanggal, supplier wajib, metode bayar wajib dan dianggap lunas, catatan, total) berisi `pembelian_item` (**Ukuran Tabung**, mutasi `isi_masuk`/`kosong_ke_isi`/`kosong_masuk`, qty > 0, **Harga Beli** per unit ≥ 0, subtotal = qty × harga beli). Total pembelian = Σ subtotal. Efek stok mengikuti tabel di atas dalam satu transaksi atomik. Pool **HPP** `hpp_pool` per **Ukuran Tabung** menyimpan `total_qty`, `total_nilai`, `avg_cost`: item `isi_masuk` dan `kosong_ke_isi` menambah `total_qty` dan `total_nilai` (qty × **Harga Beli**), `avg_cost = total_nilai / total_qty`; item `kosong_masuk` tidak mengubah pool. Semua layanan pada **Ukuran Tabung** yang sama memakai **HPP** rata-rata yang sama. Jika belum ada pembelian, **HPP** = 0 dan UI menampilkan peringatan saat transaksi. Tidak ada **Utang Supplier**.
- **Biaya Operasional**: `biaya_operasional` (tanggal, kategori dari master, nominal > 0, catatan opsional, waktu input). Tidak dikaitkan ke transaksi atau kendaraan. Kategori nonaktif tidak bisa dipilih.
- **Definisi laporan**: periode dalam WIB; pilihan **Harian** (satu tanggal) dan **Bulanan** (satu bulan kalender); tidak ada saldo kas awal/berjalan. **Omzet** = Σ(qty × `harga_satuan`) seluruh item transaksi pada periode; **Penerimaan** = Σ nominal pembayaran pada periode; **HPP** = Σ(qty × `hpp_satuan`) seluruh item transaksi pada periode; **Biaya Operasional** = Σ nominal biaya pada periode; **Pembelian Supplier** = Σ total pembelian pada periode; **Laba Kotor** = **Omzet** − **HPP**; **Laba Bersih** = **Laba Kotor** − **Biaya Operasional**; **Arus Kas Bersih** = **Penerimaan** − **Biaya Operasional** − **Pembelian Supplier**; **Piutang** = Σ sisa transaksi belum lunas per pelanggan dan total; **Nilai Stok Isi** = Σ(**Stok Isi** × **HPP** rata-rata terbaru per **Ukuran Tabung**). Rincian laporan: omzet per tipe layanan dan per **Gas**/**Ukuran Tabung**, **HPP** per **Ukuran Tabung**, biaya per kategori, item **Isi Ulang** berstatus `diterima`, daftar **Piutang** per pelanggan, ringkasan **Stok Isi**/**Stok Kosong** dan **Nilai Stok Isi** saat ini.
- **Halaman & navigasi**: Dashboard, Transaksi (daftar/filter, form baru, detail, tambah pembayaran, selesaikan **Isi Ulang**), Stok (saldo, riwayat pergerakan, form **Penyesuaian Stok**), Pembelian (daftar/filter, form baru, detail), Pelanggan (daftar, tambah/edit, detail dengan transaksi dan sisa **Piutang**), Biaya (daftar/filter, form tambah), Laporan (tab Harian/Bulanan), Pengaturan (tab Gas & Ukuran & Harga, Metode Bayar, Kategori Biaya, Supplier, Akun **Pemilik**). Dashboard memakai ringkasan hari ini dan bulan berjalan dengan definisi yang sama seperti laporan.
- **Interaksi & tampilan**: HTML server-rendered + HTMX untuk update parsial; alur utama tetap berfungsi tanpa JavaScript berat. Mobile-first. Tema terang hangat, maksimal 3 warna utama, whitespace lega, label dan pesan dalam Bahasa Indonesia.
- **Modul internal yang dibangun**: autentikasi **Pemilik**, master katalog & referensi, stok (saldo + ledger + validasi negatif), transaksi (snapshot harga & **HPP**, efek stok, status **Isi Ulang**), pembayaran & **Piutang**, pembelian supplier & **HPP** rata-rata, biaya operasional, pelaporan & dashboard, serta lapisan route/view. Batas akses data dijaga di lapisan domain sehingga aturan atomik tidak tergantung pada view.
- **Skrip operasional**: perintah paket minimal untuk `dev`, `start`, `css:build`, `css:watch`, `db:migrate`, `db:seed`, dan `test`. Database bisa dibackup dengan menyalin file SQLite.
- **Seam pengujian**: satu seam utama di lapisan aplikasi HTTP (handler aplikasi Hono), bukan fungsi internal domain.

## Testing Decisions

- **Seam**: satu-satunya seam yang diusulkan adalah aplikasi HTTP tingkat atas (Hono app) yang dipanggil in-process tanpa membuka port. Setiap test membuat aplikasi dengan database SQLite `:memory:` yang baru, menjalankan migrasi dan seed, lalu berinteraksi lewat request HTTP (termasuk cookie sesi). Ini seam tertinggi yang tersedia karena seluruh aturan domain dapat diverifikasi lewat perilaku yang terlihat pengguna, tanpa mengikat test ke nama fungsi atau bentuk tabel internal.
- **Karakteristik test yang baik**: menguji perilaku eksternal yang dapat diamati — status respons, redirect, isi halaman (angka laporan, saldo stok, pesan validasi), dan efek pada request berikutnya (misalnya transaksi ditolak setelah stok habis, atau **Piutang** berkurang setelah pembayaran). Tidak menguji detail implementasi (struktur query, nama fungsi privat, bentuk baris tabel internal) dan tidak memakai mock untuk database.
- **Modul yang diuji lewat seam tersebut**: setup/login/logout/proteksi route; master & seed (termasuk idempotensi); **Penyesuaian Stok** dan penolakan saldo negatif; **Pelanggan Umum** dan aturan non-hapus; transaksi multi-item dan snapshot harga/**HPP**; efek stok **Tukar Tabung**/**Jual Tabung**/**Isi Ulang** dan penolakan atomik; status & penyelesaian **Isi Ulang**; pembayaran sebagian, kelebihan bayar, status `lunas`/**Piutang**, larangan piutang **Pelanggan Umum**; **Pembelian Supplier** tiga mutasi dan rata-rata **HPP** (termasuk `Kosong masuk` tidak memengaruhi **HPP**); **Biaya Operasional**; seluruh metrik dan rincian laporan harian/bulanan serta batas WIB; konsistensi angka dashboard dengan laporan; dan satu alur end-to-end utama dari setup sampai laporan.
- **Prior art**: repositori belum memiliki kode atau test; test pertama akan menetapkan pola harness — helper pembuat aplikasi dengan database `:memory:`, helper login untuk mendapatkan cookie sesi, dan helper request HTML. Test dijalankan dengan `bun test`. Fixture laporan disusun dari skenario nyata (pembelian, beberapa transaksi dengan tipe layanan campuran, pembayaran sebagian, biaya, penyesuaian) agar angka diverifikasi terhadap data yang sama yang dibuat lewat route.

## Out of Scope

- Multi-user, peran, pegawai, dan registrasi.
- Pelacakan tabung per nomor seri/barcode.
- Sewa, pinjam, atau deposit tabung.
- **Utang Supplier** dan pembayaran tempo ke supplier.
- Cetak struk thermal dan notifikasi WhatsApp.
- Multi-gudang, PPN/pajak, neraca, dan laporan akuntansi formal.
- Deploy VPS/Docker, HTTPS, dan hosting (ditunda; fokus jalan lokal).
- Edit atau hapus **Transaksi** yang sudah tersimpan; koreksi dilakukan lewat **Penyesuaian Stok** dan pembayaran tambahan.
- Reset password, verifikasi email, dan manajemen akun selain **Pemilik**.
- Pengelolaan modal terpisah per tipe layanan (lihat Further Notes).

## Further Notes

- Istilah domain mengikuti `GLOSSARY.md` konteks Toko: gunakan **Pemilik**, **Gas**, **Ukuran Tabung**, **Tabung**, **Stok Isi**, **Stok Kosong**, **Isi Ulang**, **Tukar Tabung**, **Jual Tabung**, **Pelanggan**, **Pelanggan Umum**, **Transaksi**, **Piutang**, **Metode Bayar**, **Biaya Operasional**, **Penyesuaian Stok**, **Penerimaan**, **Omzet**, **Arus Kas Bersih**, **Supplier**, **Harga Beli**, **Pembelian Supplier**, **HPP**, **Nilai Stok Isi**, **Laba Kotor**, **Laba Bersih**. Hindari sinonim yang dicantumkan di `_Avoid_`.
- Keputusan arsitektur merujuk ADR-0001 (stack ringan Bun + Hono + SQLite + HTMX + Tailwind statis) dan ADR-0002 (**Pembelian Supplier** dengan **HPP** rata-rata).
- Risiko model yang perlu ditinjau bila kebutuhan berubah: semua layanan pada **Ukuran Tabung** yang sama memakai **HPP** rata-rata yang sama. Jika modal **Isi Ulang** (gas saja) ternyata harus berbeda dari **Jual Tabung** (tabung + gas), model **HPP** perlu dipisah per tipe layanan.
- Asumsi kepemilikan: tabung yang diisi lewat **Isi Ulang** milik **Pelanggan**, sedangkan tabung milik toko keluar lewat **Tukar Tabung** dan **Jual Tabung**.
- Daftar ticket implementasi sudah tersedia di bawah direktori fitur ini dengan label triage `ready-for-agent`; ticket mengacu pada spec ini.
