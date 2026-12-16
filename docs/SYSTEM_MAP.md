# System Map — DosbrosShoes

Dokumen ini memetakan seluruh arsitektur folder, struktur basis data (ERD), dan peta alur fitur utama aplikasi **DosbrosShoes** (`Node.js + Express.js + SQLite3 + Vanilla HTML/CSS/JS`).

---

## 0. Ringkasan Struktur Folder Proyek

```text
C:\KULIAH\SKRIPSI\
├── aplikasi/                         # Aplikasi utama (Backend + Frontend + Database)
│   ├── server.js                     # Entry point Express.js (REST API, SSE, Multer, Port 3000)
│   ├── db.js                         # Inisialisasi schema SQLite3 (WAL mode), index, & seed data
│   ├── security.js                   # Rate limiter (120 req/menit), security headers, sanitasi XSS
│   ├── backup.js                     # Snapshot backup otomatis SQLite (rotasi maks. 10 arsip)
│   ├── package.json                  # Manifest dependensi Node.js
│   ├── database/
│   │   ├── dosbros.sqlite            # File database aktif SQLite3
│   │   └── backups/                  # Folder arsip backup otomatis (.sqlite)
│   ├── uploads/                      # Folder penyimpanan file gambar hasil upload CMS
│   └── public/                       # Aset frontend statis yang dilayani Express
│       ├── index.html                # Halaman utama pelanggan (Landing, Pricelist, Order, Tracking)
│       ├── admin.html                # Halaman dashboard admin (Login, Pesanan, CMS, Rules, Stats)
│       ├── css/
│       │   ├── style.css             # Styling halaman pelanggan (responsif mobile & desktop)
│       │   └── admin.css             # Styling dashboard admin
│       ├── js/
│       │   ├── script.js             # Logika interaktif pelanggan (Draft, Map, Tracking, Review)
│       │   └── admin.js              # Logika dashboard admin (SSE real-time, CRUD, WA Invoice)
│       └── assets/images/            # Aset gambar statis (logo, hero, before/after)
├── docs/                             # Memori kerja tim engineering (SYSTEM_MAP, BLUEPRINT, dll.)
├── dokumen/                          # Dokumen akademik skripsi (UML, Kamus Data, Proposal)
├── tools/                            # Skrip utilitas Windows (start_server, BUKA_DOSBROS, Tunnel)
├── .gitignore                        # Aturan pengecualian Git
└── README.md                         # Panduan ringkas proyek
```

---

## 1. Entity Relationship Diagram (ERD)

Seluruh tabel didefinisikan secara terpusat di [db.js](file:///C:/KULIAH/SKRIPSI/aplikasi/db.js) dan disimpan di `aplikasi/database/dosbros.sqlite` dengan mode `WAL` (`PRAGMA journal_mode = WAL`) serta indeks pada `orders(tracking_token)`, `orders(phone)`, dan `orders(status)`.

> **Catatan Relasi:** Pada implementasi SQLite saat ini, seluruh relasi antar tabel bersifat **relasi logis (application-level)** yang dijaga oleh logika backend di `server.js`, belum menggunakan constraint `FOREIGN KEY` fisik di level DDL.

```mermaid
erDiagram
    tbl_admin {
        INTEGER id_admin PK "AUTOINCREMENT"
        TEXT username UK "NOT NULL"
        TEXT password "NOT NULL"
        TEXT nama_admin "NOT NULL"
        TEXT created_at "DEFAULT localtime"
    }

    tbl_layanan {
        INTEGER id_layanan PK "AUTOINCREMENT"
        TEXT nama_layanan "NOT NULL"
        INTEGER harga "DEFAULT 0"
        TEXT kategori "SEPATU / PAKET / EXPRESS / ITEM LAINNYA"
        TEXT estimasi "DEFAULT 1-3 Hari"
        TEXT deskripsi "DEFAULT kosong"
        INTEGER aktif "1 aktif, 0 nonaktif"
        TEXT created_at "DEFAULT localtime"
    }

    orders {
        TEXT id PK "ID pesanan unik"
        INTEGER timestamp "NOT NULL"
        TEXT dateStr "Tanggal tampil"
        TEXT name "NOT NULL"
        TEXT email "DEFAULT kosong"
        TEXT phone "NOT NULL (INDEXED)"
        TEXT service "Nama paket layanan"
        TEXT address "Alamat lengkap penjemputan"
        TEXT courier "DEFAULT Self Pickup"
        INTEGER shipping_cost "DEFAULT 0"
        TEXT midtrans_order_id "Opsional gateway pembayaran"
        TEXT payment_type "DEFAULT Manual"
        TEXT payment_status "DEFAULT UNPAID"
        TEXT tracking_token "Kode pelacakan (INDEXED)"
        TEXT bahan_sepatu "DEFAULT Canvas"
        TEXT status "PENDING / PROCESS / DONE (INDEXED)"
        TEXT notes "Catatan admin"
        REAL lat "Koordinat latitude GPS"
        REAL lng "Koordinat longitude GPS"
        TEXT maps_link "Tautan Google Maps"
        TEXT pickup_date "Opsional"
        TEXT created_at "DEFAULT localtime"
    }

    order_drafts {
        TEXT draft_key PK "Kunci sesi browser pelanggan"
        TEXT name "Nama sementara"
        TEXT email "Email sementara"
        TEXT phone "No WA sementara"
        TEXT service "Paket layanan terpilih"
        TEXT bahan_sepatu "DEFAULT Canvas"
        TEXT address_area "Area hasil reverse geocoding"
        TEXT address_detail "Detail alamat manual"
        REAL lat "Koordinat latitude"
        REAL lng "Koordinat longitude"
        TEXT maps_link "Tautan Google Maps"
        TEXT updated_at "DEFAULT localtime"
    }

    tbl_shoe_maintenance {
        INTEGER id PK "AUTOINCREMENT"
        TEXT order_id FK "Referensi logis ke orders.id"
        TEXT customer_name "NOT NULL"
        TEXT customer_phone "NOT NULL"
        TEXT bahan_sepatu "DEFAULT Canvas"
        TEXT treatment_done "Layanan yang selesai"
        TEXT tanggal_selesai "Tanggal order DONE"
        TEXT next_reminder_date "Jadwal pengingat berikutnya"
        INTEGER interval_hari "DEFAULT 28"
        INTEGER is_reminded "0 belum, 1 sudah"
        TEXT notes "Catatan perawatan"
        TEXT created_at "DEFAULT localtime"
    }

    tbl_rekomendasi_rule {
        INTEGER id_rule PK "AUTOINCREMENT"
        TEXT bahan_sepatu "Canvas / Suede / Leather / Mesh"
        TEXT tingkat_noda "Ringan / Bandel / Yellowing"
        TEXT layanan_saran "Nama layanan yang disarankan"
        TEXT deskripsi "Penjelasan treatment"
        INTEGER estimasi_harga "DEFAULT 50000"
        TEXT created_at "DEFAULT localtime"
    }

    reviews {
        TEXT id PK "ID ulasan unik"
        INTEGER timestamp "NOT NULL"
        TEXT name "Nama pengulas"
        TEXT text "Isi testimoni"
        INTEGER rating "DEFAULT 5"
        TEXT status "DEFAULT APPROVED"
        TEXT created_at "DEFAULT localtime"
    }

    site_content {
        TEXT key PK "Kunci konten CMS"
        TEXT value "Nilai teks atau path gambar"
        TEXT updated_at "DEFAULT localtime"
    }

    tbl_tnc {
        INTEGER id_tnc PK "AUTOINCREMENT"
        INTEGER max_hari "DEFAULT 14"
        INTEGER denda_per_hari "DEFAULT 5000"
        TEXT klausul "Teks syarat dan ketentuan"
        TEXT updated_at "DEFAULT localtime"
    }

    tbl_layanan ||--o{ orders : "dipilih pada (service)"
    order_drafts |o..o| orders : "dikonversi menjadi pesanan"
    orders ||--o{ tbl_shoe_maintenance : "memicu jadwal perawatan (order_id)"
    tbl_layanan |o..o{ tbl_rekomendasi_rule : "disarankan oleh (layanan_saran)"
    tbl_admin ||--o{ orders : "mengelola status dan approval"
    tbl_admin ||--o{ tbl_layanan : "mengelola katalog"
    tbl_admin ||--o{ tbl_rekomendasi_rule : "mengelola aturan"
    tbl_admin ||--o{ site_content : "mengubah konten CMS"
    tbl_admin ||--o{ reviews : "memoderasi ulasan"
    tbl_admin ||--o{ tbl_tnc : "memperbarui TnC"
```

---

## 2. Peta Alur Fitur Utama & File Penanganannya

### A. Diagram Alur Arsitektur & Fitur Utama

```mermaid
flowchart LR
    subgraph Client["Sisi Pelanggan (aplikasi/public/index.html + script.js)"]
        C1["Katalog Layanan & Pricelist"]
        C2["Formulir Pemesanan + GPS Map + Auto-Save Draft"]
        C3["Wizard Rekomendasi Treatment"]
        C4["Pelacakan Pesanan & Riwayat Pelanggan"]
        C5["Estimator Ongkir & Form Ulasan"]
    end

    subgraph Admin["Sisi Admin (aplikasi/public/admin.html + admin.js)"]
        A1["Login Admin"]
        A2["Manajemen Pesanan & WA Invoice"]
        A3["Kelola Katalog, Rules & TnC"]
        A4["CMS Konten & Upload Gambar"]
        A5["Statistik & Panel Maintenance Reminder"]
    end

    subgraph Server["Backend Express.js (aplikasi/server.js)"]
        MW["Middleware Keamanan (security.js)"]
        API["REST API Endpoints (/api/*)"]
        SSE["Real-Time Event Stream (/api/events)"]
        BK["Auto Backup Service (backup.js)"]
    end

    subgraph Storage["Penyimpanan Data"]
        DB["SQLite3 (db.js -> dosbros.sqlite)"]
        UP["Folder Uploads (aplikasi/uploads/)"]
        BA["Arsip Backup (database/backups/)"]
    end

    C1 --> MW
    C2 --> MW
    C3 --> MW
    C4 --> MW
    C5 --> MW
    A1 --> MW
    A2 --> MW
    A3 --> MW
    A4 --> MW
    A5 --> MW

    MW --> API
    API --> DB
    API --> UP
    API --> SSE
    API --> BK
    SSE -. "Push Update Real-Time" .-> Admin
    BK --> BA
```

### B. Tabel Pemetaan Fitur ke File, Endpoint, dan Tabel Database

| No | Fitur Utama | File Frontend | File Backend & Endpoint API | Tabel Database | Ringkasan Alur Kerja |
|---|---|---|---|---|---|
| 1 | **Pemesanan Online & Auto-Save Draft** | [index.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/index.html), [style.css](file:///C:/KULIAH/SKRIPSI/aplikasi/public/css/style.css), [script.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/script.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`GET/POST/DELETE /api/order-draft`, `POST /api/orders`) | `order_drafts`, `orders`, `tbl_layanan` | Pelanggan memilih layanan dari pricelist (auto-select paket) atau tombol pesan, mengisi nama, email, WA tervalidasi, bahan sepatu, dan lokasi lewat peta Leaflet/GPS. Input tersimpan otomatis ke `localStorage` & `order_drafts`. Saat submit, draft dihapus, data masuk ke `orders`, memicu SSE ke admin & backup snapshot, lalu muncul popup konfirmasi 7 detik. |
| 2 | **Pelacakan Pesanan & Riwayat Pelanggan** | [index.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/index.html), [script.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/script.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`GET /api/tracking/:token`, `GET /api/maintenance/customer/:phone`) | `orders`, `tbl_shoe_maintenance`, `tbl_tnc` | Pelanggan melacak status pesanan (`PENDING` / `PROCESS` / `DONE`) menggunakan `tracking_token` atau membuka tab Riwayat Pemesanan (tersimpan di `localStorage` dan disinkronkan real-time ke server), lengkap dengan Digital Care Card sesuai bahan sepatu. |
| 3 | **Wizard Rekomendasi Treatment (Rule-Based)** | [index.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/index.html), [script.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/script.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`POST /api/recommendation`) | `tbl_rekomendasi_rule` | Pelanggan memilih bahan sepatu (`Canvas`, `Suede`, `Leather`, `Mesh`) dan tingkat noda (`Ringan`, `Bandel`, `Yellowing`). Server mencocokkan aturan di `tbl_rekomendasi_rule` dan mengembalikan rekomendasi layanan + estimasi harga. |
| 4 | **Estimator Ongkir & Cakupan Area** | [index.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/index.html), [script.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/script.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`POST /api/shipping/cost`) | *(Logika aturan bisnis di server.js)* | Pelanggan memilih kota tujuan (autocomplete daftar kota Indonesia). Sistem menghitung apakah masuk zona gratis jemput/antar atau menggunakan estimasi tarif ekspedisi. |
| 5 | **Ulasan & Testimoni Pelanggan** | [index.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/index.html), [script.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/script.js), [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`GET/POST /api/reviews`, `DELETE /api/reviews/:id`) | `reviews` | Pelanggan mengirim rating & ulasan di halaman depan. Admin dapat memantau dan menghapus ulasan yang tidak sesuai dari dashboard. |
| 6 | **Autentikasi & Dashboard Admin Real-Time (SSE)** | [admin.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/admin.html), [admin.css](file:///C:/KULIAH/SKRIPSI/aplikasi/public/css/admin.css), [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`POST /api/auth/login`, `GET /api/events`, `GET /api/stats`) | `tbl_admin`, `orders`, `reviews`, `tbl_shoe_maintenance` | Admin masuk dengan kredensial `tbl_admin`. Dashboard terhubung ke Server-Sent Events (`/api/events`) sehingga pesanan baru langsung muncul beserta bunyi notifikasi tanpa refresh halaman. |
| 7 | **Manajemen Pesanan, Pembayaran & WA Invoice** | [admin.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/admin.html), [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`GET/PUT/DELETE /api/orders`, `PUT /api/orders/:id/status`, `POST /api/payment/*`) | `orders`, `tbl_shoe_maintenance` | Admin memperbarui status pengerjaan, status pembayaran, catatan, dan mengirim invoice otomatis via tautan WhatsApp. Saat status diubah menjadi `DONE`, sistem otomatis membuat jadwal pengingat perawatan di `tbl_shoe_maintenance`. |
| 8 | **Predictive Maintenance Reminder** | [admin.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/admin.html), [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`GET /api/maintenance`, `GET /api/maintenance/due`, `PUT /api/maintenance/:id/remind`) | `tbl_shoe_maintenance` | Menampilkan daftar pelanggan yang jatuh tempo cuci ulang berdasarkan `interval_hari` material sepatu, lalu menandai pelanggan yang sudah diingatkan (`is_reminded = 1`). |
| 9 | **CMS Konten, Katalog Layanan, Rules & TnC** | [admin.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/admin.html), [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js) | [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (`/api/layanan`, `/api/content`, `/api/upload`, `/api/recommendation/rules`, `/api/tnc`) | `tbl_layanan`, `site_content`, `tbl_rekomendasi_rule`, `tbl_tnc` | Admin mengubah harga/layanan, teks halaman depan, syarat & ketentuan, aturan rekomendasi, serta mengunggah gambar (validasi image-only via Multer ke `aplikasi/uploads/`). |
| 10 | **Keamanan, Proteksi Overload & Backup Otomatis** | *(Berjalan transparan di server)* | [security.js](file:///C:/KULIAH/SKRIPSI/aplikasi/security.js), [backup.js](file:///C:/KULIAH/SKRIPSI/aplikasi/backup.js), [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) | `dosbros.sqlite` -> `database/backups/` | Rate limiter membatasi permintaan per IP, header keamanan melindungi dari XSS/Clickjacking, dan `backup.js` menyalin snapshot database saat server start, tiap 30 menit, serta tiap transaksi baru (rotasi maks. 10 file). |

---

## 3. Catatan Teknis Penting (Hasil Observasi Kode)

1. **Sinkronisasi Nama Layanan pada Rules vs Katalog:** Pada [db.js](file:///C:/KULIAH/SKRIPSI/aplikasi/db.js), katalog `tbl_layanan` menggunakan 11 nama layanan resmi (`DEEPCLEAN`, `REPAINT`, `REPAIR`, dll.), sedangkan seed `tbl_rekomendasi_rule` masih memakai nama layanan versi lama (`Fast Cleaning`, `Deep Cleaning`, `Special Suede Treatment`, `Unyellowing + Treatment`). Ini perlu diselaraskan nanti agar tombol pesan dari hasil rekomendasi 100% cocok dengan katalog resmi.
2. **Keamanan Password Admin & Proteksi Endpoint Admin:** Saat ini password di `tbl_admin` masih disimpan dalam teks biasa (`dosbros2024`) dan endpoint manajemen admin (`/api/orders`, `/api/layanan`, `/api/content`, dll.) belum memakai token sesi/JWT middleware di sisi server. Ini menjadi kandidat utama untuk diaudit sebelum hosting publik.
