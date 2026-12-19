# 02: Katalog Gas dan Ukuran Tabung

**What to build:** **Pemilik** bisa mengelola katalog **Gas** dan **Ukuran Tabung** lewat halaman **Pengaturan**, termasuk tujuh **Gas** hasil seed. Data yang sudah dipakai tidak dihapus, hanya dinonaktifkan.

**Blocked by:** 01 (Fondasi aplikasi, setup dan login Pemilik)

**Status:** ready-for-agent

- [x] Tujuh **Gas** (O2, CO2, Argon, Nitrogen, Armmix, C2H2, LPG) ter-seed secara idempoten.
- [x] **Pemilik** dapat menambah dan mengubah **Gas**; nama unik, duplikasi ditolak dengan pesan Bahasa Indonesia.
- [x] **Pemilik** dapat menonaktifkan **Gas**; gas nonaktif tidak muncul sebagai pilihan pada formulir baru tetapi riwayatnya tetap ada.
- [x] **Pemilik** dapat menambah dan mengubah **Ukuran Tabung** per **Gas** dengan label, satuan (`m3`, `kg`, `liter`), urutan, dan status aktif.
- [x] Kombinasi label yang sama pada **Gas** yang sama ditolak; ukuran nonaktif tidak bisa dipilih di formulir baru.
- [x] Data master yang sudah direferensikan tidak bisa dihapus permanen.
- [x] Seluruh perilaku diverifikasi lewat test pada seam HTTP aplikasi.
