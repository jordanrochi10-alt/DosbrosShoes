// admin.js — DosbrosShoes Management Dashboard (Hardened & XSS-Safe)
// Full-featured: Orders, Layanan CRUD, CMS, Recommendation Rules, Statistik
// Autentikasi terverifikasi server via HttpOnly Cookie + /api/auth/me
// ─────────────────────────────────────────────────────────────────────────────

// ── STATE ─────────────────────────────────────────────────────────────────────
var allOrders         = [];
var allLayanan        = [];
var allRules          = [];
var allMaintenanceDue = [];
var currentDeleteId   = null;
var sseConnection     = null;
var currentTab        = 'orders';

// ── SECURITY HELPERS (Anti-XSS & Safe API Fetch) ──────────────────────────────
function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
}

function safeHttpUrl(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

function showLoginScreen() {
    if (sseConnection) {
        sseConnection.close();
        sseConnection = null;
    }
    const dash = document.getElementById('dashboardScreen');
    const login = document.getElementById('loginScreen');
    if (dash) dash.style.display = 'none';
    if (login) login.style.display = 'flex';
}

async function apiFetch(url, options = {}) {
    const opts = {
        credentials: 'same-origin',
        ...options
    };
    const res = await fetch(url, opts);
    if (res.status === 401) {
        showLoginScreen();
        showToast('Sesi admin berakhir. Silakan login kembali.');
        throw new Error('Unauthorized');
    }
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;
    if (!res.ok) {
        const msg = (data && (data.error || data.message)) || `Permintaan gagal (HTTP ${res.status})`;
        throw new Error(msg);
    }
    return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// ── AUTH & DASHBOARD INIT ─────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function showDashboard(namaAdmin) {
    document.getElementById('loginScreen').style.display     = 'none';
    document.getElementById('dashboardScreen').style.display = 'flex';
    if (namaAdmin) {
        const el = document.getElementById('sidebarName');
        if (el) el.textContent = namaAdmin;
        const av = document.getElementById('sidebarAvatar');
        if (av) av.textContent = namaAdmin.charAt(0).toUpperCase();
    }
    loadOrders();
    loadReviews();
    connectSSE();
}

// ── REALTIME SSE ──────────────────────────────────────────────────────────────
function connectSSE() {
    if (sseConnection) sseConnection.close();
    sseConnection = new EventSource('/api/events', { withCredentials: true });

    sseConnection.addEventListener('new_order', e => {
        const order = JSON.parse(e.data);
        allOrders.unshift(order);
        renderOrders(allOrders);
        showToast(`Pesanan baru dari ${order.name}`);
        playNotifSound();
    });

    sseConnection.addEventListener('order_updated', e => {
        const upd = JSON.parse(e.data);
        allOrders = allOrders.map(o => o.id === upd.id ? { ...o, ...upd } : o);
        if (currentTab === 'orders') renderOrders(allOrders);
        if (currentTab === 'stats') loadStats();
    });

    sseConnection.addEventListener('order_deleted', e => {
        const { id } = JSON.parse(e.data);
        allOrders = allOrders.filter(o => o.id !== id);
        if (currentTab === 'orders') renderOrders(allOrders);
        if (currentTab === 'stats') loadStats();
    });

    sseConnection.addEventListener('new_review', e => {
        const rev = JSON.parse(e.data);
        showToast(`Ulasan baru diterima dari ${rev.name}`);
        if (currentTab === 'orders') loadReviews();
    });

    sseConnection.addEventListener('layanan_updated', () => {
        if (currentTab === 'layanan') loadLayanan();
    });

    sseConnection.addEventListener('content_updated', () => {
        if (currentTab === 'content') {
            showToast('Konten website berhasil ditayangkan.');
            loadCMSData();
        }
    });

    sseConnection.onerror = () => {
        console.warn('[SSE] Koneksi terputus, retry dalam 5 detik...');
        if (sseConnection) sseConnection.close();
        setTimeout(() => {
            const dash = document.getElementById('dashboardScreen');
            if (dash && dash.style.display !== 'none') connectSSE();
        }, 5000);
    };
}

function playNotifSound() {
    try {
        const ctx  = new (window.AudioContext || window.webkitAudioContext)();
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + 0.4);
    } catch (e) {}
}

// ─────────────────────────────────────────────────────────────────────────────
// ── TAB NAVIGATION ────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

const TAB_CONFIG = {
    orders:      { title: 'Daftar Pesanan dan Ulasan',   subtitle: 'Papan pantau yang diperbarui otomatis setiap ada aktivitas pesanan baru.', showSearch: true },
    layanan:     { title: 'Katalog Layanan & Harga',     subtitle: 'Kelola harga, nama, dan jenis layanan yang ditawarkan.',                 showSearch: false },
    content:     { title: 'Kelola Konten Website',       subtitle: 'Ubah teks, harga, foto, dan kontak di halaman utama.',                   showSearch: false },
    rekomendasi: { title: 'Aturan Rekomendasi Otomatis', subtitle: 'Atur aturan saran perawatan untuk pelanggan berdasarkan bahan dan noda.', showSearch: false },
    stats:       { title: 'Statistik & Laporan',         subtitle: 'Ringkasan performa pesanan, layanan, dan aktivitas sistem.',             showSearch: false },
};

window.switchTab = function(tab) {
    currentTab = tab;
    const cfg = TAB_CONFIG[tab] || TAB_CONFIG.orders;

    document.getElementById('tabTitle').textContent    = cfg.title;
    document.getElementById('tabSubtitle').textContent = cfg.subtitle;

    const searchBox = document.getElementById('searchBoxWrapper');
    if (searchBox) searchBox.style.display = cfg.showSearch ? 'block' : 'none';

    ['tabOrders','tabLayanan','tabContent','tabRekomendasi','tabStats'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });

    ['navOrders','navLayanan','navContent','navRekomendasi','navStats'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.remove('active');
    });

    const panelMap = { orders:'tabOrders', layanan:'tabLayanan', content:'tabContent', rekomendasi:'tabRekomendasi', stats:'tabStats' };
    const navMap   = { orders:'navOrders',  layanan:'navLayanan',  content:'navContent',  rekomendasi:'navRekomendasi',  stats:'navStats' };

    const panel = document.getElementById(panelMap[tab]);
    if (panel) panel.style.display = 'block';
    const nav = document.getElementById(navMap[tab]);
    if (nav) nav.classList.add('active');

    if (tab === 'orders')      { loadOrders(); loadReviews(); }
    if (tab === 'layanan')     loadLayanan();
    if (tab === 'content')     loadCMSData();
    if (tab === 'rekomendasi') loadRules();
    if (tab === 'stats')       loadStats();

    // Tutup drawer sidebar otomatis saat pindah menu di layar HP
    closeMobileSidebar();
};

function openMobileSidebar() {
    const sidebar  = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const btn      = document.getElementById('mobileMenuBtn');
    if (sidebar)  sidebar.classList.add('open');
    if (backdrop) backdrop.classList.add('open');
    if (btn)      btn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
}

function closeMobileSidebar() {
    const sidebar  = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const btn      = document.getElementById('mobileMenuBtn');
    if (sidebar)  sidebar.classList.remove('open');
    if (backdrop) backdrop.classList.remove('open');
    if (btn)      btn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
}

// ─────────────────────────────────────────────────────────────────────────────
// ── ORDERS ────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function loadOrders() {
    apiFetch('/api/orders')
        .then(data => { allOrders = data; renderOrders(allOrders); })
        .catch(err => console.error('[ADMIN] Gagal memuat pesanan:', err));
}

function renderOrders(orders) {
    const today = new Date().toLocaleDateString('id-ID');
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

    setVal('valTotal',   orders.length);
    setVal('valToday',   orders.filter(o => o.dateStr === today).length);
    setVal('valProcess', orders.filter(o => o.status === 'PROCESS').length);
    setVal('valDone',    orders.filter(o => o.status === 'DONE').length);
    setVal('countBadge', `${orders.length} Order`);

    const tbody = document.getElementById('tableBody');
    if (!tbody) return;

    if (orders.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:40px;color:#999;">Belum ada pesanan masuk.</td></tr>`;
        return;
    }

    tbody.innerHTML = '';
    [...orders].sort((a, b) => b.timestamp - a.timestamp).forEach(order => {
        const d    = new Date(order.timestamp);
        const time = `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;

        const statusColor = { PENDING:'#f59e0b', PROCESS:'#3b82f6', DONE:'#10b981', CANCELLED:'#ef4444' };
        const statusLabel = { PENDING:'Menunggu', PROCESS:'Dikerjakan', DONE:'Selesai', CANCELLED:'Dibatalkan' };
        const sc = statusColor[order.status] || '#94a3b8';
        const sl = statusLabel[order.status] || escapeHtml(order.status);

        const payColor = order.payment_status === 'PAID' ? '#10b981' : order.payment_status === 'FAILED' ? '#ef4444' : '#f59e0b';
        const payLabel = order.payment_status === 'PAID' ? 'Lunas' : order.payment_status === 'FAILED' ? 'Gagal' : 'Belum Bayar';

        const validMapsUrl = safeHttpUrl(order.maps_link) ||
            (order.lat && order.lng ? `https://maps.google.com/?q=${encodeURIComponent(order.lat)},${encodeURIComponent(order.lng)}` : '');

        const mapsBtn = validMapsUrl
            ? `<a href="${escapeHtml(validMapsUrl)}" target="_blank" rel="noopener noreferrer"
                style="display:inline-flex;align-items:center;gap:4px;margin-top:4px;padding:3px 8px;background:#eff6ff;color:#1e40af;border:1px solid #bfdbfe;border-radius:4px;font-size:0.72rem;font-weight:700;text-decoration:none;">
                Buka Peta GPS
               </a>`
            : '<span style="font-size:0.75rem;color:#cbd5e1;">Tidak ada GPS</span>';

        let pickupDateDisplay = '-';
        if (order.pickup_date) {
            try {
                pickupDateDisplay = new Date(order.pickup_date + 'T00:00:00').toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' });
            } catch (e) { pickupDateDisplay = escapeHtml(order.pickup_date); }
        }

        const notesDisplay = order.notes
            ? `<span style="font-size:0.78rem;color:#475569;font-style:italic;display:block;max-width:180px;white-space:normal;line-height:1.4;">"${escapeHtml(order.notes)}"</span>`
            : '<span style="font-size:0.75rem;color:#cbd5e1;">Tidak ada catatan</span>';

        const emailHtml = order.email
            ? `<div style="font-size:0.75rem;color:#64748b;">${escapeHtml(order.email)}</div>`
            : '';

        const safeOrderId = escapeHtml(order.id);

        const tr = document.createElement('tr');
        tr.id = `row-${order.id}`;
        tr.innerHTML = `
            <td>
                <div style="font-weight:600;font-size:0.85rem;">${escapeHtml(order.dateStr || '-')}</div>
                <div style="font-size:0.75rem;color:#888;">${escapeHtml(time)} WIB</div>
            </td>
            <td>
                <div style="font-weight:700;">${escapeHtml(order.name)}</div>
                <div style="font-size:0.8rem;color:var(--primary);font-weight:600;">${escapeHtml(order.phone)}</div>
                ${emailHtml}
            </td>
            <td><span class="badge">${escapeHtml(order.service)}</span></td>
            <td>
                <div style="font-weight:700;font-size:0.82rem;color:#0f172a;">${escapeHtml(pickupDateDisplay)}</div>
            </td>
            <td>
                <div style="font-size:0.8rem;color:#334155;max-width:160px;line-height:1.4;">${escapeHtml(order.address || '-')}</div>
                ${mapsBtn}
            </td>
            <td>${notesDisplay}</td>
            <td>
                <button class="btn-status-cycle" data-id="${safeOrderId}"
                        title="Klik untuk ubah status pengerjaan"
                        style="background:${sc}18;color:${sc};border:1px solid ${sc};padding:4px 10px;border-radius:6px;font-size:0.75rem;font-weight:700;cursor:pointer;white-space:nowrap;">
                    ${sl}
                </button>
            </td>
            <td>
                <span style="background:${payColor}18;color:${payColor};padding:3px 8px;border-radius:5px;font-size:0.75rem;font-weight:700;">
                    ${payLabel}
                </span>
            </td>
            <td>
                <div class="action-buttons">
                    <button class="btn-action btn-confirm btn-wa-order" data-id="${safeOrderId}">
                        ${order.status === 'DONE' ? 'WA Selesai' : 'Setujui & WA'}
                    </button>
                    <button class="btn-action btn-delete btn-del-order" data-id="${safeOrderId}">Hapus</button>
                </div>
            </td>
        `;

        tr.querySelector('.btn-status-cycle').addEventListener('click', () => cycleStatus(order.id, order.status));
        tr.querySelector('.btn-wa-order').addEventListener('click', () => sendOrderWhatsApp(order.id));
        tr.querySelector('.btn-del-order').addEventListener('click', () => askDeleteOrder(order.id));
        tbody.appendChild(tr);
    });
}

// ── ADMIN APPROVAL & WA AUTOMATED INVOICE SENDER ─────────────────────────────
function sendOrderWhatsApp(id) {
    const order = allOrders.find(o => o.id === id);
    if (!order) return;

    const bahan = order.bahan_sepatu || 'Canvas';
    const mapsLink = order.maps_link ? `\nTitik GPS   : ${order.maps_link}` : '';

    let cleanPhone = (order.phone || '').replace(/[^0-9]/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '62' + cleanPhone.substring(1);

    if (order.status === 'DONE') {
        const interval = { Canvas:'28 hari', Suede:'42 hari', Leather:'56 hari', Mesh:'21 hari' }[bahan] || '28 hari';
        const doneMsg = `*PESANAN SELESAI - DOSBROS SHOES*

Halo Kak *${order.name}*, sepatu Anda pada pesanan *${order.id}* (${order.service}) telah *SELESAI* dikerjakan dan siap diantar kembali.

Rekomendasi cuci berikutnya: *${interval}* (bahan ${bahan}).

Terima kasih telah mencuci sepatu di DosbrosShoes!`;
        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(doneMsg)}`, '_blank', 'noopener');
        showToast(`Pesan WA selesai dibuka untuk ${order.name}.`);
        return;
    }

    const message = `*KONFIRMASI PESANAN - DOSBROS SHOES*

Halo Kak *${order.name}*, pesanan Anda telah *DISETUJUI & DIPROSES*.

*Detail Pesanan:*
- ID Pesanan: ${order.id}
- Layanan: ${order.service} (${bahan})
- Jadwal Jemput: ${order.pickup_date || order.dateStr}
- Alamat: ${order.address}${mapsLink}

Kurir kami akan segera menjemput sepatu Anda. Lacak status pesanan di:
${window.location.origin}`;

    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

    if (order.status === 'PENDING') {
        apiFetch(`/api/orders/${encodeURIComponent(id)}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'PROCESS' })
        }).then(() => {
            order.status = 'PROCESS';
            renderOrders(allOrders);
        }).catch(err => showToast(err.message));
    }

    window.open(waUrl, '_blank', 'noopener');
    showToast(`Pesanan ${order.id} disetujui & pesan WA dibuka.`);
}

// Cycle status murni (tanpa memaksa membuka tab WA secara tiba-tiba)
function cycleStatus(id, currentStatus) {
    const cycle = { PENDING: 'PROCESS', PROCESS: 'DONE', DONE: 'PENDING', CANCELLED: 'PENDING' };
    const newStatus = cycle[currentStatus] || 'PROCESS';
    const order = allOrders.find(o => o.id === id);

    apiFetch(`/api/orders/${encodeURIComponent(id)}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
    }).then(() => {
        if (order) { order.status = newStatus; renderOrders(allOrders); }
        showToast(`Status pesanan diubah ke ${newStatus}.`);
    }).catch(err => showToast(err.message));
}

function copyTracking(token) {
    navigator.clipboard.writeText(token).then(() => showToast('Token tracking disalin ke clipboard!'));
}

// ─────────────────────────────────────────────────────────────────────────────
// ── REVIEWS ───────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function loadReviews() {
    const tbody = document.getElementById('reviewTableBody');
    if (!tbody) return;
    apiFetch('/api/reviews')
        .then(reviews => {
            if (!reviews.length) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;padding:30px;color:#888;">Belum ada ulasan.</td></tr>`;
                return;
            }
            tbody.innerHTML = '';
            [...reviews].sort((a, b) => b.timestamp - a.timestamp).forEach(rev => {
                const date = new Date(rev.timestamp).toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' });
                const rating = Math.min(5, Math.max(1, parseInt(rev.rating, 10) || 5));
                const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${escapeHtml(rev.name)}</strong></td>
                    <td style="max-width:300px;white-space:normal;font-size:0.85rem;">${escapeHtml(rev.text)}</td>
                    <td style="color:#f59e0b;letter-spacing:2px;font-size:0.9rem;">${stars}</td>
                    <td style="font-size:0.8rem;color:#64748b;">${escapeHtml(date)}</td>
                    <td><button class="btn-action btn-delete btn-del-rev">Hapus</button></td>
                `;
                tr.querySelector('.btn-del-rev').addEventListener('click', () => deleteReview(rev.id));
                tbody.appendChild(tr);
            });
        })
        .catch(err => console.error('[ADMIN] Gagal memuat ulasan:', err));
}

function openDeleteModal(deleteKey, titleText, descText) {
    currentDeleteId = deleteKey;
    const modal = document.getElementById('deleteModal');
    if (!modal) return;
    const title = modal.querySelector('h3');
    const desc  = modal.querySelector('p');
    if (title) title.textContent = titleText;
    if (desc)  desc.textContent  = descText;
    modal.style.display = 'flex';
}

window.deleteReview = function(id) {
    openDeleteModal(
        'review_' + id,
        'Hapus Ulasan?',
        'Ulasan ini akan dihapus secara permanen dan tidak dapat dikembalikan.'
    );
};

// ─────────────────────────────────────────────────────────────────────────────
// ── KATALOG LAYANAN ───────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function loadLayanan() {
    apiFetch('/api/layanan?all=1')
        .then(data => { allLayanan = data; renderLayanan(data); })
        .catch(err => console.error('[ADMIN] Gagal memuat layanan:', err));
}

function renderLayanan(list) {
    const tbody = document.getElementById('layananTableBody');
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:40px;color:#999;">Belum ada layanan terdaftar.</td></tr>`;
        return;
    }
    tbody.innerHTML = '';
    list.forEach((l, i) => {
        const isAktif = l.aktif === 1;
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight:600;color:#94a3b8;">${i + 1}</td>
            <td style="font-weight:700;">${escapeHtml(l.nama_layanan)}</td>
            <td><span class="badge" style="background:#eff6ff;color:#2563eb;">${escapeHtml(l.kategori)}</span></td>
            <td style="font-weight:700;color:#16a34a;">Rp ${(Number(l.harga) || 0).toLocaleString('id-ID')}</td>
            <td style="font-size:0.8rem;color:#64748b;">${escapeHtml(l.estimasi)}</td>
            <td style="font-size:0.8rem;color:#64748b;max-width:200px;white-space:normal;">${escapeHtml(l.deskripsi || '-')}</td>
            <td>
                <span style="background:${isAktif?'#dcfce7':'#fee2e2'};color:${isAktif?'#16a34a':'#ef4444'};padding:3px 8px;border-radius:5px;font-size:0.75rem;font-weight:700;">
                    ${isAktif ? 'Aktif' : 'Nonaktif'}
                </span>
            </td>
            <td>
                <div class="action-buttons">
                    <button class="btn-action btn-confirm btn-edit-layanan">Edit</button>
                    <button class="btn-action btn-delete btn-toggle-layanan">${isAktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
                </div>
            </td>
        `;
        tr.querySelector('.btn-edit-layanan').addEventListener('click', () => editLayananById(l.id_layanan));
        tr.querySelector('.btn-toggle-layanan').addEventListener('click', () => toggleLayananStatus(l.id_layanan, l.aktif));
        tbody.appendChild(tr);
    });
}

window.showAddLayananForm = function() {
    document.getElementById('layananFormTitle').textContent = 'Tambah Layanan Baru';
    document.getElementById('editLayananId').value = '';
    document.getElementById('formLayananNama').value = '';
    document.getElementById('formLayananHarga').value = '';
    document.getElementById('formLayananKategori').value = 'SEPATU';
    document.getElementById('formLayananEstimasi').value = '';
    document.getElementById('formLayananDeskripsi').value = '';
    document.getElementById('layananFormWrapper').style.display = 'block';
    document.getElementById('formLayananNama').focus();
};

function editLayananById(id) {
    const l = allLayanan.find(item => item.id_layanan === id);
    if (!l) return;
    document.getElementById('layananFormTitle').textContent = 'Edit Layanan';
    document.getElementById('editLayananId').value = l.id_layanan;
    document.getElementById('formLayananNama').value = l.nama_layanan || '';
    document.getElementById('formLayananHarga').value = l.harga || 0;
    const katEl = document.getElementById('formLayananKategori');
    if (katEl) {
        const hasOpt = Array.from(katEl.options).some(o => o.value === l.kategori);
        katEl.value = hasOpt ? l.kategori : 'SEPATU';
    }
    document.getElementById('formLayananEstimasi').value = l.estimasi || '';
    document.getElementById('formLayananDeskripsi').value = l.deskripsi || '';
    document.getElementById('layananFormWrapper').style.display = 'block';
    document.getElementById('layananFormWrapper').scrollIntoView({ behavior: 'smooth' });
}

window.cancelLayananForm = function() {
    document.getElementById('layananFormWrapper').style.display = 'none';
};

window.saveLayanan = function() {
    const id       = document.getElementById('editLayananId').value;
    const nama     = document.getElementById('formLayananNama').value.trim();
    const harga    = document.getElementById('formLayananHarga').value;
    const kategori = document.getElementById('formLayananKategori').value;
    const estimasi = document.getElementById('formLayananEstimasi').value.trim();
    const deskripsi= document.getElementById('formLayananDeskripsi').value.trim();

    if (!nama || !harga) { showToast('Nama layanan dan harga wajib diisi.'); return; }

    const body = { nama_layanan: nama, harga, kategori, estimasi, deskripsi, aktif: 1 };
    const isEdit = !!id;
    const url    = isEdit ? `/api/layanan/${encodeURIComponent(id)}` : '/api/layanan';
    const method = isEdit ? 'PUT' : 'POST';

    apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(() => {
            showToast(isEdit ? 'Layanan berhasil diperbarui.' : 'Layanan berhasil ditambahkan.');
            cancelLayananForm();
            loadLayanan();
        })
        .catch(err => { console.error(err); showToast(err.message || 'Gagal menyimpan layanan.'); });
};

function toggleLayananStatus(id, currentAktif) {
    const newAktif = currentAktif === 1 ? 0 : 1;
    const label    = newAktif === 1 ? 'diaktifkan' : 'dinonaktifkan';
    apiFetch(`/api/layanan/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aktif: newAktif })
    })
    .then(() => { showToast(`Layanan berhasil ${label}.`); loadLayanan(); })
    .catch(err => { console.error(err); showToast(err.message || 'Gagal mengubah status layanan.'); });
}

// ─────────────────────────────────────────────────────────────────────────────
// ── CMS KONTEN WEBSITE ────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function loadCMSData() {
    apiFetch('/api/content')
        .then(data => {
            const setVal = (id, val) => {
                const el = document.getElementById(id);
                if (el && val !== undefined && val !== null) el.value = val;
            };
            setVal('editHeroTitle',   data.hero_title);
            setVal('editHeroDesc',    data.hero_desc);
            setVal('editPriceDeep',   data.price_deepclean);
            setVal('editPriceRepair', data.price_repair);
            setVal('editPriceRepaint',data.price_repaint);
            setVal('editTestiName1',  data.testi_name_1);
            setVal('editTestiText1',  data.testi_text_1);
            setVal('editTestiName2',  data.testi_name_2);
            setVal('editTestiText2',  data.testi_text_2);
            setVal('editTestiName3',  data.testi_name_3);
            setVal('editTestiText3',  data.testi_text_3);
            setVal('quote_1',         data.quote_1);
            setVal('editWA',          data.contact_wa);
            setVal('editAddress',     data.contact_address);

            const setPrev = (id, src) => {
                const el = document.getElementById(id);
                if (el && src) { el.src = src; el.style.display = 'block'; }
            };
            try {
                let slides = data.hero_slides;
                if (typeof slides === 'string') slides = JSON.parse(slides);
                if (Array.isArray(slides) && slides[0]) setPrev('prevHero', slides[0]);
                else if (data.hero_image) setPrev('prevHero', data.hero_image);
            } catch (e) {
                if (data.hero_image) setPrev('prevHero', data.hero_image);
            }
            setPrev('prevAbout',     data.about_img);
            setPrev('prevDeep',      data.img_deepclean);
            setPrev('prevRepair',    data.img_repair);
            setPrev('prevRepaint',   data.img_repaint);
            setPrev('prevBA_Before', data.ba_before_1);
            setPrev('prevBA_After',  data.ba_after_1);
        })
        .catch(err => console.error('[ADMIN] Gagal memuat CMS:', err));
}

async function uploadFileIfSelected(inputId, prevId) {
    const input = document.getElementById(inputId);
    if (input && input.files && input.files[0]) {
        const formData = new FormData();
        formData.append('image', input.files[0]);
        const json = await apiFetch('/api/upload', { method: 'POST', body: formData });
        return json.url || '';
    }
    const prev = document.getElementById(prevId);
    const rawSrc = prev ? (prev.getAttribute('src') || '') : '';
    if (rawSrc && (rawSrc.startsWith('http') || rawSrc.includes('/uploads') || rawSrc.startsWith('assets/'))) {
        return rawSrc;
    }
    return '';
}

window.saveCMSContent = async function() {
    const btn = document.getElementById('btnSaveCMS');
    if (!btn) return;
    btn.disabled = true;
    btn.innerHTML = '<span>Menyimpan...</span>';

    try {
        const get = id => document.getElementById(id)?.value || '';
        const newData = {
            hero_title:      get('editHeroTitle'),
            hero_desc:       get('editHeroDesc'),
            price_deepclean: get('editPriceDeep'),
            price_repair:    get('editPriceRepair'),
            price_repaint:   get('editPriceRepaint'),
            testi_name_1:    get('editTestiName1'),
            testi_text_1:    get('editTestiText1'),
            testi_name_2:    get('editTestiName2'),
            testi_text_2:    get('editTestiText2'),
            testi_name_3:    get('editTestiName3'),
            testi_text_3:    get('editTestiText3'),
            quote_1:         get('quote_1'),
            contact_wa:      get('editWA'),
            contact_address: get('editAddress'),
        };

        const heroUrl    = await uploadFileIfSelected('fileHero',     'prevHero');
        const aboutUrl   = await uploadFileIfSelected('fileAbout',    'prevAbout');
        const deepUrl    = await uploadFileIfSelected('fileDeep',     'prevDeep');
        const repairUrl  = await uploadFileIfSelected('fileRepair',   'prevRepair');
        const repaintUrl = await uploadFileIfSelected('fileRepaint',  'prevRepaint');
        const baBefUrl   = await uploadFileIfSelected('fileBA_Before','prevBA_Before');
        const baAftUrl   = await uploadFileIfSelected('fileBA_After', 'prevBA_After');

        if (heroUrl)    newData.hero_slides   = JSON.stringify([heroUrl]);
        if (aboutUrl)   newData.about_img     = aboutUrl;
        if (deepUrl)    newData.img_deepclean = deepUrl;
        if (repairUrl)  newData.img_repair    = repairUrl;
        if (repaintUrl) newData.img_repaint   = repaintUrl;
        if (baBefUrl)   newData.ba_before_1   = baBefUrl;
        if (baAftUrl)   newData.ba_after_1    = baAftUrl;

        await apiFetch('/api/content', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newData)
        });
        showToast('Konten berhasil disimpan & dipublikasikan.');
        loadCMSData();
    } catch (err) {
        console.error(err);
        showToast(err.message || 'Gagal menyimpan, coba lagi.');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>Simpan dan Tayangkan ke Website</span>';
    }
};

window.resetCMS = function() {
    loadCMSData();
    showToast('Data CMS berhasil dimuat ulang dari server.');
};

// ─────────────────────────────────────────────────────────────────────────────
// ── REKOMENDASI RULES ─────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function loadRules() {
    apiFetch('/api/recommendation/rules')
        .then(data => { allRules = data; renderRules(data); })
        .catch(err => console.error('[ADMIN] Gagal memuat rules:', err));
}

function renderRules(list) {
    const tbody = document.getElementById('ruleTableBody');
    if (!tbody) return;
    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:40px;color:#999;">Belum ada rule terdaftar.</td></tr>`;
        return;
    }
    const bahanColor = { Canvas:'#eff6ff', Suede:'#fdf4ff', Leather:'#fff7ed', Mesh:'#f0fdf4' };
    const bahanText  = { Canvas:'#2563eb', Suede:'#7c3aed', Leather:'#c2410c', Mesh:'#16a34a' };
    tbody.innerHTML = '';
    list.forEach((r, i) => {
        const bc = bahanColor[r.bahan_sepatu] || '#f8fafc';
        const bt = bahanText[r.bahan_sepatu] || '#0f172a';
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-weight:600;color:#94a3b8;">${i + 1}</td>
            <td><span class="badge" style="background:${bc};color:${bt};">${escapeHtml(r.bahan_sepatu)}</span></td>
            <td><span class="badge" style="background:#f1f5f9;color:#475569;">${escapeHtml(r.tingkat_noda)}</span></td>
            <td style="font-weight:700;font-size:0.85rem;">${escapeHtml(r.layanan_saran)}</td>
            <td style="font-weight:700;color:#16a34a;">Rp ${(Number(r.estimasi_harga) || 0).toLocaleString('id-ID')}</td>
            <td style="font-size:0.8rem;color:#64748b;max-width:220px;white-space:normal;">${escapeHtml(r.deskripsi || '-')}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-action btn-confirm btn-edit-rule">Edit</button>
                    <button class="btn-action btn-delete btn-del-rule">Hapus</button>
                </div>
            </td>
        `;
        tr.querySelector('.btn-edit-rule').addEventListener('click', () => editRuleById(r.id_rule));
        tr.querySelector('.btn-del-rule').addEventListener('click', () => deleteRule(r.id_rule));
        tbody.appendChild(tr);
    });
}

window.showAddRuleForm = function() {
    document.getElementById('ruleFormTitle').textContent = 'Tambah Aturan Baru';
    document.getElementById('editRuleId').value = '';
    document.getElementById('formRuleBahan').value = 'Canvas';
    document.getElementById('formRuleNoda').value = 'Ringan';
    document.getElementById('formRuleLayanan').value = '';
    document.getElementById('formRuleDeskripsi').value = '';
    document.getElementById('formRuleHarga').value = '';
    document.getElementById('ruleFormWrapper').style.display = 'block';
    document.getElementById('formRuleLayanan').focus();
};

function editRuleById(id) {
    const r = allRules.find(item => item.id_rule === id);
    if (!r) return;
    document.getElementById('ruleFormTitle').textContent = 'Edit Aturan';
    document.getElementById('editRuleId').value = r.id_rule;
    document.getElementById('formRuleBahan').value = r.bahan_sepatu || 'Canvas';
    document.getElementById('formRuleNoda').value = r.tingkat_noda || 'Ringan';
    document.getElementById('formRuleLayanan').value = r.layanan_saran || '';
    document.getElementById('formRuleDeskripsi').value = r.deskripsi || '';
    document.getElementById('formRuleHarga').value = r.estimasi_harga || 55000;
    document.getElementById('ruleFormWrapper').style.display = 'block';
    document.getElementById('ruleFormWrapper').scrollIntoView({ behavior: 'smooth' });
}

window.cancelRuleForm = function() {
    document.getElementById('ruleFormWrapper').style.display = 'none';
};

window.saveRule = function() {
    const id        = document.getElementById('editRuleId').value;
    const bahan     = document.getElementById('formRuleBahan').value;
    const noda      = document.getElementById('formRuleNoda').value;
    const layanan   = document.getElementById('formRuleLayanan').value.trim();
    const deskripsi = document.getElementById('formRuleDeskripsi').value.trim();
    const harga     = document.getElementById('formRuleHarga').value;

    if (!layanan) { showToast('Layanan saran wajib diisi.'); return; }

    const body   = { bahan_sepatu: bahan, tingkat_noda: noda, layanan_saran: layanan, deskripsi, estimasi_harga: harga };
    const isEdit = !!id;
    const url    = isEdit ? `/api/recommendation/rules/${encodeURIComponent(id)}` : '/api/recommendation/rules';
    const method = isEdit ? 'PUT' : 'POST';

    apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(() => {
            showToast(isEdit ? 'Aturan diperbarui.' : 'Aturan baru ditambahkan.');
            cancelRuleForm();
            loadRules();
        })
        .catch(err => { console.error(err); showToast(err.message || 'Gagal menyimpan aturan.'); });
};

function deleteRule(id) {
    openDeleteModal(
        'rule_' + id,
        'Hapus Aturan Rekomendasi?',
        'Aturan rekomendasi ini akan dihapus secara permanen dari sistem.'
    );
}

// ─────────────────────────────────────────────────────────────────────────────
// ── STATISTIK ─────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function loadStats() {
    apiFetch('/api/stats')
        .then(data => {
            const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val ?? '-'; };
            setVal('statTotal',   data.total_orders);
            setVal('statToday',   data.today_orders);
            setVal('statDone',    data.done_orders);
            setVal('statProcess', data.process_orders);
            setVal('statPending', data.pending_orders);
            setVal('statLayanan', data.total_layanan);

            const chart = document.getElementById('topServicesChart');
            if (chart && data.top_services && data.top_services.length) {
                const maxCount = Math.max(...data.top_services.map(s => s.count));
                chart.innerHTML = data.top_services.map((s, i) => `
                    <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;padding:12px 16px;background:#f8fafc;border-radius:10px;">
                        <div style="font-weight:800;color:#94a3b8;width:24px;text-align:center;">#${i + 1}</div>
                        <div style="flex:1;">
                            <div style="font-weight:700;font-size:0.9rem;margin-bottom:6px;">${escapeHtml(s.service)}</div>
                            <div style="height:6px;background:#e2e8f0;border-radius:3px;overflow:hidden;">
                                <div style="height:100%;width:${Math.round(s.count / maxCount * 100)}%;background:linear-gradient(90deg,#2563eb,#10b981);border-radius:3px;"></div>
                            </div>
                        </div>
                        <div style="font-weight:800;font-size:1.1rem;color:#0f172a;min-width:40px;text-align:right;">${Number(s.count) || 0}</div>
                    </div>
                `).join('');
            } else if (chart) {
                chart.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:40px;">Belum ada data pesanan untuk ditampilkan.</div>`;
            }
        })
        .catch(err => console.error('[ADMIN] Gagal memuat statistik:', err));

    loadMaintenanceDue();
}

// ── PREDICTIVE MAINTENANCE REMINDER PANEL ─────────────────────────────────────
function loadMaintenanceDue() {
    const container = document.getElementById('maintenanceDueList');
    if (!container) return;

    apiFetch('/api/maintenance/due')
        .then(list => {
            allMaintenanceDue = list;
            if (!list.length) {
                container.innerHTML = `<div style="text-align:center;color:#94a3b8;padding:30px;">Tidak ada pelanggan yang perlu diingatkan saat ini.</div>`;
                return;
            }
            container.innerHTML = '';
            list.forEach(item => {
                const isOverdue = item.status_reminder === 'OVERDUE';
                const color     = isOverdue ? '#ef4444' : '#f59e0b';
                const bg        = isOverdue ? '#fef2f2' : '#fffbeb';
                const label     = isOverdue
                    ? `Terlambat ${Math.abs(item.days_remaining)} hari`
                    : `${item.days_remaining} hari lagi`;
                const badgeText = isOverdue ? '[OVERDUE]' : '[SOON]';

                const row = document.createElement('div');
                row.style.cssText = `display:flex;align-items:center;gap:16px;margin-bottom:12px;padding:14px 16px;background:${bg};border-radius:10px;border-left:4px solid ${color};`;
                row.innerHTML = `
                    <span style="font-size:0.72rem;font-weight:800;color:${color};padding:3px 6px;background:white;border-radius:4px;">${badgeText}</span>
                    <div style="flex:1;min-width:0;">
                        <div style="font-weight:700;font-size:0.9rem;color:#0f172a;">${escapeHtml(item.customer_name)}</div>
                        <div style="font-size:0.78rem;color:#64748b;">
                            ${escapeHtml(item.bahan_sepatu)} &middot; ${escapeHtml(item.treatment_done)} &middot; Selesai: ${escapeHtml(item.tanggal_selesai)}
                        </div>
                        <div style="font-size:0.78rem;font-weight:700;color:${color};margin-top:2px;">
                            Jadwal berikutnya: ${escapeHtml(item.next_reminder_date)} (${escapeHtml(label)})
                        </div>
                    </div>
                    <button class="btn-send-maint-wa"
                        style="background:${color};color:white;border:none;padding:9px 14px;border-radius:8px;font-size:0.78rem;font-weight:700;cursor:pointer;white-space:nowrap;min-width:90px;">
                        Kirim Reminder
                    </button>
                `;
                row.querySelector('.btn-send-maint-wa').addEventListener('click', () => sendMaintenanceWAById(item.id));
                container.appendChild(row);
            });
        })
        .catch(err => {
            if (container) container.innerHTML = `<div style="color:#94a3b8;padding:20px;">Gagal memuat data maintenance.</div>`;
            console.error('[ADMIN] Gagal memuat maintenance due:', err);
        });
}

function sendMaintenanceWAById(id) {
    const item = allMaintenanceDue.find(m => m.id === id);
    if (!item) return;

    const message = `*PENGINGAT PERAWATAN - DOSBROS SHOES*

Halo Kak *${item.customer_name}*, sepatu *${item.bahan_sepatu}* Anda sudah mendekati jadwal perawatan berikutnya (${item.next_reminder_date}).

Pesan perawatan kembali di:
${window.location.origin}

Terima kasih!`;

    let cleanPhone = (item.customer_phone || '').replace(/\D/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = '62' + cleanPhone.slice(1);
    if (!cleanPhone.startsWith('62')) cleanPhone = '62' + cleanPhone;

    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');

    apiFetch(`/api/maintenance/${encodeURIComponent(id)}/remind`, { method: 'PUT' })
        .then(() => { showToast(`Reminder WA dikirim ke ${item.customer_name}.`); loadMaintenanceDue(); })
        .catch(err => { console.error(err); showToast(err.message || 'Gagal menandai reminder.'); });
}

// ── HAPUS PESANAN / ULASAN / RULE (MODAL TERPADU) ─────────────────────────────

function askDeleteOrder(id) {
    openDeleteModal(
        id,
        'Hapus Pesanan?',
        'Pesanan ini akan dihapus secara permanen dan tidak dapat dikembalikan.'
    );
}

window.closeDeleteModal = function() {
    const modal = document.getElementById('deleteModal');
    if (modal) modal.style.display = 'none';
    currentDeleteId = null;
};

window.confirmDeleteOrder = function() {
    if (!currentDeleteId) return;
    const key = String(currentDeleteId);

    if (key.startsWith('review_')) {
        const reviewId = key.slice('review_'.length);
        apiFetch('/api/reviews/' + encodeURIComponent(reviewId), { method: 'DELETE' })
            .then(() => {
                closeDeleteModal();
                loadReviews();
                showToast('Ulasan berhasil dihapus.');
            })
            .catch(err => { console.error(err); showToast(err.message || 'Gagal menghapus ulasan.'); });
    } else if (key.startsWith('rule_')) {
        const ruleId = key.slice('rule_'.length);
        apiFetch('/api/recommendation/rules/' + encodeURIComponent(ruleId), { method: 'DELETE' })
            .then(() => {
                closeDeleteModal();
                loadRules();
                showToast('Aturan rekomendasi berhasil dihapus.');
            })
            .catch(err => { console.error(err); showToast(err.message || 'Gagal menghapus aturan.'); });
    } else {
        apiFetch('/api/orders/' + encodeURIComponent(key), { method: 'DELETE' })
            .then(() => {
                closeDeleteModal();
                showToast('Pesanan berhasil dihapus.');
            })
            .catch(err => { console.error(err); showToast(err.message || 'Gagal menghapus pesanan.'); });
    }
};

// ─────────────────────────────────────────────────────────────────────────────
// ── TOAST NOTIFICATION ────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

function showToast(msg) {
    const old = document.querySelector('.premium-toast');
    if (old) old.remove();
    const toast = document.createElement('div');
    toast.className = 'premium-toast';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('show'), 50);
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, 3500);
}

// ─────────────────────────────────────────────────────────────────────────────
// ── DOM CONTENT LOADED ────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', function() {

    // Verifikasi sesi admin langsung ke server (tidak percaya localStorage mentah)
    fetch('/api/auth/me', { credentials: 'same-origin' })
        .then(r => r.ok ? r.json() : null)
        .then(session => {
            if (session && session.authenticated) {
                showDashboard(session.nama_admin);
            } else {
                localStorage.removeItem('admin_session');
                showLoginScreen();
            }
        })
        .catch(() => showLoginScreen());

    // Form login via API
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', function(e) {
            e.preventDefault();
            const user     = document.getElementById('username').value.trim();
            const pass     = document.getElementById('password').value;
            const errMsg   = document.getElementById('errorMsg');
            const loginBtn = document.getElementById('loginBtn');

            if (errMsg) errMsg.textContent = '';
            if (loginBtn) { loginBtn.disabled = true; loginBtn.textContent = 'Memeriksa...'; }

            fetch('/api/auth/login', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: user, password: pass })
            })
            .then(r => r.json())
            .then(data => {
                if (data.success) {
                    showDashboard(data.nama_admin);
                } else {
                    if (errMsg) errMsg.textContent = data.message || 'Login gagal.';
                    if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = 'Login Masuk'; }
                }
            })
            .catch(() => {
                if (errMsg) errMsg.textContent = 'Server tidak dapat dijangkau. Pastikan server aktif.';
                if (loginBtn) { loginBtn.disabled = false; loginBtn.textContent = 'Login Masuk'; }
            });
        });
    }

    // Toggle password visibility
    const togglePassword = document.getElementById('togglePassword');
    if (togglePassword) {
        togglePassword.addEventListener('click', function() {
            const input     = document.getElementById('password');
            const eyeOpen   = document.getElementById('eyeOpen');
            const eyeClosed = document.getElementById('eyeClosed');
            const isPass    = input.type === 'password';
            input.type = isPass ? 'text' : 'password';
            if (eyeOpen)   eyeOpen.style.display   = isPass ? 'none'  : 'block';
            if (eyeClosed) eyeClosed.style.display = isPass ? 'block' : 'none';
        });
    }

    // Logout (hancurkan sesi di server & bersihkan cookie)
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', function() {
            if (sseConnection) sseConnection.close();
            localStorage.removeItem('admin_session');
            fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
                .finally(() => window.location.reload());
        });
    }

    // Confirm delete button di modal
    const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
    if (confirmDeleteBtn) {
        confirmDeleteBtn.addEventListener('click', window.confirmDeleteOrder);
    }

    // Preview gambar saat file dipilih di CMS
    [
        ['fileHero',     'prevHero'],
        ['fileAbout',    'prevAbout'],
        ['fileDeep',     'prevDeep'],
        ['fileRepair',   'prevRepair'],
        ['fileRepaint',  'prevRepaint'],
        ['fileBA_Before','prevBA_Before'],
        ['fileBA_After', 'prevBA_After'],
    ].forEach(([inputId, prevId]) => {
        const input = document.getElementById(inputId);
        if (!input) return;
        input.addEventListener('change', function() {
            if (!this.files[0]) return;
            const reader = new FileReader();
            reader.onload = e => {
                const prev = document.getElementById(prevId);
                if (prev) { prev.src = e.target.result; prev.style.display = 'block'; }
            };
            reader.readAsDataURL(this.files[0]);
        });
    });

    // Mobile Drawer Sidebar handlers
    const mobileMenuBtn   = document.getElementById('mobileMenuBtn');
    const closeSidebarBtn = document.getElementById('closeSidebarBtn');
    const sidebarBackdrop = document.getElementById('sidebarBackdrop');
    if (mobileMenuBtn)   mobileMenuBtn.addEventListener('click', openMobileSidebar);
    if (closeSidebarBtn) closeSidebarBtn.addEventListener('click', closeMobileSidebar);
    if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', closeMobileSidebar);
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') closeMobileSidebar();
    });

    // Search/Filter pesanan
    const searchInput = document.getElementById('orderSearch');
    if (searchInput) {
        searchInput.addEventListener('keyup', function() {
            const q = this.value.toLowerCase();
            const filtered = allOrders.filter(o =>
                (o.name    || '').toLowerCase().includes(q) ||
                (o.email   || '').toLowerCase().includes(q) ||
                (o.service || '').toLowerCase().includes(q) ||
                (o.phone   || '').toLowerCase().includes(q) ||
                (o.address || '').toLowerCase().includes(q)
            );
            renderOrders(filtered);
        });
    }
});
