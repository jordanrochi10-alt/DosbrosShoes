# Design System — DosbrosShoes

Panduan visual, tipografi, komponen, dan standar responsivitas untuk antarmuka pelanggan (`index.html`) dan dashboard admin (`admin.html`).

---

## 1. Palet Warna (Brand Tokens)

| Token CSS | Nilai Hex | Penggunaan |
|---|---|---|
| `--primary` | `#065f46` | Warna utama merek (Dosbros Forest Green), tombol aksi utama, indikator tab aktif |
| `--primary-dark` | `#044a3a` | Hover state tombol utama |
| `--primary-light` | `#ecfdf5` | Latar badge positif, focus ring, highlight lembut |
| `--secondary` | `#0f172a` | Teks judul utama (Slate 900), kartu login gelap |
| `--sidebar-bg` | `#0d1117` | Latar sidebar navigasi admin |
| `--bg-main` | `#f1f5f9` | Latar belakang kanvas dashboard |
| `--bg-card` | `#ffffff` | Permukaan kartu, tabel, dan modal |
| `--text-muted` | `#64748b` | Label sekunder, subjudul, metadata tabel |
| `--border` | `#e2e8f0` | Garis pemisah kartu, input, dan tabel |
| `--accent` | `#f59e0b` | Status `PENDING` / `DUE_SOON` |
| Danger | `#ef4444` | Status `CANCELLED` / `OVERDUE` / tombol hapus |

---

## 2. Tipografi & Aksesibilitas (WCAG AA)

- **Font Utama:** `Plus Jakarta Sans`, fallback `system-ui, sans-serif`.
- **Anti Auto-Zoom iOS:** Seluruh `<input>`, `<select>`, dan `<textarea>` pada layar mobile (`<= 768px`) memakai ukuran minimum `16px`.
- **Touch Target Minimum:** Tombol navigasi, tombol hamburger, dan tombol aksi utama pada mobile memiliki tinggi minimum `44px`.
- **Focus State:** Elemen interaktif menampilkan fokus yang jelas (`outline` / `box-shadow` hijau lembut) untuk navigasi keyboard.

---

## 3. Breakpoint Responsif Dashboard Admin

| Perangkat | Breakpoint | Perilaku Layout |
|---|---|---|
| **Desktop** | `> 1024px` | Sidebar tetap di kiri (`270px`), kanvas konten scroll mandiri, `.stats-grid` 4 kolom (tab Pesanan) / 3 kolom (tab Statistik). |
| **Tablet** | `769px – 1024px` | Sidebar menyempit (`230px`), padding kanvas lebih ringkas, `.stats-grid` 2 kolom, form 2 kolom. |
| **Mobile (Android / iPhone)** | `<= 768px` | Sticky Mobile Top Bar (`56px`) dengan tombol Hamburger + **Slide-Over Drawer Sidebar** (dengan backdrop overlay), `.stats-grid` 2 kolom ringkas, seluruh form stack 1 kolom, tabel mendukung geser horizontal halus (`-webkit-overflow-scrolling: touch`), dan tombol footer penuh 1 baris. |
