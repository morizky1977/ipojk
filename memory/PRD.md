# IPOJK Kepri — Laporan Kegiatan Semester

## Original Problem Statement
Buat website laporan kegiatan per semester IPOJK Komisariat Provinsi Kepri dengan sistem login khusus tim internal pengurus.
1. Hak Akses: Hanya email yang terdaftar sebagai pengurus yang dapat login.
2. Halaman Input: Kategori Olahraga (Sewa Lapangan, Pelatih, Konsumsi, Perlengkapan) atau Kegiatan Lainnya (Keagamaan, IIPOJK, Pendidikan/Edukasi). Data: Nama Kegiatan, Tanggal, Nominal (Rupiah), upload gambar Nota, Foto Kegiatan, Absensi.
3. Dashboard: Filter Semester 1 (Jan–Jun) / Semester 2 (Jul–Des), tabel + total nominal otomatis, klik row → detail + lampiran.

## User Choices
- Auth: JWT-based custom auth
- Manajemen pengurus: Halaman admin (CRUD)
- Storage gambar: base64 di MongoDB
- Admin default: **oulanderku@gmail.com / 12345678**
- Export: Excel (.xlsx)

## Architecture
- Backend: FastAPI + Motor (MongoDB), bcrypt + PyJWT, openpyxl untuk Excel
- Frontend: React 19 + React Router v7 + Shadcn UI + Tailwind + Sonner
- Fonts: Manrope (heading) + IBM Plex Sans (body)

## Personas
- **Admin** — kelola pengurus, semua kegiatan, akses full
- **Pengurus** — input kegiatan, lihat dashboard, tidak bisa akses manajemen pengurus

## Implemented (Feb 2026 — v1)
- ✅ JWT login + `Authorization: Bearer` protected API
- ✅ Admin seed idempoten dari .env
- ✅ CRUD pengurus (admin only) dengan role & active toggle
- ✅ CRUD kegiatan dengan validasi sub_kategori vs kategori
- ✅ Auto-compute semester dari tanggal
- ✅ Upload 3 gambar base64 (Nota, Foto Kegiatan, Absensi) max 3 MB
- ✅ Dashboard: 4 summary cards, filter Semester/Tahun/Kategori
- ✅ Tabel kegiatan + detail modal + lampiran image preview
- ✅ Export Excel (openpyxl) sesuai filter
- ✅ Protected routes + adminOnly guard di frontend
- ✅ Brand logo swappable via `/app/frontend/public/logo.png`

## Testing
- 19/19 backend tests passing (see `/app/backend/tests/backend_test.py`)
- Frontend Playwright: login (wrong+benar), dashboard, input kegiatan, pengurus, logout — semua lulus
- Test credentials: `/app/memory/test_credentials.md`

## Backlog (P1)
- Upload logo IPOJK asli ke `/app/frontend/public/logo.png`
- Filter tanggal range + pencarian nama kegiatan
- Grafik komposisi anggaran (recharts sudah terinstall)
- Approval workflow: draft → submitted → approved
- Notifikasi email saat kegiatan baru

## Backlog (P2)
- Multi-tahun comparison
- Reset password flow untuk pengurus
- Audit log siapa mengedit apa
- Migrasi gambar ke object storage bila volume besar
