# Stack ringan: Bun + Hono + SQLite + HTMX + Tailwind

Untuk toko dengan satu pengguna (**Pemilik**) yang jalan lokal dulu, aplikasi memakai Bun + Hono + `bun:sqlite` (SQL langsung, tanpa ORM) + HTMX + Tailwind yang di-compile statis (bukan CDN). Tujuannya satu proses, hemat RAM, tanpa toolchain frontend berat, dan tetap bisa di-deploy nanti tanpa rewrite. Deploy ke VPS ditunda sampai MVP lokal berjalan.

## Considered Options

- **Go + SQLite (single binary)**: sangat ringan, tetapi menambah bahasa baru untuk dipelajari.
- **PHP + SQLite**: mudah di shared hosting, tetapi kurang cocok dengan tooling Bun yang sudah dipakai.
- **SPA React/Vue**: lebih familiar, tetapi menambah build dan JS bundle yang tidak perlu untuk aplikasi satu pengguna.
- **Tailwind CDN**: lebih cepat dipasang, tetapi butuh internet dan kurang cocok untuk pemakaian lokal; karena itu Tailwind di-compile statis.
