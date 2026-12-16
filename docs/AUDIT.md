# Laporan Audit Keamanan & Kualitas Kode (QA & Security Audit) — DosbrosShoes

**Tanggal Audit:** 16 Desember 2026  
**Auditor:** Senior QA & Security Auditor (`@auditor`)  
**Cakupan Audit:** Backend (`aplikasi/server.js`, `aplikasi/db.js`, `aplikasi/security.js`, `aplikasi/backup.js`) dan Dashboard Admin (`aplikasi/public/admin.html`, `aplikasi/public/js/admin.js`).  
**Status:** Read-only audit (belum ada kode aplikasi yang diubah).

---

## Ringkasan Eksekutif

| Tingkat Risiko | Jumlah Temuan | Fokus Utama |
|---|---:|---|
| **[CRITICAL]** | 4 | Endpoint admin tanpa autentikasi server, kebocoran file database & kode sumber via static root, password plaintext, dan celah Stored XSS di dashboard admin. |
| **[HIGH]** | 4 | Bug tombol nonaktifkan layanan yang merusak data, webhook Midtrans tanpa verifikasi signature, risiko backup SQLite korup pada mode WAL, dan kebocoran data pada pencarian nomor HP. |
| **[MEDIUM]** | 5 | Ketidaksinkronan kategori & nama layanan, bug UI/toast palsu di admin, filter `is_reminded` tidak aktif, konfigurasi CORS/body limit terlalu longgar, serta absennya validasi panjang input di backend. |
| **[LOW]** | 4 | Format tanggal `DD/MM/YYYY` salah urut di SQL, kebocoran pesan error SQLite, absennya paginasi pesanan, dan konsistensi modal konfirmasi admin. |

---

## Temuan `[CRITICAL]` (Wajib Diperbaiki Sebelum Hosting Publik / Sidang)

### 1. `[CRITICAL]` Seluruh Endpoint Admin Terbuka Tanpa Autentikasi Server (OWASP A01: Broken Access Control)
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L65-L81) (`GET /api/events`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L123-L157) (`POST/PUT/DELETE /api/layanan`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L164-L169) (`GET /api/orders`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L286-L356) (`PUT/DELETE /api/orders/:id`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L382-L430) (`DELETE /api/reviews/:id`, `POST /api/content`, `POST /api/upload`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L500-L536) (`POST/PUT/DELETE /api/recommendation/rules`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L755-L821) (`PUT /api/tnc`, `GET /api/maintenance*`, `PUT /api/maintenance/:id/remind`)
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L899-L907) (pengecekan login hanya mengandalkan `localStorage.getItem('admin_session')` di sisi browser).
- **Penjelasan & Dampak (Bahasa Awam):**  
  Gembok login admin saat ini hanya ada di tampilan browser, bukan di server. Siapa saja yang tahu alamat website kamu bisa langsung memanggil alamat API admin untuk melihat seluruh data pribadi pelanggan (nama, email, nomor WA, alamat, titik GPS), menghapus pesanan, mengubah harga layanan, atau mengganti isi halaman utama tanpa perlu login.
- **Rekomendasi Perbaikan:**  
  Terapkan autentikasi berbasis token sesi/JWT (`HttpOnly` cookie atau `Authorization: Bearer <token>`) dan pasang middleware `requireAdminAuth` pada seluruh endpoint manajemen admin.

### 2. `[CRITICAL]` Kebocoran Database & Kode Sumber Backend via `express.static(__dirname)` (OWASP A01 / A05)
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L59) (`app.use(express.static(__dirname));`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Baris ini membuka seluruh isi folder `aplikasi/` agar bisa diakses langsung oleh publik lewat browser. Artinya, orang luar bisa langsung mengunduh file database utama (`database/dosbros.sqlite`), seluruh arsip backup (`database/backups/*.sqlite`), dan seluruh kode backend (`server.js`, `db.js`, `security.js`). Karena password admin tersimpan di database, ini menyebabkan kebocoran total.
- **Rekomendasi Perbaikan:**  
  **Hapus baris 59** (`app.use(express.static(__dirname));`). Cukup sajikan folder `public/` (baris 58) dan `/uploads` (baris 60).

### 3. `[CRITICAL]` Password Admin Disimpan dalam Teks Biasa (Plaintext) & Kredensial Default Mudah Ditebak (OWASP A02 / A07)
- **Lokasi File & Baris:**
  - [db.js](file:///C:/KULIAH/SKRIPSI/aplikasi/db.js#L151-L152) (`VALUES ('admin', 'dosbros2024', 'Administrator Dosbros')`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L99) (`SELECT * FROM tbl_admin WHERE username = ? AND password = ?`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Password admin disimpan mentah tanpa acakan kriptografi (hashing). Jika database dilihat orang lain atau diinspeksi saat sidang, password langsung terbaca jelas.
- **Rekomendasi Perbaikan:**  
  Gunakan hashing password (`bcryptjs` atau bawaan Node.js `crypto.scryptSync` + salt acak) saat menyimpan dan memverifikasi password, serta pindahkan kredensial awal ke file `.env` (bukan ditulis permanen di kode).

### 4. `[CRITICAL]` Celah Stored Cross-Site Scripting (XSS) di Dashboard Admin (OWASP A03)
- **Lokasi File & Baris:**
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L214-L252) (render `order.name`, `order.phone`, `order.service`, `order.address`, `order.notes`, `order.maps_link` via `innerHTML`)
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L354-L360) (render `rev.name`, `rev.text` via `innerHTML`)
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L400-L418), [L648-L661](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L648-L661), [L792-L807](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L792-L807) (render tabel layanan, rules, dan maintenance via `innerHTML` serta penyisipan string langsung ke atribut `onclick="..."`).
  - [security.js](file:///C:/KULIAH/SKRIPSI/aplikasi/security.js#L59-L67) (fungsi `sanitizeString()` sudah dibuat tetapi **tidak pernah dipanggil** di `server.js`).
- **Penjelasan & Dampak (Bahasa Awam):**  
  Karena data yang diketik pelanggan (seperti alamat, catatan, atau ulasan) ditempel langsung sebagai HTML mentah di dashboard admin, pihak tak bertanggung jawab dapat menyelipkan kode skrip pada form pemesanan/ulasan yang otomatis tereksekusi saat admin membuka dashboard.
- **Rekomendasi Perbaikan:**  
  Buat fungsi helper `escapeHtml()` di `admin.js` (atau gunakan `textContent` / DOM builder alih-alih `innerHTML`), hindari menyisipkan data dinamis ke atribut `onclick="..."` (gunakan `data-*` attribute + event listener), validasi `maps_link` hanya boleh berawalan `https://`, dan aktifkan sanitasi input di `server.js`.

---

## Temuan `[HIGH]` (Bug Fungsional Berat & Celah Keamanan Tinggi)

### 5. `[HIGH]` Bug Logika: Tombol "Nonaktifkan / Aktifkan Layanan" Gagal / Merusak Data Layanan
- **Lokasi File & Baris:**
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L476-L487) (`toggleLayananStatus` mengirim `PUT /api/layanan/:id` hanya dengan `{ aktif: newAktif }`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L138-L148) (`PUT /api/layanan/:id` menimpa seluruh kolom `nama_layanan`, `harga`, `kategori`, `estimasi`, `deskripsi`, `aktif`).
- **Penjelasan & Dampak (Bahasa Awam):**  
  Saat admin klik tombol "Nonaktifkan" di Katalog Layanan, browser hanya mengirim status `aktif`, tetapi server mencoba menimpa semua kolom lain dengan nilai kosong (`undefined`). Akibatnya database menolak update (`NOT NULL constraint failed`), namun dashboard tetap memunculkan notifikasi hijau seolah-olah berhasil.
- **Rekomendasi Perbaikan:**  
  Buat endpoint khusus `PATCH /api/layanan/:id/status` (atau gunakan `COALESCE(?, nama_layanan)` pada query `PUT`), dan pastikan frontend memeriksa `if (!r.ok)` sebelum menampilkan toast sukses.

### 6. `[HIGH]` Webhook Pembayaran Midtrans Tidak Memverifikasi Signature (OWASP A08)
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L634-L655) (`POST /api/payment/notification`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Siapa saja dapat mengirim data palsu ke endpoint notifikasi pembayaran dengan status `settlement`, dan server akan langsung mengubah status pesanan mereka menjadi `PAID` (Lunas) dan `PROCESS` tanpa mengecek apakah pesan itu benar-benar dikirim oleh Midtrans.
- **Rekomendasi Perbaikan:**  
  Validasi `signature_key` menggunakan SHA-512 (`order_id + status_code + gross_amount + SERVER_KEY`) sebelum mengubah status pembayaran di database.

### 7. `[HIGH]` Backup SQLite Menggunakan `fs.copyFile` Saat Mode WAL Aktif Berisiko Korup
- **Lokasi File & Baris:**
  - [db.js](file:///C:/KULIAH/SKRIPSI/aplikasi/db.js#L19) (`PRAGMA journal_mode = WAL`)
  - [backup.js](file:///C:/KULIAH/SKRIPSI/aplikasi/backup.js#L35) (`fs.copyFile(dbFile, targetPath, ...)`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Pada mode WAL, data pesanan terbaru sering masih berada di file sementara `dosbros.sqlite-wal` sebelum digabung ke `dosbros.sqlite`. Menyalin file `.sqlite` secara langsung saat transaksi berlangsung bisa membuat file backup kehilangan transaksi terakhir atau rusak saat hendak dipulihkan.
- **Rekomendasi Perbaikan:**  
  Gunakan perintah SQLite aman `VACUUM INTO '<path_backup>'` (atau jalankan `PRAGMA wal_checkpoint(TRUNCATE)` terlebih dahulu) agar hasil snapshot backup 100% utuh dan konsisten.

### 8. `[HIGH]` Pencarian Riwayat Maintenance dengan `LIKE '%phone%'` Membocorkan Data Pelanggan Lain
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L805-L813) (`GET /api/maintenance/customer/:phone`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Karena pencarian memakai `%${phone}%` tanpa batas panjang minimum, jika ada orang memasukkan angka singkat seperti `08`, server akan mengembalikan daftar nama, nomor HP, dan riwayat perawatan seluruh pelanggan di database.
- **Rekomendasi Perbaikan:**  
  Wajibkan nomor HP penuh yang sudah dinormalisasi (minimal 10 digit) dan gunakan pencocokan eksak (`=`) bukan `LIKE '%...%'`.

---

## Temuan `[MEDIUM]` (Bug Logika, Validasi & Performa)

### 9. `[MEDIUM]` Kategori Layanan di Form Admin Tidak Cocok dengan Database Resmi
- **Lokasi File & Baris:**
  - [db.js](file:///C:/KULIAH/SKRIPSI/aplikasi/db.js#L162-L174) (kategori resmi: `SEPATU`, `PAKET`, `EXPRESS`, `ITEM LAINNYA`)
  - [admin.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/admin.html#L207-L212) (dropdown admin masih berisi: `Cuci`, `Express`, `Repaint`, `Repair`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Saat admin mengedit salah satu dari 11 layanan resmi, pilihan kategori di form edit menjadi kosong/tidak sesuai. Jika disimpan, kategori layanan akan berubah dan tidak lagi sinkron dengan pengelompokan pricelist.
- **Rekomendasi Perbaikan:**  
  Samakan daftar `<option>` di `admin.html` dengan 4 kategori resmi (`SEPATU`, `PAKET`, `EXPRESS`, `ITEM LAINNYA`).

### 10. `[MEDIUM]` Nama Layanan pada Aturan Rekomendasi Tidak Sinkron dengan 11 Layanan Resmi
- **Lokasi File & Baris:**
  - [db.js](file:///C:/KULIAH/SKRIPSI/aplikasi/db.js#L186-L199) dan [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L482)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Aturan rekomendasi masih menyarankan nama layanan versi lama (`Fast Cleaning`, `Deep Cleaning`, `Special Suede Treatment`, `Unyellowing + Treatment`), padahal pricelist resmi memakai `DEEPCLEAN`, `REPAINT`, `REPAIR`, dll.
- **Rekomendasi Perbaikan:**  
  Selaraskan `layanan_saran` di `tbl_rekomendasi_rule` dengan nama layanan resmi di `tbl_layanan`.

### 11. `[MEDIUM]` Kumpulan Bug UI & Logika di Dashboard Admin
- **Lokasi File & Baris:**
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L466-L486), [L597-L608](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L597-L608), [L709-L716](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L709-L716), [L860-L871](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L860-L871): Tidak mengecek `r.ok` pada respon `fetch()`, sehingga error dari server tetap memunculkan pesan "berhasil".
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L787-L802): `GET /api/maintenance/due` tidak memfilter `WHERE is_reminded = 0`, sehingga pelanggan yang sudah diingatkan tetap muncul di daftar jatuh tempo.
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L174): Baris kosong tabel pesanan memakai `colspan="7"`, padahal header tabel di [admin.html](file:///C:/KULIAH/SKRIPSI/aplikasi/public/admin.html#L134-L144) memiliki **9 kolom**.
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L219-L222): Kolom `order.email` yang kini wajib diisi pelanggan belum ditampilkan di tabel pesanan admin.
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L367-L376) vs [L843-L847](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L843-L847): `askDeleteOrder` tidak mereset judul modal yang sebelumnya diubah oleh `deleteReview` menjadi `"Hapus Ulasan?"`.
- **Rekomendasi Perbaikan:**  
  Tambahkan helper `apiFetch()` yang memvalidasi `res.ok`, filter `is_reminded = 0` di `/api/maintenance/due`, perbaiki `colspan="9"`, tampilkan email pelanggan, dan reset teks modal hapus di `askDeleteOrder`.

### 12. `[MEDIUM]` Limit Payload JSON 50 MB, CORS Terbuka, & Absennya Validasi Panjang Input di Backend
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L55-L57) (`app.use(cors())`, `limit: '50mb'`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L94-L104) (endpoint login tidak membatasi panjang `username`/`password` dan tidak memiliki rate limit khusus anti brute-force login)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L191-L210) (validasi order belum membatasi panjang maksimum `name`, `email`, `address`, `notes`).
- **Penjelasan & Dampak (Bahasa Awam):**  
  Mengizinkan JSON sampai 50 MB membuat server mudah kehabisan memori jika diserang permintaan besar. Selain itu, batas panjang karakter (seperti maksimal 30 karakter untuk username/password yang sempat disorot dosen) baru dipasang di HTML—orang tetap bisa mengirim ribuan karakter langsung ke server jika tidak dibatasi di backend.
- **Rekomendasi Perbaikan:**  
  Turunkan `bodyParser.json` limit ke `1mb` (upload gambar sudah ditangani `multer` max 10 MB), tambahkan rate limiter ketat pada `/api/auth/login` (misal maks. 5–10 percobaan per 15 menit), batasi `cors` ke origin resmi, dan terapkan batas panjang maksimum di backend (`username` maks. 30, `password` maks. 32, `name` maks. 60, `email` maks. 100, `address` maks. 250).

### 13. `[MEDIUM]` Status Pesanan `PENDING` ke `PROCESS` Memicu Popup WA Paksa Tanpa Konfirmasi
- **Lokasi File & Baris:**
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L298-L329) (`cycleStatus`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Saat admin hanya ingin mengubah status pengerjaan di tabel, browser otomatis memaksa membuka tab WhatsApp baru setiap kali status berubah ke `PROCESS` atau `DONE`. Jika admin salah klik atau sedang mengoreksi status, ini mengganggu alur kerja.
- **Rekomendasi Perbaikan:**  
  Pisahkan aksi ubah status (dropdown/tombol status murni) dari tombol kirim WhatsApp (`Setujui & WA` / `Kirim WA Selesai`).

---

## Temuan `[LOW]` (Kebersihan Kode, Skalabilitas & Kesiapan Produksi)

### 14. `[LOW]` Format Tanggal `DD/MM/YYYY` Salah Urut Saat Diurutkan di SQL
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L314-L315) dan [L788](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L788) (`ORDER BY next_reminder_date ASC`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  SQLite mengurutkan teks secara alfabetis, sehingga `"05/12/2026"` akan muncul sebelum `"20/01/2026"`.
- **Rekomendasi Perbaikan:**  
  Simpan tanggal di database dalam format ISO `YYYY-MM-DD` dan format ke tampilan Indonesia hanya saat dirender di UI.

### 15. `[LOW]` Pesan Error Internal SQLite Dikembalikan Langsung ke Client
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js) (hampir seluruh handler `res.status(500).json({ error: err.message })`)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Pesan error mentah database bisa membocorkan struktur tabel internal kepada pihak luar.
- **Rekomendasi Perbaikan:**  
  Catat `err.message` di `console.error` server saja, dan kirimkan pesan umum (`"Terjadi kesalahan pada server."`) ke client.

### 16. `[LOW]` Belum Ada Paginasi pada `GET /api/orders` & Query Statistik Nested 4 Tingkat
- **Lokasi File & Baris:**
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L164-L169) dan [L436-L468](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L436-L468)
- **Penjelasan & Dampak (Bahasa Awam):**  
  Saat jumlah pesanan sudah ribuan, memuat semua baris sekaligus akan memperlambat dashboard admin dan membebani jaringan.
- **Rekomendasi Perbaikan:**  
  Tambahkan parameter opsional `?page=1&limit=50` pada `/api/orders`.

### 17. `[LOW]` `deleteRule` Masih Memakai `confirm()` Bawaan Browser & Belum Ada UI Edit TnC
- **Lokasi File & Baris:**
  - [admin.js](file:///C:/KULIAH/SKRIPSI/aplikasi/public/js/admin.js#L720) (`if (!confirm('Hapus rule rekomendasi ini?')) return;`)
  - [server.js](file:///C:/KULIAH/SKRIPSI/aplikasi/server.js#L755) (`PUT /api/tnc` belum memiliki form di `admin.html`)
- **Rekomendasi Perbaikan:**  
  Seragamkan konfirmasi hapus rule menggunakan `#deleteModal` dan tambahkan panel pengaturan Syarat & Ketentuan (TnC) di tab Konten Website jika diperlukan.
