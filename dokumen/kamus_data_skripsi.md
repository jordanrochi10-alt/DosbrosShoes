# 📊 KAMUS DATA & DESAIN STRUKTUR TABEL (DATA DICTIONARY)
## SISTEM INFORMASI MANAJEMEN JASA LAUNDRY SEPATU — DOSBROSSHOES

Dokumen ini disusun sebagai lampiran teknis **BAB 3 (Analisis & Perancangan Sistem)** untuk sidang skripsi. Menjawab kritik umum dosen pembimbing/penguji mengenai penentuan panjang karakter atribut database yang realistis dan proporsional (*best practices data modeling*).

---

### 1. Tabel: `tbl_admin` (Autentikasi & Pengelola Sistem)
* **Primary Key:** `id_admin`

| Nama Field | Tipe Data | Ukuran (Panjang) | Keterangan / Alasan Desain Logis |
| :--- | :--- | :--- | :--- |
| `id_admin` | INTEGER | Auto Increment | Kunci primer identifikasi unik administrator |
| `username` | VARCHAR | 30 Karakter | Standar username ringkas (contoh: `admin`, `manager_tgr`) |
| `password` | VARCHAR | 64 Karakter | Panjang hash SHA-256 / standar keamanan password (max 32 karakter plain) |
| `nama_admin` | VARCHAR | 60 Karakter | Cukup untuk nama lengkap pengelola sistem |
| `created_at` | DATETIME | - | Timestamp pembuatan akun admin |

> **Catatan Akademik untuk Dosen:**  
> Username dibatasi maksimal 30 karakter dan password maksimal 32 karakter (plain) atau 64 karakter (jika di-hash), **tidak dialokasikan 255 karakter** yang tidak realistis untuk sebuah kredensial akun.

---

### 2. Tabel: `orders` (Transaksi Pemesanan Jasa)
* **Primary Key:** `id`
* **Index:** `idx_orders_token`, `idx_orders_phone`, `idx_orders_status`

| Nama Field | Tipe Data | Ukuran (Panjang) | Keterangan / Alasan Desain Logis |
| :--- | :--- | :--- | :--- |
| `id` | VARCHAR | 30 Karakter | ID Unik Transaksi (format: `ord-timestamp`, contoh: `ord-1718901234567`) |
| `timestamp` | BIGINT | - | Epoch millisecond untuk sorting & tracking waktu akurat |
| `dateStr` | VARCHAR | 15 Karakter | Tanggal berformat lokal (`DD/MM/YYYY`) |
| `name` | VARCHAR | 60 Karakter | Nama lengkap pelanggan (standar KTP Indonesia $\le 60$ karakter) |
| `phone` | VARCHAR | 15 Karakter | Standar internasional ITU-T E.164 (nomor WA Indonesia 10–13 digit) |
| `service` | VARCHAR | 50 Karakter | Nama paket layanan yang dipilih (contoh: `Deep Cleaning Standard`) |
| `address` | VARCHAR | 255 Karakter | Gabungan detail rumah, RT/RW, patokan, dan kecamatan |
| `courier` | VARCHAR | 30 Karakter | Jenis kurir (`Self Pickup`, `Internal Courier`, `Ekspedisi / Paxel`) |
| `shipping_cost` | INTEGER | - | Biaya ongkir dalam Rupiah |
| `midtrans_order_id`| VARCHAR | 50 Karakter | ID referensi transaksi gateway Midtrans |
| `payment_type` | VARCHAR | 20 Karakter | Metode pembayaran (`Manual Transfer`, `Midtrans`, `Cash on Pickup`) |
| `payment_status` | VARCHAR | 20 Karakter | Status pembayaran (`UNPAID`, `PAID`, `SETTLEMENT`, `EXPIRED`) |
| `tracking_token` | VARCHAR | 40 Karakter | Token unik pelacakan status QR Code (contoh: `TRK-ord-1718901...`) |
| `bahan_sepatu` | VARCHAR | 20 Karakter | Material sepatu (`Canvas`, `Leather`, `Suede`, `Mesh`) |
| `status` | VARCHAR | 20 Karakter | State machine pengerjaan (`PENDING`, `PICKUP`, `WASHING`, `DRYING`, `DONE`) |
| `notes` | TEXT | 500 Karakter | Catatan khusus kondisi fisik sepatu dari pelanggan |
| `lat` | REAL | - | Titik koordinat latitude GPS penjemputan |
| `lng` | REAL | - | Titik koordinat longitude GPS penjemputan |
| `maps_link` | VARCHAR | 100 Karakter | Tautan presisi Google Maps penjemputan kurir |
| `pickup_date` | DATE | 10 Karakter | Format tanggal penjemputan (`YYYY-MM-DD`) |
| `created_at` | DATETIME | - | Timestamp pencatatan pesanan ke sistem |

---

### 3. Tabel: `tbl_layanan` (Master Data Katalog Jasa & Harga)
* **Primary Key:** `id_layanan`

| Nama Field | Tipe Data | Ukuran (Panjang) | Keterangan / Alasan Desain Logis |
| :--- | :--- | :--- | :--- |
| `id_layanan` | INTEGER | Auto Increment | ID unik entitas layanan |
| `nama_layanan` | VARCHAR | 50 Karakter | Nama treatment (contoh: `Special Suede Treatment`) |
| `harga` | INTEGER | - | Tarif layanan dalam Rupiah |
| `kategori` | VARCHAR | 25 Karakter | Klasifikasi paket (`Cuci`, `Express`, `Repair`, `Repaint`) |
| `estimasi` | VARCHAR | 20 Karakter | Durasi pengerjaan (contoh: `2-3 Hari`, `< 12 Jam`) |
| `deskripsi` | VARCHAR | 255 Karakter | Ringkasan manfaat dan cakupan pengerjaan layanan |
| `aktif` | TINYINT (0/1)| 1 Digit | Flag status aktif katalog (1 = Aktif, 0 = Nonaktif/Soft Delete) |
| `created_at` | DATETIME | - | Waktu data layanan ditambahkan |

---

### 4. Tabel: `tbl_rekomendasi_rule` (Aturan Knowledge Base Sistem Cerdas)
* **Primary Key:** `id_rule`

| Nama Field | Tipe Data | Ukuran (Panjang) | Keterangan / Alasan Desain Logis |
| :--- | :--- | :--- | :--- |
| `id_rule` | INTEGER | Auto Increment | ID aturan rekomendasi |
| `bahan_sepatu` | VARCHAR | 20 Karakter | Parameter masukan bahan material sepatu |
| `tingkat_noda` | VARCHAR | 20 Karakter | Parameter masukan kondisi noda (`Ringan`, `Bandel`, `Yellowing`) |
| `layanan_saran`| VARCHAR | 50 Karakter | Layanan yang direkomendasikan sistem berdasarkan rule |
| `deskripsi` | VARCHAR | 255 Karakter | Penjelasan ilmiah penanganan material sepatu |
| `estimasi_harga`| INTEGER | - | Taksiran biaya treatment rekomendasi |
| `created_at` | DATETIME | - | Waktu pembuatan rule |

---

### 5. Tabel: `tbl_shoe_maintenance` (Pengingat Perawatan Sepatu Berkala)
* **Primary Key:** `id`

| Nama Field | Tipe Data | Ukuran (Panjang) | Keterangan / Alasan Desain Logis |
| :--- | :--- | :--- | :--- |
| `id` | INTEGER | Auto Increment | ID riwayat perawatan |
| `order_id` | VARCHAR | 30 Karakter | Relasi foreign key ke ID pesanan |
| `customer_name`| VARCHAR | 60 Karakter | Nama pelanggan |
| `customer_phone`| VARCHAR | 15 Karakter | Nomor kontak WhatsApp pelanggan |
| `bahan_sepatu` | VARCHAR | 20 Karakter | Bahan sepatu yang telah dirawat |
| `treatment_done`| VARCHAR | 50 Karakter | Treatment yang selesai dikerjakan |
| `tanggal_selesai`| DATE | 10 Karakter | Tanggal selesai pengerjaan |
| `next_reminder_date`| DATE | 10 Karakter | Jadwal otomatis perawatan berikutnya berdasarkan interval bahan |
| `interval_hari`| INTEGER | - | Durasi interval (21–56 hari sesuai jenis bahan) |
| `is_reminded` | TINYINT (0/1)| 1 Digit | Status notifikasi (0 = Belum, 1 = Sudah diingatkan via WA) |
| `notes` | VARCHAR | 150 Karakter | Catatan histori pengerjaan |
| `created_at` | DATETIME | - | Tanggal pembuatan log perawatan |
