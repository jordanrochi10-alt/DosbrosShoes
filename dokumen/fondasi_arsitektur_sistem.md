# 🏛️ Cetak Biru (Blueprint) Fondasi Sistem — DosbrosShoes

> **Prinsip Utama:** Sebelum mengisi perabotan (fitur baru/desain detail), struktur rumah (fondasi database, rangka API, pintu keamanan, dan dinding arsitektur) harus kokoh, kedap kebocoran, dan rapi tanpa celah.

---

## 1. Denah Struktur Arsitektur ("Pondasi & Rangka Rumah")

```mermaid
flowchart TD
    subgraph KLIEN ["1. Sisi Klien (Tampilan / Luar Rumah)"]
        UI_User["Halaman Pelanggan (index.html)\n- Katalog & Form Order\n- Rekomendasi Treatment\n- Live Tracking Status"]
        UI_Admin["Halaman Admin (admin.html)\n- Dashboard Statistik\n- Manajemen Pesanan\n- Update Live Status & QR\n- CMS & Pengaturan TnC"]
    end

    subgraph API_GATEWAY ["2. Pintu Masuk & Pengaman (Express Middleware)"]
        CORS["CORS & Body Parser"]
        AUTH["Autentikasi Session / Token Admin"]
        VAL["Validasi Format Input & Sanitasi"]
        MULTER["Upload Handler (Upload Bukti / Foto)"]
    end

    subgraph CORE_LOGIC ["3. Rangka & Tiang Utama (REST API + SSE)"]
        API_Orders["/api/orders (Transaksi & Status)"]
        API_Layanan["/api/layanan (Katalog & CRUD)"]
        API_Rekomendasi["/api/rekomendasi (Rule-Based Engine)"]
        API_Tracking["/api/tracking/:token (Live QR Tracking)"]
        SSE_Stream["/api/events (Real-Time SSE Server Push)"]
    end

    subgraph DATABASE ["4. Pondasi Tanah (SQLite3 Schema)"]
        tbl_admin[("tbl_admin")]
        tbl_layanan[("tbl_layanan")]
        orders[("orders")]
        tbl_rekomendasi_rule[("tbl_rekomendasi_rule")]
        tbl_shoe_maintenance[("tbl_shoe_maintenance")]
        tbl_tnc[("tbl_tnc")]
        reviews[("reviews")]
        site_content[("site_content")]
    end

    UI_User --> CORS
    UI_Admin --> CORS
    CORS --> AUTH
    AUTH --> VAL
    VAL --> MULTER
    MULTER --> CORE_LOGIC
    CORE_LOGIC --> DATABASE
```

---

## 2. Hasil Audit Kekuatan Interior & Titik Rentan (Celah Yang Harus Ditambal)

| Bagian Rumah | Kondisi Saat Ini | Celah / Kelemahan | Solusi Pengokohan Fondasi |
| :--- | :--- | :--- | :--- |
| **Pintu Masuk (Autentikasi Admin)** | Endpoint admin masih bisa ditembus jika seseorang tahu URL API langsung tanpa verifikasi session/token di backend | Endpoint `/api/*` untuk create/update/delete belum dikunci middleware auth | Pasang middleware verifikasi session/token di setiap rute mutasi data admin |
| **Pondasi Data (Database Schema)** | Skema tabel `orders` memiliki banyak `ALTER TABLE` manual di runtime | Potensi inkonsistensi kolom baru pada instalasi fresh | Rapikan definisi DDL `CREATE TABLE` utama agar sudah memuat seluruh kolom (`lat`, `lng`, `pickup_date`, `maps_link`) |
| **Dinding Transaksi (Validasi Input)** | Input form di sisi server belum memiliki schema validator ketat | Input kosong, nomor HP tidak valid, atau format tanggal acak bisa masuk database | Pasang validasi format standar (HP Indonesia, tanggal, enum status) sebelum query `INSERT/UPDATE` |
| **Saluran Real-Time (SSE)** | SSE sudah ada di `/api/events` namun belum memiliki mekanisme reconnection recovery | Jika koneksi internet klien putus sebentar, event tertinggal | Tambahkan event id / reconnect handling di sisi client JS |
| **Tempat Penyimpanan (Upload Folder)** | Gambar masuk ke `uploads/` tanpa batasan ekstensi file ketat | Berisiko file berbahaya terunggah selain `.jpg`, `.png`, `.webp` | Filter MIME-type tegas di konfigurasi `multer` |

---

## 3. Rencana Kerja Pengokohan Fondasi (Tahap Demi Tahap)

```mermaid
flowchart LR
    Step1["Tahap 1:\nKunci Skema DB & Relasi"] --> Step2["Tahap 2:\nPasang Pengaman & Validasi API"]
    Step2 --> Step3["Tahap 3:\nStandarisasi Format Response & Error Handling"]
    Step3 --> Step4["Tahap 4:\nSinkronisasi Arsitektur Klien (Public Assets)"]
    Step4 --> Step5["Tahap 5:\nUji Ketahanan (Sanity & Integrity Test)"]
```

1. **Tahap 1: Skema Database Bersih (DDL Solid)**
   * Menyatukan skema tabel di `db.js` tanpa tambal-sulam `ALTER TABLE`.
   * Menambahkan *index* pada kolom pencarian cepat (`tracking_token`, `phone`, `status`).
2. **Tahap 2: Pengaman & Validasi API (Security & Sanitization)**
   * Filter multer: hanya perbolehkan file gambar (`image/jpeg`, `image/png`, `image/webp`).
   * Validasi payload pesanan (nama, nomor HP, jenis layanan, pilihan kurir).
3. **Tahap 3: Error Handling Terpusat**
   * Format respon API seragam: `{ success: true, data: ... }` atau `{ success: false, error: ... }`.
   * Mencegah server mati (*unhandled exception*) saat terjadi kesalahan query atau input rusak.
4. **Tahap 4: Sinkronisasi Arsitektur Klien**
   * Memastikan `script.js` dan `admin.js` memanggil API dengan penanganan error anggun (*graceful UI alert/toast*).
5. **Tahap 5: Uji Integritas Fondasi**
   * Menjalankan simulasi transaksi dari A-Z untuk memastikan tidak ada query gagal atau status macet.
