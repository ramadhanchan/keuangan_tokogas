CREATE TABLE pemilik (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  nama TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE gas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL UNIQUE COLLATE NOCASE,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE ukuran_tabung (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gas_id INTEGER NOT NULL REFERENCES gas(id),
  label TEXT NOT NULL,
  satuan TEXT NOT NULL CHECK (satuan IN ('m3', 'kg', 'liter')),
  urutan INTEGER NOT NULL DEFAULT 0,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (gas_id, label)
);

CREATE TABLE harga (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ukuran_tabung_id INTEGER NOT NULL REFERENCES ukuran_tabung(id),
  tipe_layanan TEXT NOT NULL CHECK (tipe_layanan IN ('isi_ulang', 'tukar_tabung', 'jual_tabung')),
  nominal INTEGER NOT NULL CHECK (nominal >= 0),
  aktif INTEGER NOT NULL DEFAULT 1,
  diubah_at TEXT NOT NULL,
  UNIQUE (ukuran_tabung_id, tipe_layanan)
);

CREATE TABLE metode_bayar (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL UNIQUE COLLATE NOCASE,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE kategori_biaya (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL UNIQUE COLLATE NOCASE,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE pelanggan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  no_hp TEXT,
  alamat TEXT,
  catatan TEXT,
  umum INTEGER NOT NULL DEFAULT 0,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX idx_pelanggan_umum ON pelanggan(umum) WHERE umum = 1;

CREATE TABLE supplier (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  no_hp TEXT,
  catatan TEXT,
  aktif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE stok_balance (
  ukuran_tabung_id INTEGER PRIMARY KEY REFERENCES ukuran_tabung(id),
  qty_isi INTEGER NOT NULL DEFAULT 0 CHECK (qty_isi >= 0),
  qty_kosong INTEGER NOT NULL DEFAULT 0 CHECK (qty_kosong >= 0)
);

CREATE TABLE stok_movement (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ukuran_tabung_id INTEGER NOT NULL REFERENCES ukuran_tabung(id),
  tanggal TEXT NOT NULL,
  delta_isi INTEGER NOT NULL DEFAULT 0,
  delta_kosong INTEGER NOT NULL DEFAULT 0,
  sumber TEXT NOT NULL CHECK (sumber IN ('transaksi', 'pembelian_supplier', 'penyesuaian')),
  referensi TEXT,
  alasan TEXT,
  catatan TEXT,
  waktu TEXT NOT NULL
);

CREATE TABLE pembelian_supplier (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tanggal TEXT NOT NULL,
  supplier_id INTEGER NOT NULL REFERENCES supplier(id),
  metode_bayar_id INTEGER NOT NULL REFERENCES metode_bayar(id),
  catatan TEXT,
  total INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE pembelian_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pembelian_id INTEGER NOT NULL REFERENCES pembelian_supplier(id),
  ukuran_tabung_id INTEGER NOT NULL REFERENCES ukuran_tabung(id),
  mutasi TEXT NOT NULL CHECK (mutasi IN ('isi_masuk', 'kosong_ke_isi', 'kosong_masuk')),
  qty INTEGER NOT NULL CHECK (qty > 0),
  harga_beli INTEGER NOT NULL CHECK (harga_beli >= 0),
  subtotal INTEGER NOT NULL
);

CREATE TABLE hpp_pool (
  ukuran_tabung_id INTEGER PRIMARY KEY REFERENCES ukuran_tabung(id),
  total_qty INTEGER NOT NULL DEFAULT 0,
  total_nilai INTEGER NOT NULL DEFAULT 0,
  avg_cost REAL NOT NULL DEFAULT 0
);

CREATE TABLE transaksi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pelanggan_id INTEGER NOT NULL REFERENCES pelanggan(id),
  tanggal TEXT NOT NULL,
  catatan TEXT,
  total INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE transaksi_item (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaksi_id INTEGER NOT NULL REFERENCES transaksi(id),
  ukuran_tabung_id INTEGER NOT NULL REFERENCES ukuran_tabung(id),
  tipe_layanan TEXT NOT NULL CHECK (tipe_layanan IN ('isi_ulang', 'tukar_tabung', 'jual_tabung')),
  qty INTEGER NOT NULL CHECK (qty > 0),
  harga_satuan INTEGER NOT NULL,
  hpp_satuan REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('diterima', 'selesai')),
  selesai_at TEXT
);

CREATE TABLE pembayaran (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaksi_id INTEGER NOT NULL REFERENCES transaksi(id),
  tanggal TEXT NOT NULL,
  metode_bayar_id INTEGER NOT NULL REFERENCES metode_bayar(id),
  nominal INTEGER NOT NULL CHECK (nominal > 0),
  catatan TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE biaya_operasional (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tanggal TEXT NOT NULL,
  kategori_biaya_id INTEGER NOT NULL REFERENCES kategori_biaya(id),
  nominal INTEGER NOT NULL CHECK (nominal > 0),
  catatan TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_movement_tanggal ON stok_movement(tanggal);
CREATE INDEX idx_movement_ukuran ON stok_movement(ukuran_tabung_id);
CREATE INDEX idx_transaksi_tanggal ON transaksi(tanggal);
CREATE INDEX idx_pembelian_tanggal ON pembelian_supplier(tanggal);
CREATE INDEX idx_biaya_tanggal ON biaya_operasional(tanggal);
CREATE INDEX idx_pembayaran_tanggal ON pembayaran(tanggal);
