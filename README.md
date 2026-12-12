# 🧼 DosbrosShoes — Sistem Manajemen Laundry Sepatu

Sistem Informasi Manajemen Laundry Sepatu Berbasis Web  
Node.js (Express.js), SQLite3, dan Vanilla JavaScript (Modular Architecture).

---

## 📂 Struktur Direktori Proyek

```text
SKRIPSI/
├── 📁 aplikasi/                # Source code sistem aplikasi web
│   ├── 📁 database/            # File database SQLite (dosbros.sqlite)
│   ├── 📁 public/              # File frontend publik (Client-side)
│   │   ├── 📁 assets/images/   # Logo dan gambar aset tampilan
│   │   ├── 📁 css/             # Stylesheet (style.css, admin.css)
│   │   ├── 📁 js/              # Script client-side (script.js, admin.js)
│   │   ├── index.html          # Antarmuka utama pemesanan (Pelanggan)
│   │   └── admin.html          # Dashboard administrasi sistem (Admin)
│   ├── 📁 uploads/             # Direktori penyimpanan unggahan bukti & foto sepatu
│   ├── db.js                   # Konfigurasi & skema inisialisasi database SQLite
│   ├── server.js               # Web server backend Express.js & REST API
│   ├── package.json            # Daftar dependensi modul Node.js
│   └── package-lock.json       # Kunci versi dependensi
│
├── 📁 dokumen/                 # Dokumen penelitian, bab naskah, & UML
│   ├── bab.html                # Naskah proposal/skripsi
│   └── UML_Proposal_Dosbros.md # Diagram perancangan sistem (Use Case, Activity, Class, Sequence)
│
├── 📁 tools/                   # Skrip utilitas & otomatisasi
│   ├── BUKA_DOSBROS.bat        # Skrip otomatis: jalankan server & langsung buka browser
│   ├── start_server.bat        # Skrip manual untuk menjalankan server
│   ├── server_hidden.vbs       # Skrip menjalankan server secara background (tanpa popup jendela hitam)
│   └── extract.py              # Utilitas parsing naskah dokumen
│
└── README.md                   # Dokumentasi ringkas proyek
```

---

## 🚀 Cara Menjalankan Aplikasi

### Cara 1: Sekali Klik (Rekomendasi Demo Sidang)
* Buka folder `tools/` lalu **klik 2x file `BUKA_DOSBROS.bat`**.
* Server akan aktif otomatis di latar belakang dan browser akan langsung membuka tab pelanggan dan admin.

### Cara 2: Manual via Terminal
```bash
cd C:\KULIAH\SKRIPSI\aplikasi
npm install
node server.js
```
Akses melalui peramban web:
* **Halaman Pelanggan:** [http://localhost:3000](http://localhost:3000)
* **Halaman Dashboard Admin:** [http://localhost:3000/admin.html](http://localhost:3000/admin.html)

---

## 🔑 Kredensial Login Admin Default
* **Username:** `admin`
* **Password:** `dosbros2024`
