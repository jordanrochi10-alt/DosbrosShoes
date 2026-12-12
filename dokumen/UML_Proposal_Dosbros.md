# LAMPIRAN UML: PERANCANGAN SISTEM INFORMASI JASA LAUNDRY SEPATU BERBASIS WEB MENGGUNAKAN METODE SCRUM DENGAN FITUR REKOMENDASI TREATMENT DAN REAL-TIME TRACKING (STUDI KASUS: DOSBROSSHOES)

Dokumen ini berisi spesifikasi teknis dan visual struktur UML (*Unified Modeling Language*) yang dirancang khusus untuk sistem pemesanan jasa cuci sepatu **DosbrosShoes** dengan pendekatan **Scrum (Turunan Agile Development)**. Diagram ini menyelaraskan masukan dosen pembimbing (Pak Habib) mencakup **3 Aktor** (Pengunjung/Visitor, Pelanggan/Customer, Admin), integrasi **Payment Gateway Midtrans**, **API RajaOngkir**, **Smart Recommendation Treatment**, **Real-Time QR Code Tracking**, serta regulasi **Terms and Conditions (TnC)**.

---

## 1. USE CASE DIAGRAM

Use Case Diagram menggambarkan interaksi antara 3 aktor pengguna (**PENGUNJUNG / VISITOR**, **PELANGGAN / CUSTOMER**, dan **ADMIN**) dengan batas sistem (*system boundary*) pada aplikasi DosbrosShoes.

```mermaid
flowchart LR
    %% Aktor Utama (3 Aktor)
    Pengunjung((PENGUNJUNG / VISITOR))
    Pelanggan((PELANGGAN / CUSTOMER))
    Admin((ADMIN))

    subgraph USECASE [SYSTEM BOUNDARY - DOSBROSSHOES (SCRUM ARCHITECTURE)]
        %% Use Case Pengunjung (Visitor)
        UC_LihatProfil(Lihat Profil & Informasi Usaha)
        UC_LihatKatalog(Lihat Katalog Jasa & Harga)
        UC_CekOngkir(Cek Estimasi Ongkir Antar-Jemput - RajaOngkir)
        UC_Rekomendasi(Simulasi Rekomendasi Treatment Sepatu)
        UC_BacaTnC(Baca Aturan Layanan & TnC Penyimpanan Sepatu)

        %% Use Case Pelanggan (Customer)
        UC_IsiForm(Isi Form Pemesanan & Alamat Delivery)
        UC_BayarMidtrans(Bayar Otomatis via Midtrans Payment Gateway)
        UC_LacakQR(Real-Time Tracking Status via QR Code / Unique Link)
        UC_TerimaNotif(Terima Konfirmasi & Status Otomatis)

        %% Use Case Admin
        UC_Login(Login Admin)
        UC_Dashboard(Lihat Dashboard Statistik & Transaksi)
        UC_KelolaLayanan(Kelola Data Jasa & Rule Rekomendasi)
        UC_KelolaPelanggan(Kelola Data Pelanggan)
        UC_KelolaPesan(Kelola Pesanan & Integrasi Midtrans Webhook)
        UC_UpdateStatus(Update Live Progress Pengerjaan Sepatu & QR Code)
        UC_KelolaKonten(Kelola Konten CMS Website & Terms of Service)
        UC_Logout(Logout Admin)
    end

    %% Hubungan Asosiasi Pengunjung
    Pengunjung --> UC_LihatProfil
    Pengunjung --> UC_LihatKatalog
    Pengunjung --> UC_CekOngkir
    Pengunjung --> UC_Rekomendasi
    Pengunjung --> UC_BacaTnC

    %% Hubungan Asosiasi Pelanggan
    Pelanggan --> UC_IsiForm
    Pelanggan --> UC_BayarMidtrans
    Pelanggan --> UC_LacakQR
    Pelanggan --> UC_TerimaNotif

    %% Hubungan Asosiasi Admin
    Admin --> UC_Login
    Admin --> UC_Dashboard
    Admin --> UC_KelolaLayanan
    Admin --> UC_KelolaPelanggan
    Admin --> UC_KelolaPesan
    Admin --> UC_UpdateStatus
    Admin --> UC_KelolaKonten
    Admin --> UC_Logout
```

---

## 2. CLASS DIAGRAM

Class Diagram menunjukkan hubungan struktural antar-kelas/tabel data di dalam basis data sistem DosbrosShoes secara presisi.

```mermaid
classDiagram
    direction LR

    class Admin {
        +int id_admin
        +string username
        +string password
        +string nama_admin
        +login()
        +logout()
        +kelolaLayanan()
        +kelolaPelanggan()
        +kelolaPesanan()
        +updateProgressTracking()
    }

    class Pelanggan {
        +int id_pelanggan
        +string nama_pelanggan
        +string no_whatsapp
        +string alamat_lengkap
        +string kota_id_rajaongkir
        +mengisiForm()
        +bayarMidtrans()
    }

    class Layanan {
        +int id_layanan
        +string nama_layanan
        +int harga
        +string kategori
        +string estimasi_hari
        +string bahan_sepatu_cocok
        +tambahLayanan()
        +updateLayanan()
    }

    class Pesanan {
        +int id_pesanan
        +int id_pelanggan
        +string midtrans_order_id
        +string tracking_token
        +int subtotal_layanan
        +int ongkir_rajaongkir
        +int total_bayar
        +string status_pembayaran
        +string status_pengerjaan
        +string tanggal_masuk
        +string tanggal_selesai
        +simpanPesanan()
        +updateStatusPengerjaan()
        +prosesMidtransWebhook()
    }

    class RekomendasiTreatment {
        +int id_rule
        +string bahan_sepatu
        +string tingkat_noda
        +int id_layanan_rekomendasi
        +string deskripsi_penanganan
        +hitungRekomendasi()
    }

    class TermsAndConditions {
        +int id_tnc
        +int max_hari_penyimpanan
        +int denda_per_hari
        +string klausul_hangus
        +getTncText()
    }

    Admin "1" -- "*" Layanan : Kelola
    Admin "1" -- "*" Pesanan : Progres Tracking
    Pelanggan "1" -- "*" Pesanan : Melakukan
    Pesanan "*" -- "1" Layanan : Memilih
    Pesanan "1" -- "0..1" RekomendasiTreatment : Berdasarkan Rule
    Pesanan "1" -- "1" TermsAndConditions : Menyetujui Aturan
```

---

## 3. SEQUENCE DIAGRAMS (11 DIAGRAM)

### BAGIAN A: PELANGGAN (4 DIAGRAM)

#### 1. Sequence Diagram: Lihat Layanan
Menggambarkan alur interaksi saat pelanggan mengakses antarmuka halaman utama untuk melihat katalog layanan.
```mermaid
sequenceDiagram
    autonumber
    actor Pelanggan
    participant View as Website (View)
    participant Ctrl as LayananController
    participant DB as Database

    Pelanggan->>View: Akses Halaman Landing Page
    View->>Ctrl: Request data layanan
    Ctrl->>DB: Mengambil daftar layanan
    DB-->>Ctrl: Data layanan
    Ctrl-->>View: Response view
    View-->>Pelanggan: Menampilkan Daftar Layanan
```

#### 2. Sequence Diagram: Isi Form Pemesanan
Proses pengisian formulir data pesanan oleh pelanggan pada antarmuka web.
```mermaid
sequenceDiagram
    autonumber
    actor Pelanggan
    participant View as Website (View)
    participant Ctrl as PemesananController

    Pelanggan->>View: Buka Form Pemesanan
    View-->>Pelanggan: Menampilkan Form Pemesanan
    Pelanggan->>View: Mengisi Nama, WhatsApp, Alamat
    View->>Ctrl: POST data form
    Ctrl->>Ctrl: Validasi Data dan Form
    Ctrl-->>View: Status validasi sukses
    View-->>Pelanggan: Mengaktifkan tombol Kirim Pesanan
```

#### 3. Sequence Diagram: Kirim Pesanan
Proses pengiriman dan penyimpanan data pesanan pelanggan ke dalam database.
```mermaid
sequenceDiagram
    autonumber
    actor Pelanggan
    participant View as Website (View)
    participant Ctrl as PemesananController
    participant DB as Database

    Pelanggan->>View: Klik tombol Kirim Pesanan
    View->>Ctrl: POST data form pesanan
    Ctrl->>Ctrl: Validasi Data dan Form
    alt Data Tidak Valid
        Ctrl-->>View: Error validasi
        View-->>Pelanggan: Menampilkan pesan error
    else Data Valid
        Ctrl->>DB: Menyimpan Data Pesanan
        DB-->>Ctrl: Sukses disimpan
        Ctrl-->>View: Sukses
        View-->>Pelanggan: Menampilkan overlay sukses
    end
```

#### 4. Sequence Diagram: Terima Status Pesanan
Proses mengarahkan pelanggan menuju API WhatsApp untuk menerima respons tindak lanjut pesanan.
```mermaid
sequenceDiagram
    autonumber
    actor Pelanggan
    participant View as Website (View)
    participant Ctrl as PemesananController
    participant DB as Database
    participant WA as WhatsApp API

    View->>Ctrl: Request data whatsapp admin
    Ctrl->>DB: Mengambil kontak whatsapp admin
    DB-->>Ctrl: Data whatsapp admin
    Ctrl-->>View: Response kontak
    View->>WA: Redirect ke WhatsApp (wa.me)
    WA-->>Pelanggan: Membuka chat status pesanan
```

---

### BAGIAN B: ADMIN (7 DIAGRAM)

#### 5. Sequence Diagram: Login
Menggambarkan proses otentikasi login administrator.
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant View as Website (View)
    participant Ctrl as AutentikasiController
    participant DB as Database

    Admin->>View: Masuk Halaman Admin & Isi Form Login
    View->>Ctrl: POST data login
    Ctrl->>DB: Cek kredensial admin
    DB-->>Ctrl: Data kredensial admin
    Ctrl->>Ctrl: Validasi Data dan Form
    alt Data Tidak Valid
        Ctrl-->>View: Error validasi
        View-->>Admin: Menampilkan pesan error
    else Data Valid
        Ctrl->>DB: Menyimpan Data Session
        DB-->>Ctrl: Sukses disimpan
        Ctrl-->>View: Sukses
        View-->>Admin: Menampilkan Halaman Dashboard
    end
```

#### 6. Sequence Diagram: Lihat Dashboard
Proses penampilan data rekapitulasi statistik pesanan pada dashboard administrator.
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant View as Website (View)
    participant Ctrl as DashboardController
    participant DB as Database

    Admin->>View: Pilih Menu Lihat Dashboard
    View->>Ctrl: Request data statistik
    Ctrl->>DB: Mengambil daftar statistik
    DB-->>Ctrl: Data statistik pesanan
    Ctrl-->>View: Response view
    View-->>Admin: Menampilkan Dashboard Statistik
```

#### 7. Sequence Diagram: Kelola Pesanan
Proses pengelolaan status pesanan oleh administrator.
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant View as Website (View)
    participant Ctrl as PesananController
    participant DB as Database

    Admin->>View: Pilih Menu Kelola Pesanan
    View->>Ctrl: Request data pesanan
    Ctrl->>DB: Mengambil daftar pesanan
    DB-->>Ctrl: Data pesanan
    Ctrl-->>View: Response view
    View-->>Admin: Menampilkan Daftar Pesanan

    Admin->>View: Klik status pesanan (Proses/Selesai)
    View->>Ctrl: PUT data status pesanan
    Ctrl->>DB: Mengubah status pesanan
    DB-->>Ctrl: Berhasil diubah
    Ctrl-->>View: Sukses update status
    View-->>Admin: Tampilkan Status Terkini
```

#### 8. Sequence Diagram: Konfirmasi Pesanan
Proses memicu pengiriman pesan konfirmasi pesanan ke WhatsApp pelanggan.
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant View as Website (View)
    participant WA as WhatsApp API

    Admin->>View: Klik tombol Confirm pesanan
    View->>WA: Buka link WhatsApp (wa.me) dengan pesan otomatis
    WA-->>Admin: Menampilkan chat konfirmasi pesanan
```

#### 9. Sequence Diagram: Hapus Pesanan
Proses menghapus data transaksi pesanan secara permanen.
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant View as Website (View)
    participant Ctrl as PesananController
    participant DB as Database

    Admin->>View: Pilih Data untuk Dihapus
    View-->>Admin: Menampilkan Popup Konfirmasi
    Admin->>View: Konfirmasi Hapus (Ya)
    View->>Ctrl: Request Hapus Data
    Ctrl->>DB: Menghapus Data Pesanan
    DB-->>Ctrl: Berhasil dihapus
    Ctrl-->>View: Sukses
    View-->>Admin: Menampilkan Daftar Pesanan
```

#### 10. Sequence Diagram: Kelola Konten Website
Proses mengubah konfigurasi konten promosi atau harga layanan (CMS).
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant View as Website (View)
    participant Ctrl as KontenController
    participant DB as Database

    Admin->>View: Pilih Menu Kelola Konten Website
    View->>Ctrl: Request data konten
    Ctrl->>DB: Mengambil daftar konten website
    DB-->>Ctrl: Data konten website
    Ctrl-->>View: Response view
    View-->>Admin: Menampilkan Halaman CMS

    Admin->>View: Mengedit data konten & klik Simpan
    View->>Ctrl: POST data konten baru
    Ctrl->>DB: Menyimpan Data Konten
    DB-->>Ctrl: Sukses disimpan
    Ctrl-->>View: Sukses
    View-->>Admin: Menampilkan Toast Sukses
```

#### 11. Sequence Diagram: Logout
Proses keluar dari akun panel administrator.
```mermaid
sequenceDiagram
    autonumber
    actor Admin
    participant View as Website (View)
    participant Ctrl as AutentikasiController

    Admin->>View: Klik Logout
    View->>Ctrl: Request hapus data session
    Ctrl->>Ctrl: Menghapus Session Admin
    Ctrl-->>View: Sukses logout
    View-->>Admin: Menampilkan Form Login
```

---

## 4. ACTIVITY DIAGRAMS (11 DIAGRAM SWIMLANE)

Setiap Activity Diagram terbagi menjadi dua kolom swimlane utama: **Aktor** (aktivitas pengguna) dan **System** (respon pemrosesan aplikasi).

### BAGIAN A: PELANGGAN (4 DIAGRAM)

#### 1. Activity Diagram: Lihat Layanan
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Pelanggan]
        Start(( )) --> A_Buka[Akses Halaman Landing Page]
    end

    subgraph System [System]
        S_Req[Mengambil daftar layanan]
        S_Tampil[Menampilkan Daftar Layanan]
        End((Selesai))
    end

    A_Buka --> S_Req
    S_Req --> S_Tampil
    S_Tampil --> End
```

#### 2. Activity Diagram: Isi Form Pemesanan
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Pelanggan]
        Start(( )) --> A_Buka[Buka Form Pemesanan]
        A_Isi[Mengisi Nama, WhatsApp, Alamat]
    end

    subgraph System [System]
        S_Tampil[Menampilkan Form Pemesanan]
        S_Validasi[Validasi Data dan Form]
        S_Aktifkan[Mengaktifkan tombol Kirim Pesanan]
        End((Selesai))
    end

    A_Buka --> S_Tampil
    S_Tampil --> A_Isi
    A_Isi --> S_Validasi
    S_Validasi --> S_Aktifkan
    S_Aktifkan --> End
```

#### 3. Activity Diagram: Kirim Pesanan
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Pelanggan]
        Start(( )) --> A_Klik[Klik tombol Kirim Pesanan]
    end

    subgraph System [System]
        S_Validasi[Validasi Data dan Form]
        S_CekValid{Data Valid?}
        S_TampilError[Menampilkan pesan error]
        S_Simpan[Menyimpan Data Pesanan]
        S_TampilSukses[Menampilkan overlay sukses]
        End((Selesai))
    end

    A_Klik --> S_Validasi
    S_Validasi --> S_CekValid
    S_CekValid -- Tidak --> S_TampilError
    S_TampilError --> End
    S_CekValid -- Ya --> S_Simpan
    S_Simpan --> S_TampilSukses
    S_TampilSukses --> End
```

#### 4. Activity Diagram: Terima Status Pesanan
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Pelanggan]
        Start(( )) --> A_Wait[Menunggu proses redirect]
        A_Terima[Membuka chat status pesanan]
    end

    subgraph System [System]
        S_GetNo[Mengambil kontak whatsapp admin]
        S_Redirect[Redirect ke WhatsApp]
        End((Selesai))
    end

    A_Wait --> S_GetNo
    S_GetNo --> S_Redirect
    S_Redirect --> A_Terima
    A_Terima --> End
```

---

### BAGIAN B: ADMIN (7 DIAGRAM)

#### 5. Activity Diagram: Login
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Admin]
        Start(( )) --> A_Buka[Masuk Halaman Admin & Isi Form Login]
    end

    subgraph System [System]
        S_Cek{Validasi Data dan Form?}
        S_Alert[Menampilkan pesan error]
        S_TampilDash[Menampilkan Halaman Dashboard]
        End((Selesai))
    end

    A_Buka --> S_Cek
    S_Cek -- Tidak --> S_Alert
    S_Alert --> A_Buka
    S_Cek -- Ya --> S_TampilDash
    S_TampilDash --> End
```

#### 6. Activity Diagram: Lihat Dashboard
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Admin]
        Start(( )) --> A_Akses[Pilih Menu Lihat Dashboard]
    end

    subgraph System [System]
        S_Query[Mengambil daftar statistik]
        S_Render[Menampilkan Dashboard Statistik]
        End((Selesai))
    end

    A_Akses --> S_Query
    S_Query --> S_Render
    S_Render --> End
```

#### 7. Activity Diagram: Kelola Pesanan
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Admin]
        Start(( )) --> A_Pilih[Pilih Menu Kelola Pesanan]
        A_ClickStatus[Klik status pesanan]
    end

    subgraph System [System]
        S_TampilList[Menampilkan Daftar Pesanan]
        S_UpdateDB[Mengubah status pesanan]
        S_Refresh[Tampilkan Status Terkini]
        End((Selesai))
    end

    A_Pilih --> S_TampilList
    S_TampilList --> A_ClickStatus
    A_ClickStatus --> S_UpdateDB
    S_UpdateDB --> S_Refresh
    S_Refresh --> End
```

#### 8. Activity Diagram: Konfirmasi Pesanan
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Admin]
        Start(( )) --> A_Click[Klik tombol Confirm pesanan]
        A_Kirim[Menampilkan chat konfirmasi pesanan]
    end

    subgraph System [System]
        S_Link[Buka link WhatsApp dengan pesan otomatis]
        End((Selesai))
    end

    A_Click --> S_Link
    S_Link --> A_Kirim
    A_Kirim --> End
```

#### 9. Activity Diagram: Hapus Pesanan
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Admin]
        Start(( )) --> A_Click[Pilih Data untuk Dihapus]
        A_Confirm{Konfirmasi Hapus?}
    end

    subgraph System [System]
        S_Modal[Menampilkan Popup Konfirmasi]
        S_Delete[Menghapus Data Pesanan]
        S_Refresh[Menampilkan Daftar Pesanan]
        End((Selesai))
    end

    A_Click --> S_Modal
    S_Modal --> A_Confirm
    A_Confirm -- Batal --> S_Refresh
    A_Confirm -- Ya --> S_Delete
    S_Delete --> S_Refresh
    S_Refresh --> End
```

#### 10. Activity Diagram: Kelola Konten Website
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Admin]
        Start(( )) --> A_PilihTab[Pilih Menu Kelola Konten Website]
        A_Edit[Mengedit data konten & klik Simpan]
    end

    subgraph System [System]
        S_Load[Menampilkan Halaman CMS]
        S_SaveDB[Menyimpan Data Konten]
        S_Toast[Menampilkan Toast Sukses]
        End((Selesai))
    end

    A_PilihTab --> S_Load
    S_Load --> A_Edit
    A_Edit --> S_SaveDB
    S_SaveDB --> S_Toast
    S_Toast --> End
```

#### 11. Activity Diagram: Logout
```mermaid
flowchart TD
    subgraph Aktor [Aktor / Admin]
        Start(( )) --> A_Logout[Klik Logout]
    end

    subgraph System [System]
        S_Clear[Menghapus Session Admin]
        S_Reload[Menampilkan Form Login]
        End((Selesai))
    end

    A_Logout --> S_Clear
    S_Clear --> S_Reload
    S_Reload --> End
```
