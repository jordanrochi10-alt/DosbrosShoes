// script.js — DosbrosShoes Frontend Application
// Fitur: Smart Recommendation, Shipping Estimator, Real-Time Tracking,
//        Predictive Maintenance Reminder, Shoe Care Tips Digital Card
// Minimalist, Professional — No browser alert/confirm
// ─────────────────────────────────────────────────────────────────────────────

// ── SHOE CARE TIPS DATABASE (Inovasi #3: Digital Care Card) ──────────────────
// Panduan merawat sepatu per bahan — ditampilkan setelah pesanan selesai
const SHOE_CARE_TIPS = {
    Canvas: {
        icon: 'CANVAS',
        warna: '#2563eb',
        bgColor: '#eff6ff',
        borderColor: '#bfdbfe',
        tips: [
            'Simpan di tempat sejuk dan tidak lembab — hindari paparan sinar matahari langsung.',
            'Gunakan sikat lembut berbulu halus untuk membersihkan noda ringan secara berkala.',
            'Masukkan shoe tree atau kertas pengganjal agar bentuk tetap terjaga saat disimpan.',
            'Semprotkan shoe protector spray setelah dicuci untuk melindungi dari kotoran baru.',
            'Hindari mencuci mesin — bahan canvas bisa menyusut dan warna cepat pudar.',
        ]
    },
    Suede: {
        icon: 'SUEDE',
        warna: '#7c3aed',
        bgColor: '#fdf4ff',
        borderColor: '#e9d5ff',
        tips: [
            'Gunakan suede brush berbulu kaku untuk mengembalikan tekstur bulu suede yang kusut.',
            'Jauhkan dari air dan hujan — suede sangat mudah rusak bila terkena basah berlebih.',
            'Simpan dalam dust bag kain, bukan plastik, agar bahan tetap bisa "bernafas".',
            'Gunakan suede eraser khusus untuk menghilangkan noda kering tanpa merusak bulu.',
            'Rutin semprotkan suede waterproof protector minimal setiap 2 minggu sekali.',
        ]
    },
    Leather: {
        icon: 'LEATHER',
        warna: '#c2410c',
        bgColor: '#fff7ed',
        borderColor: '#fed7aa',
        tips: [
            'Oleskan leather conditioner setiap 3-4 minggu untuk menjaga kelembaban alami kulit.',
            'Gunakan shoe tree kayu cedar — menyerap kelembaban dan menjaga bentuk sepatu.',
            'Lap dengan kain microfiber lembab untuk membersihkan debu sebelum disimpan.',
            'Simpan di tempat berventilasi, jauh dari sumber panas langsung seperti radiator.',
            'Gunakan shoe cream senada warna untuk menyamarkan goresan kecil pada permukaan kulit.',
        ]
    },
    Mesh: {
        icon: 'MESH',
        warna: '#16a34a',
        bgColor: '#f0fdf4',
        borderColor: '#bbf7d0',
        tips: [
            'Bersihkan kotoran kering terlebih dahulu dengan kuas lembut sebelum terkena air.',
            'Cuci tangan dengan air dingin dan sabun lembut — mesin cuci bisa merusak anyaman mesh.',
            'Jemur di tempat teduh dengan bantuan shoe tree agar bentuk kaki tetap terjaga.',
            'Hindari menggunakan sikat keras yang bisa merusak serat mesh yang halus.',
            'Gunakan odor absorber di dalam sepatu setelah digunakan untuk mencegah bau tidak sedap.',
        ]
    },
};

// Interval rekomendasi perawatan per bahan (harus sinkron dengan server)
const MAINTENANCE_INTERVALS_LABEL = {
    Canvas:  '4 minggu (28 hari)',
    Leather: '8 minggu (56 hari)',
    Suede:   '6 minggu (42 hari)',
    Mesh:    '3 minggu (21 hari)',
};

// ── TOAST NOTIFICATION ────────────────────────────────────────────────────────
function showNotif(msg, type = 'success') {
    const old = document.querySelector('.site-toast');
    if (old) old.remove();
    const colors = {
        success: { bg: '#f0fdf4', border: '#16a34a', text: '#166534' },
        error:   { bg: '#fef2f2', border: '#ef4444', text: '#991b1b' },
        info:    { bg: '#eff6ff', border: '#2563eb', text: '#1e40af' },
        warning: { bg: '#fffbeb', border: '#f59e0b', text: '#92400e' },
    };
    const c = colors[type] || colors.info;
    const toast = document.createElement('div');
    toast.className = 'site-toast';
    toast.style.cssText = `
        position:fixed; top:24px; right:24px; z-index:9999;
        background:${c.bg}; color:${c.text}; border:1px solid ${c.border};
        padding:14px 20px; border-radius:10px; font-size:0.875rem; font-weight:600;
        box-shadow:0 8px 24px rgba(0,0,0,0.12); max-width:360px;
        transform:translateY(-10px); opacity:0; transition:all 0.3s ease;
    `;
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => { toast.style.transform = 'translateY(0)'; toast.style.opacity = '1'; }, 20);
    setTimeout(() => {
        toast.style.transform = 'translateY(-10px)'; toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 4500);
}

// ── DRAFT PERSISTENCE & POPUP MODAL SYSTEM ───────────────────────────────────
const DRAFT_KEY_STORAGE = 'dosbros_draft_key';
const DRAFT_DATA_STORAGE = 'dosbros_draft_data';
let draftSaveTimer = null;
let pickupMapInstance = null;
let pickupMarkerInstance = null;

function getDraftKey() {
    let key = localStorage.getItem(DRAFT_KEY_STORAGE);
    if (!key) {
        key = 'drf-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
        localStorage.setItem(DRAFT_KEY_STORAGE, key);
    }
    return key;
}

function collectOrderDraft() {
    return {
        draft_key:      getDraftKey(),
        name:           document.getElementById('name')?.value || '',
        email:          document.getElementById('email')?.value || '',
        phone:          document.getElementById('phone')?.value || '',
        service:        document.getElementById('service')?.value || '',
        bahan_sepatu:   document.getElementById('bahanSepatu')?.value || 'Canvas',
        address_area:   document.getElementById('addressArea')?.value || '',
        address_detail: document.getElementById('addressDetail')?.value || '',
        lat:            document.getElementById('latInput')?.value || null,
        lng:            document.getElementById('lngInput')?.value || null,
        maps_link:      document.getElementById('mapsLinkInput')?.value || null
    };
}

function saveOrderDraft(immediate = false) {
    const payload = collectOrderDraft();
    try { localStorage.setItem(DRAFT_DATA_STORAGE, JSON.stringify(payload)); } catch(e) {}

    const indicator = document.getElementById('draftSaveIndicator');
    const sendToServer = (useKeepalive = false) => {
        fetch('/api/order-draft', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            keepalive: useKeepalive
        }).then(() => {
            if (indicator) indicator.textContent = 'Draft tersimpan otomatis';
        }).catch(() => {});
    };

    if (immediate) {
        clearTimeout(draftSaveTimer);
        sendToServer(true);
    } else {
        if (indicator) indicator.textContent = 'Menyimpan draft...';
        clearTimeout(draftSaveTimer);
        draftSaveTimer = setTimeout(() => sendToServer(false), 450);
    }
}

function applyDraftToForm(draft, preserveService = false) {
    if (!draft) return;
    const setIf = (id, val) => {
        const el = document.getElementById(id);
        if (el && val) el.value = val;
    };
    setIf('name', draft.name);
    setIf('email', draft.email);
    setIf('phone', draft.phone);
    if (!preserveService && draft.service) setIf('service', draft.service);
    if (draft.bahan_sepatu) setIf('bahanSepatu', draft.bahan_sepatu);
    setIf('addressArea', draft.address_area);
    setIf('addressDetail', draft.address_detail);
    if (draft.lat && draft.lng) {
        setIf('latInput', draft.lat);
        setIf('lngInput', draft.lng);
        setIf('mapsLinkInput', draft.maps_link || `https://maps.google.com/?q=${draft.lat},${draft.lng}`);
        updatePickupMapPin(parseFloat(draft.lat), parseFloat(draft.lng), false);
    }
    const phoneEl = document.getElementById('phone');
    if (phoneEl && phoneEl.value) phoneEl.dispatchEvent(new Event('input'));
}

function restoreOrderDraft(preserveService = false) {
    try {
        const local = JSON.parse(localStorage.getItem(DRAFT_DATA_STORAGE) || 'null');
        if (local) applyDraftToForm(local, preserveService);
    } catch(e) {}

    fetch(`/api/order-draft/${encodeURIComponent(getDraftKey())}`)
        .then(r => r.json())
        .then(dbDraft => {
            if (dbDraft && dbDraft.draft_key) {
                applyDraftToForm(dbDraft, preserveService);
                const indicator = document.getElementById('draftSaveIndicator');
                if (indicator && (dbDraft.name || dbDraft.phone || dbDraft.email || dbDraft.address_detail)) {
                    indicator.textContent = 'Data sebelumnya dipulihkan';
                }
            }
        })
        .catch(() => {});
}

function clearOrderDraft() {
    clearTimeout(draftSaveTimer);
    try { localStorage.removeItem(DRAFT_DATA_STORAGE); } catch(e) {}
    fetch(`/api/order-draft/${encodeURIComponent(getDraftKey())}`, { method: 'DELETE' }).catch(() => {});
    const indicator = document.getElementById('draftSaveIndicator');
    if (indicator) indicator.textContent = '';
}

function updatePickupMapPin(lat, lng, shouldGeocode = true) {
    if (!pickupMapInstance || !pickupMarkerInstance || isNaN(lat) || isNaN(lng)) return;
    pickupMarkerInstance.setLatLng([lat, lng]);
    pickupMapInstance.setView([lat, lng], 16, { animate: true });

    const latIn = document.getElementById('latInput');
    const lngIn = document.getElementById('lngInput');
    const mapsIn = document.getElementById('mapsLinkInput');
    if (latIn) latIn.value = lat;
    if (lngIn) lngIn.value = lng;
    if (mapsIn) mapsIn.value = `https://maps.google.com/?q=${lat},${lng}`;

    if (shouldGeocode) reverseGeocodeAndFill(lat, lng);
}

function reverseGeocodeAndFill(lat, lng) {
    const areaField = document.getElementById('addressArea');
    const notice = document.getElementById('gpsStatusNotice');
    if (notice) {
        notice.style.display = 'block';
        notice.className = 'gps-notice-box info';
        notice.textContent = 'Mengambil alamat dari titik pin peta...';
    }
    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
        .then(r => r.json())
        .then(data => {
            const detected = (data && data.display_name)
                ? data.display_name
                : `Titik Pin Maps (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
            if (areaField) areaField.value = detected;
            if (notice) {
                notice.className = 'gps-notice-box success';
                notice.textContent = 'Titik lokasi terkunci. Lengkapi Detail Alamat & Patokan pada kolom 2.';
            }
            saveOrderDraft();
        })
        .catch(() => {
            if (areaField && !areaField.value) areaField.value = `Koordinat (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
            if (notice) {
                notice.className = 'gps-notice-box success';
                notice.textContent = `Koordinat dikunci (${lat.toFixed(4)}, ${lng.toFixed(4)}). Lengkapi Detail Alamat pada kolom 2.`;
            }
            saveOrderDraft();
        });
}

function initPickupMap() {
    const mapEl = document.getElementById('pickupMap');
    if (!mapEl || typeof L === 'undefined') return;

    if (!pickupMapInstance) {
        const savedLat = parseFloat(document.getElementById('latInput')?.value) || -6.3025;
        const savedLng = parseFloat(document.getElementById('lngInput')?.value) || 106.7350;

        pickupMapInstance = L.map('pickupMap', { zoomControl: true }).setView([savedLat, savedLng], 15);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap'
        }).addTo(pickupMapInstance);

        pickupMarkerInstance = L.marker([savedLat, savedLng], { draggable: true }).addTo(pickupMapInstance);

        pickupMarkerInstance.on('dragend', () => {
            const pos = pickupMarkerInstance.getLatLng();
            updatePickupMapPin(pos.lat, pos.lng, true);
        });

        pickupMapInstance.on('click', (e) => {
            updatePickupMapPin(e.latlng.lat, e.latlng.lng, true);
        });
    }

    setTimeout(() => {
        if (pickupMapInstance) pickupMapInstance.invalidateSize();
    }, 320);
}

window.openModal = function(id, options = {}) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        setTimeout(() => modal.classList.add('active'), 10);

        if (id === 'orderModal') {
            restoreOrderDraft(Boolean(options.preserveService));
            initPickupMap();
        }
    }
};

window.closeModal = function(id) {
    const modal = document.getElementById(id);
    if (modal) {
        if (id === 'orderModal') {
            saveOrderDraft(true);
        }
        modal.classList.remove('active');
        setTimeout(() => {
            modal.style.display = 'none';
            document.body.style.overflow = '';

            if (id === 'orderModal') {
                const errBox = document.getElementById('orderErrorBox');
                if (errBox) { errBox.style.display = 'none'; errBox.innerHTML = ''; }
            } else if (id === 'recommendationModal') {
                const resBox = document.getElementById('recommendationResult');
                if (resBox) { resBox.style.display = 'none'; resBox.innerHTML = ''; }
            } else if (id === 'trackingModal') {
                const trackRes = document.getElementById('trackingResultModal');
                if (trackRes) { trackRes.style.display = 'none'; trackRes.innerHTML = ''; }
                const ongkirRes = document.getElementById('ongkirResult');
                if (ongkirRes) { ongkirRes.style.display = 'none'; ongkirRes.innerHTML = ''; }
                const searchIn = document.getElementById('ongkirSearchInput');
                if (searchIn) searchIn.value = '';
            }
        }, 300);
    }
};

window.switchModalTab = function(tabId) {
    document.querySelectorAll('.modal-tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.modal-tab-pane').forEach(pane => pane.style.display = 'none');

    const targetPane = document.getElementById(tabId);
    if (targetPane) targetPane.style.display = 'block';

    const btns = document.querySelectorAll('.modal-tab-btn');
    if (tabId === 'tabTracking' && btns[0]) btns[0].classList.add('active');
    if (tabId === 'tabRiwayat'  && btns[1]) {
        btns[1].classList.add('active');
        window.renderOrderHistory(true);
    }
    if (tabId === 'tabOngkir'   && btns[2]) btns[2].classList.add('active');
};

// ── RIWAYAT PEMESANAN PELANGGAN (LocalStorage + Live Sync Server) ─────────────
const ORDER_HISTORY_STORAGE = 'dosbros_order_history';
let successTimer = null;
let successCountdownInterval = null;

window.tutupPopupSukses = function() {
    clearTimeout(successTimer);
    clearInterval(successCountdownInterval);
    const overlay = document.getElementById('successOverlay');
    if (overlay) overlay.style.display = 'none';
    window.closeModal('orderModal');
};

function saveOrderToHistory(orderObj) {
    try {
        const existing = JSON.parse(localStorage.getItem(ORDER_HISTORY_STORAGE) || '[]');
        const filtered = existing.filter(item => item.id !== orderObj.id);
        filtered.unshift(orderObj);
        localStorage.setItem(ORDER_HISTORY_STORAGE, JSON.stringify(filtered.slice(0, 15)));
    } catch(e) {}
}

window.lacakDariRiwayat = function(token) {
    window.openModal('trackingModal');
    window.switchModalTab('tabTracking');
    const inp = document.getElementById('trackingTokenInput');
    if (inp) inp.value = token;
    setTimeout(() => window.lacakStatusQR(), 120);
};

window.renderOrderHistory = async function(refreshFromServer = false) {
    let history = [];
    try {
        history = JSON.parse(localStorage.getItem(ORDER_HISTORY_STORAGE) || '[]');
    } catch(e) { history = []; }

    if (refreshFromServer && history.length > 0) {
        await Promise.all(history.map(async (item) => {
            try {
                const res = await fetch(`/api/tracking/${encodeURIComponent(item.tracking_token || item.id)}`);
                if (res.ok) {
                    const live = await res.json();
                    item.status = live.current_status || item.status;
                }
            } catch(e) {}
        }));
        try { localStorage.setItem(ORDER_HISTORY_STORAGE, JSON.stringify(history)); } catch(e) {}
    }

    const section = document.getElementById('riwayatSection');
    const sectionList = document.getElementById('orderHistorySectionList');
    const modalList = document.getElementById('orderHistoryModalList');

    const statusMap = {
        PENDING: { label: 'Menunggu Penjemputan', color: '#b45309', bg: '#fef3c7' },
        PROCESS: { label: 'Sedang Dikerjakan',    color: '#1d4ed8', bg: '#dbeafe' },
        DONE:    { label: 'Selesai',              color: '#047857', bg: '#d1fae5' }
    };

    const cardsHtml = history.map(item => {
        const st = statusMap[item.status] || { label: item.status || 'PENDING', color: '#475569', bg: '#f1f5f9' };
        const token = item.tracking_token || `TRK-${item.id}`;
        return `
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
                    <span style="font-family:monospace;font-size:0.75rem;color:#475569;font-weight:600;">${item.id}</span>
                    <span style="font-size:0.72rem;font-weight:700;padding:3px 9px;border-radius:6px;background:${st.bg};color:${st.color};">${st.label}</span>
                </div>
                <div style="font-weight:700;font-size:0.95rem;color:#0f172a;margin-bottom:4px;">${item.service}</div>
                <div style="font-size:0.8rem;color:#64748b;margin-bottom:10px;">${item.dateStr || ''} &bull; ${item.name}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:8px;border-top:1px solid #e2e8f0;">
                    <span style="font-size:0.74rem;color:#64748b;">Kode: ${token}</span>
                    <button type="button" onclick="lacakDariRiwayat('${token}')" style="background:#0f172a;color:#ffffff;border:none;padding:6px 12px;border-radius:6px;font-size:0.76rem;font-weight:600;cursor:pointer;">Lacak Status</button>
                </div>
            </div>
        `;
    }).join('');

    if (section && sectionList) {
        if (history.length > 0) {
            section.style.display = 'block';
            sectionList.innerHTML = cardsHtml;
        } else {
            section.style.display = 'none';
        }
    }

    if (modalList) {
        modalList.innerHTML = history.length > 0
            ? cardsHtml
            : '<div style="text-align:center;padding:28px 16px;color:#64748b;font-size:0.86rem;">Belum ada riwayat pemesanan di perangkat ini.</div>';
    }
};

document.addEventListener('click', (e) => {
    if (e.target.classList && e.target.classList.contains('custom-modal-backdrop')) {
        window.closeModal(e.target.id);
    }
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.custom-modal-backdrop.active').forEach(m => window.closeModal(m.id));
    }
});

function resolveServiceOption(serviceName) {
    const dd = document.getElementById('service');
    if (!dd) return null;
    const target = (serviceName || '').trim();
    if (!target) return null;

    const opts = Array.from(dd.options);
    let match = opts.find(o => o.value === target);
    if (match) return match;

    const cleanTarget = target.toLowerCase().replace(/[^a-z0-9]/g, '');
    match = opts.find(o => {
        const cleanOpt = o.value.toLowerCase().replace(/[^a-z0-9]/g, '');
        return cleanOpt && (cleanOpt.includes(cleanTarget) || cleanTarget.includes(cleanOpt));
    });
    if (match) return match;

    // Fallback alias untuk nama lama / hasil rekomendasi
    const lower = target.toLowerCase();
    if (lower.includes('deep') || lower.includes('fast') || lower.includes('suede') || lower.includes('unyellow')) {
        return opts.find(o => o.value === 'DEEPCLEAN') || null;
    }
    if (lower.includes('repaint')) return opts.find(o => o.value === 'REPAINT') || null;
    if (lower.includes('repair') || lower.includes('glue')) return opts.find(o => o.value === 'REPAIR') || null;
    if (lower.includes('sameday')) return opts.find(o => o.value === 'SAMEDAY') || null;
    if (lower.includes('nextday')) return opts.find(o => o.value === 'NEXTDAY') || null;
    if (lower.includes('5')) return opts.find(o => o.value === 'PAKET 5 (FREE 1)') || null;
    if (lower.includes('family') || lower.includes('10')) return opts.find(o => o.value === 'PAKET FAMILY') || null;
    return null;
}

window.selectService = function(serviceName) {
    window.openModal('orderModal', { preserveService: true });

    const dd = document.getElementById('service');
    const match = resolveServiceOption(serviceName);

    if (dd && match) {
        dd.value = match.value;
        saveOrderDraft();
        // Efek visual lembut penanda bahwa layanan otomatis terpilih
        dd.style.borderColor = '#10b981';
        dd.style.background = '#f0fdf4';
        setTimeout(() => {
            dd.style.borderColor = '';
            dd.style.background = '';
        }, 1200);
    }
};


// ── RECOMMENDATION WIZARD ─────────────────────────────────────────────────────
window.hitungRekomendasiTreatment = function() {
    const bahan = document.getElementById('recBahan')?.value || 'Canvas';
    const noda  = document.getElementById('recNoda')?.value  || 'Ringan';
    const btn   = document.querySelector('[onclick="hitungRekomendasiTreatment()"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Menganalisis...'; }

    fetch('/api/recommendation', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bahan, noda })
    })
    .then(r => r.json())
    .then(data => {
        const resEl = document.getElementById('recommendationResult');
        if (resEl) {
            resEl.style.display = 'block';
            resEl.innerHTML = `
                <div style="background:#f8fafc;border:1px solid #cbd5e1;border-left:4px solid #2563eb;padding:20px;border-radius:8px;margin-top:20px;">
                    <span style="font-size:0.7rem;font-weight:700;color:#2563eb;text-transform:uppercase;letter-spacing:0.8px;">Hasil Rekomendasi Sistem</span>
                    <h4 style="color:#0f172a;font-size:1rem;margin:6px 0 8px;">${data.layanan_saran}</h4>
                    <p style="color:#475569;font-size:0.875rem;line-height:1.6;margin-bottom:14px;">${data.deskripsi}</p>
                    ${data.estimasi_harga ? `<div style="font-size:0.8rem;color:#16a34a;font-weight:700;margin-bottom:14px;">Estimasi: Rp ${data.estimasi_harga.toLocaleString('id-ID')}</div>` : ''}
                    <button onclick="pilihPaketSaran('${data.layanan_saran}')"
                        style="background:#0f172a;color:#fff;border:none;padding:9px 18px;border-radius:6px;font-size:0.85rem;font-weight:600;cursor:pointer;">
                        Gunakan Paket Ini
                    </button>
                </div>
            `;
        }
    })
    .catch(() => showNotif('Gagal terhubung ke server rekomendasi.', 'error'))
    .finally(() => { if (btn) { btn.disabled = false; btn.textContent = 'Dapatkan Rekomendasi'; } });
};

window.pilihPaketSaran = function(namaLayanan) {
    window.closeModal('recommendationModal');
    setTimeout(() => {
        window.selectService(namaLayanan);
        showNotif(`Paket "${namaLayanan}" dipilih. Silakan lengkapi data pemesanan.`, 'success');
    }, 200);
};

// ── CITY DATABASE (SELURUH KOTA DI INDONESIA — AUTOCOMPLETE TIX ID) ───────────
const CITY_DATABASE = [
    // Area Coverage Kurir Internal (FREE)
    { name: 'Tangerang Selatan', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Tangerang Kota', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Jakarta Selatan', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Jakarta Barat', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Jakarta Timur', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Jakarta Pusat', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Jakarta Utara', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Kota Bogor', category: 'FREE', label: 'FREE Internal Courier' },
    { name: 'Kota Depok', category: 'FREE', label: 'FREE Internal Courier' },

    // Jabodetabek Luar Coverage (Ekspedisi / Paxel)
    { name: 'Kota Bekasi', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kabupaten Bekasi (Cikarang)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kabupaten Bogor (Cibinong)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kabupaten Tangerang (Tigaraksa / Cikupa)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Jawa Barat
    { name: 'Kota Bandung', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kabupaten Bandung (Soreang)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Cimahi', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Cirebon', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Tasikmalaya', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Sukabumi', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Banjar', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Karawang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Purwakarta', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Subang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Garut', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Cianjur', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Sumedang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Indramayu', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Majalengka', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kuningan', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Ciamis', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Banten
    { name: 'Kota Serang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Cilegon', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Pandeglang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Lebak (Rangkasbitung)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Jawa Tengah & DIY
    { name: 'Kota Semarang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Surakarta (Solo)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Yogyakarta', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Magelang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Pekalongan', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Salatiga', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Tegal', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Banyumas (Purwokerto)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Cilacap', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kudus', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Jepara', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Klaten', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Boyolali', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Sleman', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Bantul', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Jawa Timur
    { name: 'Kota Surabaya', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Malang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Kediri', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Madiun', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Mojokerto', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Pasuruan', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Probolinggo', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Batu', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Sidoarjo', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Gresik', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Banyuwangi', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Jember', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Sumatra
    { name: 'Kota Medan', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Palembang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Bandar Lampung', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Batam', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Pekanbaru', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Padang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Jambi', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Bengkulu', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Banda Aceh', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Pangkalpinang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Kalimantan
    { name: 'Kota Balikpapan', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Samarinda', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Pontianak', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Banjarmasin', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Banjarbaru', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Palangkaraya', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Tarakan', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Bontang', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Sulawesi, Bali & Nusa Tenggara
    { name: 'Kota Makassar', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Denpasar / Bali', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Manado', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Palu', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Kendari', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Gorontalo', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Mataram (Lombok)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Kupang (NTT)', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },

    // Maluku & Papua
    { name: 'Kota Ambon', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Ternate', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Jayapura', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Sorong', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' },
    { name: 'Kota Manokwari', category: 'EKSPEDISI', label: 'Ekspedisi / Paxel' }
];

function setupCityAutocomplete() {
    const input = document.getElementById('ongkirSearchInput');
    const dropdown = document.getElementById('citySuggestionsList');
    if (!input || !dropdown) return;

    function renderSuggestions(query = '') {
        const q = query.toLowerCase().trim();
        let matches = [];
        if (!q) {
            matches = CITY_DATABASE.slice(0, 7);
        } else {
            matches = CITY_DATABASE.filter(c => c.name.toLowerCase().includes(q));
        }

        if (!matches.length) {
            dropdown.innerHTML = `<div style="padding:14px;color:#94a3b8;font-size:0.83rem;text-align:center;">Kota "${query}" di luar preset — kalkulasi via Ekspedisi Paxel/JNE tetap dapat dihitung.</div>`;
            dropdown.style.display = 'block';
            return;
        }

        dropdown.innerHTML = matches.map(c => `
            <div class="city-suggestion-item" onclick="selectCitySuggestion('${c.name}')">
                <span class="city-name-text">${c.name}</span>
                <span class="${c.category === 'FREE' ? 'city-badge-free' : 'city-badge-ekspedisi'}">${c.label}</span>
            </div>
        `).join('');
        dropdown.style.display = 'block';
    }

    input.addEventListener('focus', () => renderSuggestions(input.value));
    input.addEventListener('input', () => renderSuggestions(input.value));

    document.addEventListener('click', (e) => {
        if (!e.target.closest('.tool-form-group')) {
            dropdown.style.display = 'none';
        }
    });
}

window.selectCitySuggestion = function(cityName) {
    const input = document.getElementById('ongkirSearchInput');
    const dropdown = document.getElementById('citySuggestionsList');
    const resEl = document.getElementById('ongkirResult');
    if (input) input.value = cityName;
    if (dropdown) dropdown.style.display = 'none';
    if (resEl) resEl.style.display = 'none'; // Sembunyikan hasil sampai tombol "Kalkulasi Ongkos Kirim" diklik
};

// ── ONGKIR ESTIMATOR (Aturan Bisnis Observasi Pemilik: Free Coverage vs Ekspedisi) ──
window.hitungOngkirRajaOngkir = function() {
    const kota  = document.getElementById('ongkirSearchInput')?.value || 'Tangerang Selatan';
    const kurir = document.getElementById('ongkirKurir')?.value || 'paxel';
    const btn   = document.querySelector('[onclick="hitungOngkirRajaOngkir()"]');
    const resEl = document.getElementById('ongkirResult');
    if (!resEl) return;

    if (!kota.trim()) {
        showNotif('Harap ketik nama kota penjemputan terlebih dahulu!', 'warning');
        return;
    }

    // Area Coverage Kurir Internal Dosbros (GRATIS ANTAR-JEMPUT)
    const freeCoverageCities = [
        'Tangerang Selatan', 'Tangerang Kota', 'Jakarta Selatan',
        'Jakarta Barat', 'Jakarta Timur', 'Jakarta Pusat',
        'Jakarta Utara', 'Bogor', 'Depok'
    ];

    const isFreeCoverage = freeCoverageCities.some(c => kota.toLowerCase().includes(c.toLowerCase()));

    if (btn) { btn.disabled = true; btn.textContent = 'Mengkalkulasi...'; }

    if (isFreeCoverage) {
        resEl.style.display = 'block';
        resEl.innerHTML = `
            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #16a34a;padding:20px;border-radius:10px;margin-top:16px;">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
                    <span style="background:#16a34a;color:white;font-size:0.72rem;font-weight:800;padding:3px 8px;border-radius:4px;">FREE PICK-UP &amp; DELIVERY</span>
                    <span style="font-weight:800;color:#166534;font-size:0.95rem;">Kurir Internal Dosbros</span>
                </div>
                <div style="font-size:0.85rem;color:#374151;margin-bottom:10px;line-height:1.5;">
                    Kabar gembira! Lokasi penjemputan di <strong>${kota}</strong> termasuk dalam area jangkauan kurir internal Dosbros.
                </div>
                <div style="background:white;border-radius:8px;padding:12px;border:1px solid #bbf7d0;display:flex;justify-content:space-between;align-items:center;">
                    <div>
                        <div style="font-size:0.75rem;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;">Biaya Antar - Jemput</div>
                        <div style="font-size:1.1rem;font-weight:800;color:#166534;">GRATIS (Rp 0)</div>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-size:0.75rem;color:#64748b;">Estimasi Penjemputan</div>
                        <div style="font-size:0.85rem;font-weight:700;color:#0f172a;">Hari Yang Sama (Sameday)</div>
                    </div>
                </div>
            </div>
        `;
        if (btn) { btn.disabled = false; btn.textContent = 'Kalkulasi Ongkos Kirim'; }
    } else {
        // Luar coverage area (Bekasi, Cikarang, Surabaya, Bandung, dll) -> Pakai Ekspedisi/Paxel (Biaya Customer)
        fetch('/api/shipping/cost', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ destination_city: kota, courier: kurir })
        })
        .then(r => r.json())
        .then(data => {
            resEl.style.display = 'block';
            resEl.innerHTML = `
                <div style="background:#fffbeb;border:1px solid #fde68a;border-left:4px solid #f59e0b;padding:20px;border-radius:10px;margin-top:16px;">
                    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
                        <span style="background:#f59e0b;color:white;font-size:0.72rem;font-weight:800;padding:3px 8px;border-radius:4px;">LUAR COVERAGE KURIR INTERNAL</span>
                        <span style="font-weight:800;color:#92400e;font-size:0.92rem;">Pengiriman via Ekspedisi / Paxel</span>
                    </div>
                    <div style="font-size:0.82rem;color:#78350f;margin-bottom:12px;line-height:1.4;">
                        Area <strong>${kota}</strong> berada di luar jangkauan kurir internal. Pengiriman menggunakan paket ekspedisi (${kurir.toUpperCase()}) dan biaya ongkir ditanggung oleh pelanggan.
                    </div>
                    <div style="background:white;border-radius:8px;padding:14px;border:1px solid #fde68a;">
                        <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:0.83rem;">
                            <span style="color:#64748b;">Kurir Ekspedisi:</span>
                            <strong style="color:#0f172a;">${data.courier || kurir.toUpperCase()}</strong>
                        </div>
                        <div style="display:flex;justify-content:space-between;margin-bottom:6px;font-size:0.83rem;">
                            <span style="color:#64748b;">Estimasi Waktu Sampai:</span>
                            <strong style="color:#0f172a;">${data.etd || '1-2 Hari'}</strong>
                        </div>
                        <div style="border-top:1px dashed #cbd5e1;margin-top:10px;padding-top:10px;display:flex;justify-content:space-between;align-items:center;">
                            <span style="font-size:0.8rem;color:#475569;font-weight:700;">Himbauan Estimasi Ongkir:</span>
                            <span style="font-size:1.1rem;font-weight:800;color:#c2410c;">Rp ${(data.cost || 18000).toLocaleString('id-ID')}</span>
                        </div>
                    </div>
                </div>
            `;
        })
        .catch(() => showNotif('Gagal terhubung ke server estimasi ongkir.', 'error'))
        .finally(() => { if (btn) { btn.disabled = false; btn.textContent = 'Kalkulasi Ongkos Kirim'; } });
    }
};

// ── REAL-TIME TRACKING + MAINTENANCE REMINDER + CARE TIPS ────────────────────
window.lacakStatusQR = function() {
    const tokenInput = document.getElementById('trackingTokenInput');
    const token = tokenInput?.value.trim();
    if (!token) { showNotif('Harap masukkan ID Pesanan atau Token Tracking.', 'error'); return; }

    const btn = document.querySelector('[onclick="lacakStatusQR()"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Melacak...'; }

    fetch(`/api/tracking/${token}`)
    .then(r => { if (!r.ok) throw new Error('not found'); return r.json(); })
    .then(data => {
        const trackRes = document.getElementById('trackingResultModal');
        if (!trackRes) return;
        trackRes.style.display = 'block';

        // ── Timeline ───────────────────────────────────────────────────────
        const statusIcon = { DONE: '✓', IN_PROGRESS: '◉', PENDING: '○' };
        const statusBg   = { DONE: '#dcfce7', IN_PROGRESS: '#fef3c7', PENDING: '#f1f5f9' };
        const statusClr  = { DONE: '#16a34a', IN_PROGRESS: '#d97706', PENDING: '#94a3b8' };
        const stepsHtml  = data.timeline.map(t => {
            const bg   = statusBg[t.status] || '#f1f5f9';
            const clr  = statusClr[t.status] || '#94a3b8';
            const icon = statusIcon[t.status] || '○';
            return `
                <div style="display:flex;align-items:flex-start;gap:14px;margin-bottom:10px;padding:10px 14px;background:${bg};border-radius:8px;">
                    <span style="font-size:1rem;color:${clr};font-weight:900;min-width:20px;text-align:center;">${icon}</span>
                    <div>
                        <div style="font-weight:600;font-size:0.875rem;color:#0f172a;">${t.step}</div>
                        <small style="color:#64748b;font-size:0.75rem;">${t.status === 'DONE' ? 'Selesai' : t.status === 'IN_PROGRESS' ? 'Sedang Dikerjakan' : 'Menunggu'}${t.time ? ' · ' + t.time : ''}</small>
                    </div>
                </div>
            `;
        }).join('');

        const payColor = data.payment_status === 'PAID' ? '#16a34a' : data.payment_status === 'FAILED' ? '#ef4444' : '#f59e0b';
        const payLabel = data.payment_status === 'PAID' ? 'Lunas' : data.payment_status === 'FAILED' ? 'Gagal' : 'Belum Dibayar';

        // ── Maintenance Reminder Card (hanya tampil jika pesanan sudah DONE) ──
        let maintenanceHtml = '';
        if (data.maintenance) {
            const m = data.maintenance;
            const reminderColor = m.status_reminder === 'OVERDUE' ? '#ef4444' : m.status_reminder === 'DUE_SOON' ? '#f59e0b' : '#16a34a';
            const reminderBg    = m.status_reminder === 'OVERDUE' ? '#fef2f2' : m.status_reminder === 'DUE_SOON' ? '#fffbeb' : '#f0fdf4';
            const reminderLabel = m.status_reminder === 'OVERDUE'
                ? `Sudah ${Math.abs(m.days_remaining)} hari melewati jadwal! Segera lakukan perawatan.`
                : m.status_reminder === 'DUE_SOON'
                ? `${m.days_remaining} hari lagi menuju jadwal perawatan berikutnya.`
                : `Jadwal perawatan berikutnya dalam ${m.days_remaining} hari.`;
            const reminderBadge = m.status_reminder === 'OVERDUE' ? '[PERLU CUCI]' : m.status_reminder === 'DUE_SOON' ? '[SEGERA]' : '[TERJADWAL]';

            maintenanceHtml = `
                <div style="margin-top:16px;background:${reminderBg};border:1px solid ${reminderColor}33;border-left:4px solid ${reminderColor};border-radius:10px;padding:18px;">
                    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
                        <span style="font-size:0.75rem;font-weight:800;color:${reminderColor};padding:3px 8px;background:white;border-radius:4px;border:1px solid ${reminderColor}44;">${reminderBadge}</span>
                        <div>
                            <div style="font-weight:800;font-size:0.9rem;color:${reminderColor};">Jadwal Perawatan Berikutnya</div>
                            <div style="font-size:0.75rem;color:#64748b;">Predictive Maintenance — Dosbros Care System</div>
                        </div>
                    </div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;font-size:0.82rem;">
                        <div style="background:white;border-radius:8px;padding:10px;">
                            <div style="color:#94a3b8;margin-bottom:3px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;">Bahan Sepatu</div>
                            <div style="font-weight:700;color:#0f172a;">${m.bahan_sepatu}</div>
                        </div>
                        <div style="background:white;border-radius:8px;padding:10px;">
                            <div style="color:#94a3b8;margin-bottom:3px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;">Terakhir Dirawat</div>
                            <div style="font-weight:700;color:#0f172a;">${m.tanggal_selesai}</div>
                        </div>
                        <div style="background:white;border-radius:8px;padding:10px;">
                            <div style="color:#94a3b8;margin-bottom:3px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;">Jadwal Berikutnya</div>
                            <div style="font-weight:700;color:${reminderColor};">${m.next_reminder_date}</div>
                        </div>
                        <div style="background:white;border-radius:8px;padding:10px;">
                            <div style="color:#94a3b8;margin-bottom:3px;font-size:0.72rem;text-transform:uppercase;letter-spacing:0.5px;">Interval Perawatan</div>
                            <div style="font-weight:700;color:#0f172a;">Tiap ${m.interval_hari} hari</div>
                        </div>
                    </div>
                    <div style="background:white;border-radius:8px;padding:10px;font-size:0.82rem;color:#374151;border-left:3px solid ${reminderColor};">
                        ${reminderLabel}
                    </div>
                    ${m.status_reminder !== 'ON_TRACK' ? `
                    <div style="margin-top:12px;">
                        <button onclick="pesanUlang('${data.service}','${data.address}')"
                            style="width:100%;background:${reminderColor};color:white;border:none;padding:11px;border-radius:8px;font-weight:700;cursor:pointer;font-size:0.85rem;">
                            Pesan Perawatan Sekarang
                        </button>
                    </div>` : ''}
                </div>
            `;
        }

        // ── Shoe Care Tips Card (Inovasi #3) ──────────────────────────────────
        let careTipsHtml = '';
        if (data.current_status === 'DONE') {
            const bahan = data.bahan_sepatu || 'Canvas';
            const tips  = SHOE_CARE_TIPS[bahan] || SHOE_CARE_TIPS['Canvas'];
            const tipsListHtml = tips.tips.map((tip, i) => `
                <div style="display:flex;gap:12px;margin-bottom:10px;align-items:flex-start;">
                    <span style="min-width:22px;height:22px;background:${tips.warna};color:white;border-radius:50%;font-size:0.7rem;font-weight:800;display:flex;align-items:center;justify-content:center;margin-top:1px;">${i+1}</span>
                    <span style="font-size:0.83rem;color:#374151;line-height:1.5;">${tip}</span>
                </div>
            `).join('');

            careTipsHtml = `
                <div style="margin-top:16px;background:${tips.bgColor};border:1px solid ${tips.borderColor};border-radius:10px;padding:18px;">
                    <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
                        <span style="font-size:1.4rem;">${tips.icon}</span>
                        <div>
                            <div style="font-weight:800;font-size:0.9rem;color:${tips.warna};">Tips Merawat Sepatu ${bahan}</div>
                            <div style="font-size:0.72rem;color:#64748b;">Digital Care Card — DosbrosShoes</div>
                        </div>
                    </div>
                    ${tipsListHtml}
                    <div style="margin-top:14px;background:${tips.warna};border-radius:8px;padding:11px;text-align:center;">
                        <span style="color:white;font-size:0.8rem;font-weight:600;">
                            Jadwal cuci ideal untuk ${bahan}: ${MAINTENANCE_INTERVALS_LABEL[bahan] || 'setiap 4 minggu'}
                        </span>
                    </div>
                </div>
            `;
        }

        // ── Render semua ke tracking result ───────────────────────────────────
        trackRes.innerHTML = `
            <div style="background:#fff;border:1px solid #e2e8f0;padding:22px;border-radius:10px;margin-top:16px;border-top:3px solid #0f172a;">
                <div style="font-weight:800;font-size:0.95rem;color:#0f172a;margin-bottom:4px;">Pesanan: ${data.order_id}</div>
                <div style="color:#64748b;font-size:0.8rem;margin-bottom:10px;">${data.customer_name} | ${data.service}</div>
                <div style="display:inline-flex;gap:8px;align-items:center;margin-bottom:18px;padding:4px 10px;background:${payColor}18;border:1px solid ${payColor}33;border-radius:6px;">
                    <span style="width:8px;height:8px;background:${payColor};border-radius:50%;display:inline-block;"></span>
                    <span style="font-size:0.75rem;font-weight:700;color:${payColor};">Pembayaran: ${payLabel}</span>
                </div>
                <div style="border-top:1px solid #f1f5f9;padding-top:14px;">
                    ${stepsHtml}
                </div>
                ${maintenanceHtml}
                ${careTipsHtml}
            </div>
        `;
    })
    .catch(() => showNotif('Nomor pesanan / Token tracking tidak ditemukan dalam sistem.', 'error'))
    .finally(() => { if (btn) { btn.disabled = false; btn.textContent = 'Lacak Status Pengerjaan'; } });
};

// Quick re-order dari tracking page — memperbaiki bug id 'address' lama
window.pesanUlang = function(service, address) {
    window.selectService(service);
    setTimeout(() => {
        const areaEl   = document.getElementById('addressArea');
        const detailEl = document.getElementById('addressDetail');
        // Isi addressArea saja karena address gabungan; biarkan customer isi detail ulang
        if (areaEl && address) areaEl.value = address.split(' | Detail:')[0] || address;
        if (detailEl) detailEl.value = '';
        showNotif('Form pesanan sudah disiapkan. Lengkapi detail alamat penjemputan.', 'info');
    }, 400);
};

window.lacakPesananIni = function(token) {
    // Tutup modal pemesanan, buka modal tracking
    window.closeModal('orderModal');
    setTimeout(() => {
        window.openModal('trackingModal');
        window.switchModalTab('tabTracking');
        const trackInput = document.getElementById('trackingTokenInput');
        if (trackInput) {
            trackInput.value = token;
            trackInput.focus();
        }
        setTimeout(() => window.lacakStatusQR(), 500);
    }, 400);
};

// ── MAIN DOM CONTENT LOADED ───────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    const origin = window.location.origin;

    // 1. Sync CMS Content ke halaman utama (teks + foto + kontak)
    function loadSiteContent() {
        fetch(`${origin}/api/content`)
        .then(r => r.json())
        .then(data => {
            // --- Teks Hero ---
            if (data.hero_title) {
                const el = document.getElementById('heroTitle') || document.querySelector('.hero-content h1');
                if (el) el.innerHTML = data.hero_title.replace(/\n/g, '<br>');
            }
            if (data.hero_desc) {
                const el = document.getElementById('heroDesc') || document.querySelector('.hero-content p');
                if (el) el.textContent = data.hero_desc;
            }

            // --- Foto Hero (slide pertama) ---
            try {
                let slides = data.hero_slides;
                if (typeof slides === 'string') slides = JSON.parse(slides);
                if (Array.isArray(slides) && slides[0]) {
                    const heroSlide = document.querySelector('#heroSlider .image-slide.active');
                    if (heroSlide && slides[0]) heroSlide.style.backgroundImage = `url('${slides[0]}')`;
                } else if (data.hero_image) {
                    const heroSlide = document.querySelector('#heroSlider .image-slide.active');
                    if (heroSlide) heroSlide.style.backgroundImage = `url('${data.hero_image}')`;
                }
            } catch(e) {}

            // --- Foto Kartu Layanan ---
            const setCardBg = (id, url) => {
                if (!url) return;
                const el = document.getElementById(id);
                if (el) el.style.backgroundImage = `url('${url}')`;
            };
            setCardBg('service_img_deepclean', data.img_deepclean);
            setCardBg('service_img_repair',    data.img_repair);
            setCardBg('service_img_repaint',   data.img_repaint);

            // --- Harga Layanan ---
            const setTxt = (id, val) => { if (!val) return; const el = document.getElementById(id); if (el) el.textContent = val; };
            setTxt('price_deepclean', data.price_deepclean);
            setTxt('price_repair',    data.price_repair);
            setTxt('price_repaint',   data.price_repaint);

            // --- Foto About Workshop ---
            if (data.about_img) {
                const el = document.getElementById('about_img');
                if (el) el.src = data.about_img;
            }

            // --- Foto Before/After ---
            if (data.ba_before_1) {
                const el = document.getElementById('ba-before-1');
                if (el) el.src = data.ba_before_1;
            }
            if (data.ba_after_1) {
                const el = document.getElementById('ba-after-1');
                if (el) el.src = data.ba_after_1;
            }

            // --- Quote Testimoni Portofolio ---
            setTxt('testimony-quote-1', data.quote_1 ? `"${data.quote_1}"` : null);

            // --- Testimoni Pelanggan (Marquee) ---
            const testiFields = [
                { nameId: 'testiName1', textId: 'testiText1', name: data.testi_name_1, text: data.testi_text_1 },
                { nameId: 'testiName2', textId: 'testiText2', name: data.testi_name_2, text: data.testi_text_2 },
                { nameId: 'testiName3', textId: 'testiText3', name: data.testi_name_3, text: data.testi_text_3 },
            ];
            testiFields.forEach(t => {
                if (t.name) setTxt(t.nameId, t.name);
                if (t.text) setTxt(t.textId, t.text);
            });

            // --- Kontak WhatsApp (tombol CTA pesan via WA di footer) ---
            if (data.contact_wa) {
                document.querySelectorAll('a[href^="https://wa.me/"]').forEach(a => {
                    const url = new URL(a.href);
                    const msg = url.searchParams.get('text');
                    a.href = `https://wa.me/${data.contact_wa}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`;
                });
            }
        })
        .catch(err => console.error('[CMS] Gagal sync konten:', err));
    }
    loadSiteContent();

    // Auto-refresh konten saat admin simpan perubahan (SSE content_updated)
    const siteSSE = new EventSource('/api/events');
    siteSSE.addEventListener('content_updated', () => {
        loadSiteContent();
    });
    siteSSE.onerror = () => { /* silent reconnect oleh browser */ };

    // Set min tanggal penjemputan = hari ini (tidak bisa pilih tanggal lampau)
    const pickupDateInput = document.getElementById('pickupDate');
    if (pickupDateInput) {
        const today = new Date().toISOString().split('T')[0];
        pickupDateInput.min = today;
        pickupDateInput.value = today; // Default ke hari ini
    }

    // 2. Setup Marquee Testimoni Berjalan ke Kiri Seamless
    function setupReviewsMarquee() {
        const content = document.getElementById('reviewsMarqueeContent');
        if (!content) return;
        content.querySelectorAll('.review-clone').forEach(el => el.remove());
        const originals = Array.from(content.querySelectorAll('.review-card-static:not(.review-clone)'));
        originals.forEach(card => {
            const clone = card.cloneNode(true);
            clone.classList.add('review-clone');
            content.appendChild(clone);
        });
    }
    setupReviewsMarquee();

    // 3. Sync daftar layanan dari DB ke dropdown form (hanya perbarui jika select belum lengkap)
    function loadLayananOptions() {
        // Opsi sudah tertanam permanen & presisi 11 layanan di HTML agar instan tanpa flickering
    }

// ── GPS LOCATION AUTO-DETECTION & REVERSE GEOCODING ──────────────────────────
window.deteksiLokasiSaya = function() {
    const btn = document.getElementById('btnDetectLocation');
    const areaField = document.getElementById('addressArea');
    const notice = document.getElementById('gpsStatusNotice');
    const latIn = document.getElementById('latInput');
    const lngIn = document.getElementById('lngInput');
    const mapsIn = document.getElementById('mapsLinkInput');

    if (!navigator.geolocation) {
        showNotif('Browser Anda tidak mendukung deteksi lokasi GPS.', 'warning');
        return;
    }

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = `<svg class="spinner-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg> Mendeteksi...`;
    }
    if (notice) {
        notice.style.display = 'block';
        notice.className = 'gps-notice-box info';
        notice.innerHTML = 'Mendeteksi titik koordinat GPS presisi...';
    }

    navigator.geolocation.getCurrentPosition(
        position => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;

            if (latIn) latIn.value = lat;
            if (lngIn) lngIn.value = lng;
            if (mapsIn) mapsIn.value = mapsUrl;

            updatePickupMapPin(lat, lng, false);

            fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
                .then(r => r.json())
                .then(data => {
                    let detectedAddress = '';
                    if (data && data.display_name) {
                        detectedAddress = data.display_name;
                    } else {
                        detectedAddress = `Titik GPS Presisi (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
                    }
                    if (areaField) {
                        areaField.value = detectedAddress;
                    }
                    if (notice) {
                        notice.className = 'gps-notice-box success';
                        notice.innerHTML = `Lokasi GPS terkunci! Geser pin di peta bila perlu, lalu lengkapi Detail Alamat & Patokan pada kolom 2.`;
                    }
                    saveOrderDraft();
                    showNotif('Lokasi GPS terkunci! Lengkapi Detail Alamat & Patokan.', 'success');
                })
                .catch(() => {
                    if (areaField && !areaField.value) {
                        areaField.value = `Koordinat GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}`;
                    }
                    if (notice) {
                        notice.className = 'gps-notice-box success';
                        notice.innerHTML = `Koordinat GPS dikunci (${lat.toFixed(4)}, ${lng.toFixed(4)}). Lengkapi Detail Rumah pada kolom 2.`;
                    }
                })
                .finally(() => {
                    if (btn) {
                        btn.disabled = false;
                        btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg> <span>Deteksi Ulang</span>`;
                    }
                });
        },
        error => {
            let msg = 'Gagal mendeteksi lokasi.';
            if (error.code === error.PERMISSION_DENIED) msg = 'Akses lokasi ditolak browser. Silakan ketik wilayah secara manual.';
            else if (error.code === error.POSITION_UNAVAILABLE) msg = 'Sinyal GPS tidak tersedia.';
            else if (error.code === error.TIMEOUT) msg = 'Waktu deteksi GPS habis.';
            
            if (notice) {
                notice.className = 'gps-notice-box error';
                notice.innerHTML = msg;
            }
            showNotif(msg, 'warning');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg> <span>Coba Lagi</span>`;
            }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
};

    // Deteksi Operator Seluler & Validasi Nomor WhatsApp Indonesia
    function checkIndonesianWhatsApp(rawPhone) {
        const clean = String(rawPhone || '').replace(/[\s\-().]/g, '');
        let normalized = clean;
        if (normalized.startsWith('+62')) normalized = '0' + normalized.slice(3);
        else if (normalized.startsWith('62')) normalized = '0' + normalized.slice(2);

        if (!normalized.startsWith('08')) {
            return { valid: false, operator: '', reason: 'Nomor WhatsApp harus berawalan 08 (contoh: 081234567890).' };
        }
        if (normalized.length < 10 || normalized.length > 13) {
            return { valid: false, operator: '', reason: `Panjang nomor harus 10–13 digit (saat ini ${normalized.length} digit).` };
        }

        const prefix4 = normalized.slice(0, 4);
        let operator = '';
        if (/^08(11|12|13|21|22|23|51|52|53)$/.test(prefix4)) operator = 'Telkomsel / by.U';
        else if (/^08(14|15|16|55|56|57|58)$/.test(prefix4)) operator = 'Indosat Ooredoo / IM3';
        else if (/^08(17|18|19|31|32|33|38|59|77|78)$/.test(prefix4)) operator = 'XL / Axis';
        else if (/^08(95|96|97|98|99)$/.test(prefix4)) operator = 'Tri (3)';
        else if (/^08(81|82|83|84|85|86|87|88|89)$/.test(prefix4)) operator = 'Smartfren';

        if (!operator) {
            return { valid: false, operator: '', reason: `Prefix ${prefix4} tidak terdaftar pada operator seluler Indonesia.` };
        }

        const tail = normalized.slice(2);
        if (/^(\d)\1+$/.test(tail) || '0123456789012'.includes(tail) || '9876543210987'.includes(tail)) {
            return { valid: false, operator, reason: 'Nomor terdeteksi fiktif (angka berulang atau berurutan).' };
        }
        return { valid: true, operator, normalized };
    }

    // Proteksi Real-time Input Nomor WhatsApp & Indikator Status Aktif
    const phoneInput = document.getElementById('phone');
    const phoneStatusEl = document.getElementById('phoneVerifyStatus');
    if (phoneInput) {
        phoneInput.addEventListener('input', function() {
            this.value = this.value.replace(/[^0-9]/g, '').slice(0, 13);
            if (phoneStatusEl) {
                if (!this.value) {
                    phoneStatusEl.style.display = 'none';
                } else {
                    const check = checkIndonesianWhatsApp(this.value);
                    phoneStatusEl.style.display = 'block';
                    if (check.valid) {
                        phoneStatusEl.style.color = '#059669';
                        phoneStatusEl.textContent = `Terverifikasi format aktif (${check.operator})`;
                    } else {
                        phoneStatusEl.style.color = '#dc2626';
                        phoneStatusEl.textContent = check.reason;
                    }
                }
            }
        });
    }

    // Auto-save draft saat mengetik, pindah tab, atau keluar halaman
    ['name', 'email', 'phone', 'service', 'bahanSepatu', 'addressArea', 'addressDetail'].forEach(fieldId => {
        const el = document.getElementById(fieldId);
        if (el) {
            el.addEventListener('input', () => saveOrderDraft(false));
            el.addEventListener('change', () => saveOrderDraft(false));
        }
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') saveOrderDraft(true);
    });
    window.addEventListener('pagehide', () => saveOrderDraft(true));

    function markFormError(cardId, inputId, msg, errBox) {
        document.querySelectorAll('#orderForm .gform-card').forEach(c => {
            c.style.borderColor = '';
        });
        const card = document.getElementById(cardId);
        const inp = document.getElementById(inputId);
        if (card) {
            card.style.borderColor = '#ef4444';
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        if (inp) inp.focus();
        if (errBox) {
            errBox.style.display = 'block';
            errBox.textContent = msg;
        }
        showNotif(msg, 'error');
    }

    // 3. Order Form Submission — Validasi Ketat, Email, GPS Map, Draft Cleanup, & Popup 2.5 Detik
    const orderForm = document.getElementById('orderForm');
    if (orderForm) {
        orderForm.addEventListener('submit', function(e) {
            e.preventDefault();
            const submitBtn = document.getElementById('submitBtn');
            const errBox    = document.getElementById('orderErrorBox');

            document.querySelectorAll('#orderForm .gform-card').forEach(c => {
                c.style.borderColor = '';
            });
            if (errBox) errBox.style.display = 'none';

            const name          = document.getElementById('name')?.value.trim();
            const email         = document.getElementById('email')?.value.trim();
            const phone         = document.getElementById('phone')?.value.trim();
            const service       = document.getElementById('service')?.value;
            const addressArea   = document.getElementById('addressArea')?.value.trim();
            const addressDetail = document.getElementById('addressDetail')?.value.trim();
            const bahanSepatu   = document.getElementById('bahanSepatu')?.value || 'Canvas';
            const lat           = document.getElementById('latInput')?.value || null;
            const lng           = document.getElementById('lngInput')?.value || null;
            const maps_link     = document.getElementById('mapsLinkInput')?.value || (lat && lng ? `https://maps.google.com/?q=${lat},${lng}` : null);

            // 1. Validasi Nama Lengkap
            if (!name || name.length < 3 || !/^[a-zA-Z\s'.-]+$/.test(name) || /(.)\1{3,}/i.test(name)) {
                return markFormError('cardName', 'name', 'Nama lengkap minimal 3 huruf dan harus berupa nama asli (tanpa angka/karakter asal).', errBox);
            }

            // 2. Validasi Email Aktif
            if (!email || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email) || /(.)\1{4,}/i.test(email.split('@')[0])) {
                return markFormError('cardEmail', 'email', 'Email tidak valid. Masukkan alamat email aktif Anda (contoh: nama@gmail.com).', errBox);
            }

            // 3. Validasi Ketat Nomor WhatsApp Indonesia
            const phoneCheck = checkIndonesianWhatsApp(phone);
            if (!phoneCheck.valid) {
                return markFormError('cardPhone', 'phone', phoneCheck.reason, errBox);
            }

            // 4. Validasi Pilihan Paket Layanan
            if (!service) {
                return markFormError('cardService', 'service', 'Silakan pilih paket layanan terlebih dahulu.', errBox);
            }

            // 5. Validasi Titik Lokasi Maps / Wilayah
            if (!addressArea || addressArea.length < 6 || /(.)\1{4,}/i.test(addressArea)) {
                return markFormError('cardAddress', 'addressArea', 'Titik lokasi / wilayah penjemputan belum valid. Klik "Deteksi Lokasi Sekarang" atau isi nama jalan & kecamatan.', errBox);
            }

            // 6. Validasi Detail Alamat Spesifik & Patokan (Tolak input asal 1 kata seperti "kopken")
            const detailWords = addressDetail.split(/\s+/).filter(Boolean);
            if (!addressDetail || addressDetail.length < 8 || detailWords.length < 2 || /(.)\1{4,}/i.test(addressDetail)) {
                return markFormError('cardAddress', 'addressDetail', 'Detail alamat & patokan terlalu singkat/asal! Wajib isi minimal 2 kata lengkap (contoh: No. 12 RT 03/05, Pagar hitam).', errBox);
            }

            const combinedAddress = `${addressDetail}, ${addressArea}`;

            if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Mengonfirmasi Pesanan...'; }

            const newOrder = {
                id:           `ord-${Date.now()}`,
                timestamp:    Date.now(),
                dateStr:      new Date().toLocaleDateString('id-ID'),
                name,
                email,
                phone:        phoneCheck.normalized,
                service,
                address:      combinedAddress,
                bahan_sepatu: bahanSepatu,
                notes:        '',
                lat, lng, maps_link,
                status:       'PENDING'
            };

            fetch('/api/orders', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newOrder)
            })
            .then(async res => {
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.error || ('Server error: ' + res.status));
                return json;
            })
            .then(data => {
                clearOrderDraft();
                saveOrderToHistory({
                    id:             data.id || newOrder.id,
                    tracking_token: data.tracking_token || `TRK-${newOrder.id}`,
                    name,
                    service,
                    dateStr:        newOrder.dateStr,
                    status:         'PENDING'
                });
                window.renderOrderHistory(false);
                orderForm.reset();
                if (phoneStatusEl) phoneStatusEl.style.display = 'none';

                // Popup selesai pemesanan profesional (7 detik, tanpa emoji)
                const overlay     = document.getElementById('successOverlay');
                const titleEl     = document.getElementById('successOverlayTitle');
                const msgEl       = document.getElementById('successOverlayMsg');
                const countdownEl = document.getElementById('successOverlayCountdown');
                const orderCode   = data.id || newOrder.id;
                const trackCode   = data.tracking_token || `TRK-${orderCode}`;

                if (titleEl) titleEl.textContent = 'Pesanan Berhasil Dikonfirmasi';
                if (msgEl)   msgEl.innerHTML = `Terima kasih, <strong>${name}</strong>. Pesanan layanan <strong>${service}</strong> dengan nomor pesanan <strong>${orderCode}</strong> (kode pelacakan: <strong>${trackCode}</strong>) telah tercatat di sistem kami. Tim DosbrosShoes akan segera menghubungi Anda melalui WhatsApp untuk proses penjemputan.`;
                if (overlay) overlay.style.display = 'flex';

                let sisaDetik = 7;
                if (countdownEl) countdownEl.textContent = `Kembali ke halaman dalam ${sisaDetik} detik...`;
                clearInterval(successCountdownInterval);
                successCountdownInterval = setInterval(() => {
                    sisaDetik -= 1;
                    if (countdownEl) {
                        countdownEl.textContent = sisaDetik > 0
                            ? `Kembali ke halaman dalam ${sisaDetik} detik...`
                            : 'Menutup pemberitahuan...';
                    }
                    if (sisaDetik <= 0) clearInterval(successCountdownInterval);
                }, 1000);

                clearTimeout(successTimer);
                successTimer = setTimeout(() => {
                    window.tutupPopupSukses();
                }, 7000);
            })
            .catch(err => {
                console.error('Gagal mengirim pesanan:', err);
                const msg = err.message || 'Gagal mengirim pesanan. Pastikan server aktif dan coba lagi.';
                if (errBox) { errBox.style.display = 'block'; errBox.textContent = msg; }
                showNotif(msg, 'error');
            })
            .finally(() => {
                if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Konfirmasi Pesanan'; }
            });
        });
    }

    // 4. Mobile Menu Drawer Toggle & Auto-Close
    const mobileMenuBtn      = document.getElementById('mobileMenuBtn');
    const mobileMenuCloseBtn = document.getElementById('mobileMenuCloseBtn');
    const navLinks           = document.querySelector('.nav-links');

    if (mobileMenuBtn && navLinks) {
        mobileMenuBtn.addEventListener('click', () => {
            navLinks.classList.toggle('active');
        });
    }

    if (mobileMenuCloseBtn && navLinks) {
        mobileMenuCloseBtn.addEventListener('click', () => {
            navLinks.classList.remove('active');
        });
    }

    // Tutup mobile drawer saat link navigasi diklik
    document.querySelectorAll('.nav-links a').forEach(link => {
        link.addEventListener('click', () => {
            if (navLinks) navLinks.classList.remove('active');
        });
    });

// ── CUSTOMER REVIEW FORM TOGGLE & SUBMISSION ─────────────────────────────────
function setupCustomerReviewHandlers() {
    const openBtn = document.getElementById('openReviewBtn');
    const closeBtn = document.getElementById('closeReviewBtn');
    const formContainer = document.getElementById('reviewFormContainer');
    const reviewForm = document.getElementById('customerReviewForm');
    const successBox = document.getElementById('reviewSuccess');

    if (openBtn && formContainer) {
        openBtn.addEventListener('click', () => {
            const isVisible = formContainer.style.display === 'block';
            formContainer.style.display = isVisible ? 'none' : 'block';
            if (!isVisible) {
                formContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        });
    }

    if (closeBtn && formContainer) {
        closeBtn.addEventListener('click', () => {
            formContainer.style.display = 'none';
        });
    }

    if (reviewForm) {
        reviewForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('rev_name')?.value.trim();
            const text = document.getElementById('rev_text')?.value.trim();

            if (!name || !text) {
                showNotif('Harap lengkapi nama dan ulasan Anda!', 'error');
                return;
            }

            const submitBtn = document.getElementById('reviewSubmitBtn');
            if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Mengirim...'; }

            fetch('/api/reviews', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: `rev-${Date.now()}`,
                    timestamp: Date.now(),
                    name: name,
                    text: text,
                    rating: 5
                })
            })
            .then(res => res.json())
            .then(data => {
                reviewForm.reset();
                if (successBox) {
                    successBox.style.display = 'block';
                    reviewForm.style.display = 'none';
                }
                showNotif('Terima kasih! Ulasan Anda berhasil terkirim.', 'success');

                const marqueeContent = document.getElementById('reviewsMarqueeContent');
                if (marqueeContent) {
                    const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'U';
                    const newCard = document.createElement('div');
                    newCard.className = 'review-card-static';
                    newCard.innerHTML = `
                        <div class="stars-row">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="#f59e0b"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="#f59e0b"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="#f59e0b"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="#f59e0b"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="#f59e0b"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                        </div>
                        <p class="review-body">"${text}"</p>
                        <div class="reviewer-info">
                            <div class="reviewer-avatar">${initials}</div>
                            <div>
                                <h4>${name}</h4>
                                <span>Pelanggan Terverifikasi</span>
                            </div>
                        </div>
                    `;
                    marqueeContent.prepend(newCard);
                }
            })
            .catch(err => {
                console.error(err);
                showNotif('Gagal mengirim ulasan. Silakan coba lagi.', 'error');
            })
            .finally(() => {
                if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Kirim Ulasan'; }
            });
        });
    }
}

    // 5. Floating Chat Popup Widget Handler (Konsultasi & Status)
    function setupChatPopupWidget() {
        const toggleBtn = document.getElementById('chatToggleBtn');
        const closeBtn  = document.getElementById('chatBoxCloseBtn');
        const chatBox   = document.getElementById('chatBox');
        const badge     = document.getElementById('chatBadge');
        const chatIcon  = document.querySelector('.chat-toggle-btn .chat-icon');
        const closeIcon = document.querySelector('.chat-toggle-btn .close-icon');

        if (!toggleBtn || !chatBox) return;

        function toggleChat() {
            const isActive = chatBox.classList.contains('active');
            if (isActive) {
                chatBox.classList.remove('active');
                if (chatIcon) chatIcon.style.display = 'block';
                if (closeIcon) closeIcon.style.display = 'none';
                if (badge) badge.style.display = 'block';
            } else {
                chatBox.classList.add('active');
                if (chatIcon) chatIcon.style.display = 'none';
                if (closeIcon) closeIcon.style.display = 'block';
                if (badge) badge.style.display = 'none';
            }
        }

        toggleBtn.addEventListener('click', toggleChat);
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                chatBox.classList.remove('active');
                if (chatIcon) chatIcon.style.display = 'block';
                if (closeIcon) closeIcon.style.display = 'none';
                if (badge) badge.style.display = 'block';
            });
        }

        // Auto-open pop-up chat widget setelah 3.5 detik untuk menarik perhatian pengunjung
        setTimeout(() => {
            if (!chatBox.classList.contains('active')) {
                chatBox.classList.add('active');
                if (chatIcon) chatIcon.style.display = 'none';
                if (closeIcon) closeIcon.style.display = 'block';
                if (badge) badge.style.display = 'none';
            }
        }, 3500);
    }

    // Inisialisasi TIX ID Style City Autocomplete, Chat Widget, & Riwayat Pesanan
    setupCityAutocomplete();
    setupCustomerReviewHandlers();
    setupChatPopupWidget();
    window.renderOrderHistory(true);
});

