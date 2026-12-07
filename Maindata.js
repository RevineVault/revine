/* ==========================================
   GLOBAL VARIABLES
========================================== */
let selectedProductID = "";
let discountPercent = 0;
let currentDiscountCode = "";
let currentPrice = 0;

let currentCategoryData = {}; 
let activeSubCategory = "ALL";
let pendingOrderData = null; 
let currentOrderId = "";
let currentRefNumber = "";

// Helper sensor data pribadi di halaman invoice
window.maskName = function(name) {
    if (!name || name === "-") return "-";
    return String(name).trim().split(/\s+/).map(word => {
        if (word.length <= 1) return "*";
        if (word.length === 2) return word[0] + "*";
        return word[0] + "*".repeat(word.length - 2) + word[word.length - 1];
    }).join(" ");
};

window.maskPhone = function(phone) {
    if (!phone || phone === "-") return "-";
    let str = String(phone).trim();
    let hasPlus = str.startsWith("+");
    let digits = str.replace(/\D/g, "");
    if (digits.length <= 4) {
        if (digits.length <= 2) return (hasPlus ? "+" : "") + "*".repeat(digits.length);
        return (hasPlus ? "+" : "") + digits[0] + "*".repeat(digits.length - 2) + digits[digits.length - 1];
    }
    // Sensor tepat 4 angka di tengah
    let start = Math.floor((digits.length - 4) / 2);
    let masked = digits.slice(0, start) + "****" + digits.slice(start + 4);
    return (hasPlus ? "+" : "") + masked;
};

window.maskEmail = function(email) {
    if (!email || email === "-") return "-";
    let str = String(email).trim();
    let parts = str.split("@");
    if (parts.length !== 2) return str;
    let local = parts[0];
    let domain = parts[1];
    if (local.length <= 1) return "*@" + domain;
    if (local.length === 2) return local[0] + "*@" + domain;
    return local[0] + "*".repeat(local.length - 2) + local[local.length - 1] + "@" + domain;
};
// Bikin kode unik global (0 - 100) biar nggak berubah pas ganti metode pembayaran
window.kodeUnik = Math.floor(Math.random() * 101);
window.adminWA = "6283898777946"; // Nomor default jika Firebase belum selesai memuat
window.paymentCategories = {};
window.paymentOptions = {};
window.selectedPaymentOption = null;
window.currentProductData = null;
window.lastBaseRoundedPrice = 0;

// ================= FITUR KERANJANG =================
window.isCartMode = false;
window.cartRawTotal = 0;

window.updateCartBadge = function() {
    let cart = JSON.parse(localStorage.getItem('rv_cart')) || [];
    let count = cart.reduce((sum, item) => sum + item.qty, 0);
    document.querySelectorAll('.cart-badge').forEach(b => b.innerText = count);
}
document.addEventListener("DOMContentLoaded", () => window.updateCartBadge());

window.addToCart = function(id) {
    let cart = JSON.parse(localStorage.getItem('rv_cart')) || [];
    let existing = cart.find(item => item.id === id);
    if(existing) existing.qty += 1;
    else cart.push({id: id, qty: 1});
    localStorage.setItem('rv_cart', JSON.stringify(cart));
    window.updateCartBadge();
    showToast("Berhasil masuk troli!", "#10b981");
}

window.updateCartQty = function(index, change) {
    let cart = JSON.parse(localStorage.getItem('rv_cart')) || [];
    if(cart[index]) {
        cart[index].qty += change;
        if(cart[index].qty <= 0) cart.splice(index, 1);
        localStorage.setItem('rv_cart', JSON.stringify(cart));
        window.updateCartBadge();
        if (window.isCartMode && typeof renderCartUI === 'function') window.renderCartUI(); 
    }
}

// ==========================================
// SISTEM CACHE (VERSI CEPAT & ANTI HANG)
// ==========================================
let globalProductsCache = null;
let globalFetchPromise = null;

window.getProductsData = async function() {
    if (globalProductsCache) return globalProductsCache;
    if (globalFetchPromise) return globalFetchPromise;

    globalFetchPromise = new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => {
            globalFetchPromise = null; 
            reject(new Error("Koneksi ke server terlalu lama (Timeout)."));
        }, 8000);

        // Nembak ke API Cloudflare lu
        fetch("https://api.revine-network.workers.dev")
            .then(res => res.json()) 
            .then(data => {
                clearTimeout(timeoutId);
                if(data) {
                    globalProductsCache = data;
                }
                resolve(globalProductsCache);
            })
            .catch(err => {
                clearTimeout(timeoutId);
                console.error("Gagal narik data dari Cloudflare:", err);
                globalFetchPromise = null;
                reject(err);
            });
    });
    
    return globalFetchPromise;
}


/* ==========================================
   HELPER FUNCTIONS (Alat Bantu)
========================================== */
function hide(el) { let e = document.querySelector(el); if(e) e.style.display = "none"; }
function show(el, type="block") { let e = document.querySelector(el); if(e) e.style.display = type; }
function showLoader() { let l = document.getElementById("loader"); if(l) l.classList.remove("hide"); }
function hideLoader() { let l = document.getElementById("loader"); if(l) l.classList.add("hide"); }

function formatSold(num) {
    if(!num) return "0 terjual";
    if(num < 1000) return num + " terjual";
    let rb = Math.floor(num / 100) / 10; 
    return rb + "rb+ terjual";
}

window.showToast = function(msg, color="#22c55e") {
    let t = document.getElementById("toast");
    if(!t) return;
    
    // Deteksi otomatis ini pesan eror atau sukses dari warnanya
    let isError = color === "rgb(255, 0, 0)" || color === "red" || color.includes("255, 0, 0") || color.includes("ef4444");
    
    // Reset dan atur kelas CSS buat nentuin temanya
    t.className = "toast"; 
    t.classList.add(isError ? "error" : "success");

    // Teks Judul dan Ikon SVG (Centang atau Silang)
    let titleText = isError ? "OOPS! Error..." : "YAY! Success!";
    let iconSvg = isError 
        ? `<svg viewBox="0 0 24 24"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>`
        : `<svg viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;

    // Suntik struktur HTML Card ke dalam Toast
    t.innerHTML = `
        <div class="toast-icon-box">
            ${iconSvg}
        </div>
        <div class="toast-content">
            <div class="toast-title">${titleText}</div>
            <div class="toast-desc">${msg}</div>
        </div>
        <button class="toast-close-btn" onclick="document.getElementById('toast').classList.remove('show')">✖</button>
    `;

    // Hapus sisa-sisa style warna bawaan kode lama biar murni pakai CSS baru
    t.style.background = "";
    t.style.border = "";
    
    // Trik biar animasinya jalan mulus dari kanan ke tengah
    setTimeout(() => {
        t.classList.add("show");
    }, 10);
    
    // Reset timer kalau diklik berulang, dan otomatis hilang setelah 4 detik
    clearTimeout(window.toastTimer);
    window.toastTimer = setTimeout(() => { 
        t.classList.remove("show"); 
    }, 4000); 
}

/* ==========================================
   BROWSER BACK BUTTON LOGIC
========================================== */
window.addEventListener("popstate", (e) => {
    if(typeof closeConfirmModal === "function") closeConfirmModal();

    if (e.state) {
        let view = e.state.view;
        if (view === 'home') goHome(true);
        else if (view === 'category') openCategory(e.state.id, true);
        else if (view === 'product') openProduct(e.state.id, true);
        else if (view === 'page') openPage(e.state.id, true);
        else if (view === 'payment') restorePaymentPage(e.state.id);
    } else {
        // FIX: Cek dulu! Kalau ada '#' di URL, JANGAN di-reload ke Home!
        if (!window.location.hash) {
            goHome(true); 
        }
    }
});

// ==========================================
// FIX: DETEKSI KLIK MENU DARI BERANDA
// ==========================================
window.addEventListener("hashchange", () => {
    let hash = window.location.hash;
    // Kalau link yang diklik itu Cek Pesanan, FAQ, dll langsung buka halamannya tanpa reload
    if (hash === "#cekPesananPage" || hash === "#faqPage" || hash === "#privacyPage" || hash === "#termsPage") {
        openPage(hash.replace("#", ""));
    }
});

/* ==========================================
   CARD GENERATOR (REVISI FIX: INFO DI ATAS, STOK DI BAWAH HARGA)
========================================== */
function createCardHTML(id, p) {
    let price = p.price || 0;
    let finalPrice = price;
    let discountHTML = "";
    let badgesHTML = "";
    let countdownHTML = ""; 
    let topOffset = 0;

    if(p.discount) {
        let percent = p.discount.percent || 0;
        let isDiscountValid = false;
        let showCountdown = false;

        if (p.discount.isPermanent) {
            isDiscountValid = true;
        } else if (p.discount.end) {
            let now = new Date(); 
            let end = new Date(p.discount.end);
            if(now < end) {
                isDiscountValid = true;
                showCountdown = true;
            }
        }

        if(isDiscountValid) {
            finalPrice = price - (price * percent / 100);
            discountHTML = `<div class="c-old-price"><s>Rp${price.toLocaleString()}</s><span class="c-disc-badge">-${percent}%</span></div>`;
            
            // Ambil teks dari kolom 'Label Diskon' di admin. Kalau admin lupa ngisi, balikin ke teks default
            let badgeText = p.discount.label ? p.discount.label.toUpperCase() : (showCountdown ? "FLASH SALE" : "PROMO");

            if (showCountdown) {
                badgesHTML += `<div class="p-flash-badge" style="top: ${topOffset}px;">${badgeText}</div>`;
                countdownHTML = `<div class="p-card-countdown" data-end="${p.discount.end}">⏳ Menghitung...</div>`;
            } else {
                badgesHTML += `<div class="p-flash-badge" style="top: ${topOffset}px; background: #8b5cf6;">${badgeText}</div>`; 
            }
            topOffset += 24;
        }
    }

   if(p.popular) badgesHTML += `<div class="p-popular-badge" style="top: ${topOffset}px;">🔥 PALING LARIS</div>`;
    let rating = p.rating || "5.0";

    // === GENERATOR SVG ICON BERDASARKAN PILIHAN ADMIN ===
    let bText = p.badgeText || "PROSES CEPAT";
    let bIcon = p.badgeIcon || "cepat";
    let bSvg = "";

    if (bIcon === "cepat") {
        bSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="transform: skewX(-15deg);"><line x1="1" y1="8" x2="5" y2="8"></line><line x1="3" y1="12" x2="7" y2="12"></line><line x1="2" y1="16" x2="5" y2="16"></line><circle cx="14" cy="12" r="7"></circle><polyline points="14 9 14 12 17 12"></polyline></svg>`;
    } else if (bIcon === "aman") {
        bSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`;
    } else if (bIcon === "cek") {
        bSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
    } else if (bIcon === "jam") {
        bSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
    } else if (bIcon === "api") {
        bSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19c-2.5 2-6.5 2-9 0-3-2.5-2-7 1-10 1.5-1.5 3-2 3-5 1 2 4 4 6 7 2 3.5 0 6-1 8z"></path></svg>`;
    } else if (bIcon === "bintang") {
        bSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
    }

    return `
    <div class="p-card" onclick="openProduct('${id}')">
        <div class="p-img-box">${badgesHTML}<img src="${p.logo}" alt="produk">${countdownHTML}</div>
        <div class="p-body">
            <div class="p-tags"><span class="c-tag">${(p.category || 'PRODUK').toUpperCase()}</span></div>
            <h3 class="p-title">${p.name}</h3>
            
            <div class="p-info">
                <span style="color: #10b981; display: inline-flex; align-items: center; gap: 4px; font-weight: 800; text-transform: uppercase;">
                    ${bSvg} ${bText}
                </span>
                <span style="color: #64748b;">|</span> 
                <span style="color: #fbbf24; font-weight: 800; display: inline-flex; align-items: center; gap: 2px;">★ ${rating}</span>
            </div> 
            
            <div class="p-price-area">
                ${discountHTML}
                <div class="p-final-price">Rp${Math.floor(finalPrice).toLocaleString()}</div>
                <div class="p-stock-pill" style="margin-top: 6px; display: inline-block;">Sisa stock ${p.stock || 0}</div>
            </div>
            
            <div style="display: flex; gap: 8px;">
                <button class="p-btn" style="flex: 1;" onclick="event.stopPropagation(); openProduct('${id}')">Beli Langsung</button>
                <button class="p-btn" style="background: #f59e0b; width: 45px; padding: 10px 0; border-radius: 8px; display: flex; align-items: center; justify-content: center; gap: 2px;" onclick="event.stopPropagation(); addToCart('${id}')">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
                    <span style="font-weight: 900; font-size: 15px;">+</span>
                </button>
            </div>
        </div>
    </div>`;
}

/* ==========================================
   NAVIGASI (HOME & INFO PAGES)
========================================== */
window.goHome = function() {
    window.location.href = "index.html";
}

window.openPage = function(pageId) {
    if (window.location.pathname.includes("checkout")) {
        window.location.href = "index.html#" + pageId;
        return;
    }
    
    hide(".banner"); hide(".popular-section"); hide(".category"); hide("#homeProductSection");
    hide("#faqPage"); hide("#privacyPage"); hide("#termsPage"); hide("#cekPesananPage");
    show("#" + pageId); 
    window.scrollTo(0,0);
}

/* ==========================================
   KATEGORI & PRODUK LOGIC (SEAMLESS HOMEPAGE)
========================================== */
window.openCategory = async function(name, fromPopState = false) {
    if(!fromPopState) history.pushState({ view: 'home' }, "", "#kategori-" + name.replace(/\s+/g, '-'));

    // Highlight kategori yang lagi dipencet (Kasih efek nyala)
    document.querySelectorAll(".category-card").forEach(el => {
        let onClickAttr = el.getAttribute("onclick");
        if(onClickAttr && onClickAttr.includes(`'${name}'`)) {
            el.classList.add("active-cat");
        } else {
            el.classList.remove("active-cat");
        }
    });

    // PENTING: Jangan sembunyikan banner & kategori! Tetap di beranda!
    hide("#productPage"); hide("#paymentStatusPage"); hide("#cekPesananPage"); hide("#faqPage"); hide("#privacyPage"); hide("#termsPage");
    show(".banner"); show(".popular-section"); show(".category"); show("#homeProductSection");

    let listItems = document.getElementById("listItems");
    document.getElementById("subCategoryBox").style.display = "none";
    listItems.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: #0ea5e9; font-weight: bold; font-size: 15px;">Memuat produk...</div>';

    try {
        const data = await window.getProductsData();
        if(!data) {
            listItems.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; color: #9ca3af;">Belum ada produk.</div>';
            return;
        }
        currentCategoryData = {}; let subCategories = new Set(); activeSubCategory = "ALL"; 

        for(let id in data) {
            let p = data[id];
            // LOGIKA FILTER: Jika 'semua', sikat semua. Jika bukan, sesuaikan namanya.
            if(name === "semua" || p.category === name) {
                currentCategoryData[id] = p;
                if(p.subcategory) subCategories.add(p.subcategory);
            }
        }

        let subBox = document.getElementById("subCategoryBox");
        // Munculkan tombol Sub-kategori HANYA jika bukan di tab "semua" (biar rapi)
        if(subCategories.size > 0 && name !== "semua") {
            let subHtml = `<button class="sub-btn active" onclick="filterSub('ALL', this)">SEMUA</button>`;
            subCategories.forEach(sub => { subHtml += `<button class="sub-btn" onclick="filterSub('${sub}', this)">${sub.toUpperCase()}</button>`; });
            subBox.innerHTML = subHtml;
            subBox.style.display = "flex";
        }
        
        renderList(); 
        
    } catch(err) { 
        console.error(err); 
        listItems.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; background: #1e293b; border-radius: 12px; border: 1px solid #334155; margin-top: 10px;">
                <h2 style="color: #ef4444; font-size: 24px; font-weight: bold; margin-bottom: 10px;">Oops, something went wrong.</h2>
                <p style="color: #cbd5e1; font-size: 14px; margin-bottom: 20px;">Gagal memuat data, silakan refresh.</p>
                <button onclick="location.reload()" style="background: #0ea5e9; color: white; border: none; padding: 10px 25px; border-radius: 8px; cursor: pointer; font-weight: bold; font-size: 14px; transition: 0.2s; box-shadow: 0 4px 15px rgba(14, 165, 233, 0.3);">
                    REFRESH
                </button>
            </div>
        `;
    }
}

window.filterSub = function(subName, btnElement) {
    activeSubCategory = subName;
    let btns = document.querySelectorAll('.sub-btn');
    btns.forEach(btn => btn.classList.remove('active'));
    btnElement.classList.add('active');
    renderList(); 
}

function renderList() {
    let searchInput = document.getElementById("searchProductInput");
    let keyword = searchInput ? searchInput.value.toLowerCase().trim() : "";
    let html = "";

    for(let id in currentCategoryData) {
        let p = currentCategoryData[id];
        let matchSub = (activeSubCategory === "ALL" || p.subcategory === activeSubCategory);
        let matchSearch = !keyword || 
            (p.name && p.name.toLowerCase().includes(keyword)) || 
            (p.category && p.category.toLowerCase().includes(keyword)) || 
            (p.subcategory && p.subcategory.toLowerCase().includes(keyword));

        if(matchSub && matchSearch) {
            html += createCardHTML(id, p);
        }
    }

    document.getElementById("listItems").innerHTML = html || `
        <div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; color: #94a3b8; background: #1e293b; border-radius: 12px; border: 1px dashed #334155;">
            Produk "<b>${keyword}</b>" tidak ditemukan.
        </div>`;
    window.initCardCountdowns();
}

window.searchProductLogic = function() {
    renderList();
}

window.openProduct = function(id) {
    window.location.href = "checkout.html?id=" + id;
}

/* ==========================================
   HARGA & DISKON
========================================== */
function showPrice(data) {
    let price = data.price || 0;
    let final = price;
    let totalDiscount = 0;
    let hasAnyDiscount = false;

    if(document.getElementById("sumProduct")) document.getElementById("sumProduct").innerText = data.name || "Produk";
    if(document.getElementById("sumSubtotal")) document.getElementById("sumSubtotal").innerText = "Rp" + price.toLocaleString();

    if(data.discount) {
        let isDiscountValid = false;
        if (data.discount.isPermanent) {
            isDiscountValid = true;
        } else if (data.discount.end) {
            let now = new Date(); let end = new Date(data.discount.end);
            if(now < end) isDiscountValid = true;
        }
        if(isDiscountValid) { 
            final = price - (price * (data.discount.percent || 0) / 100); 
            hasAnyDiscount = true; 
        }
    }

    if(discountPercent > 0) {
        final = final - (final * discountPercent / 100);
        hasAnyDiscount = true;
    }
    totalDiscount = price - final;
    
    let discountRow = document.getElementById("sumDiscountRow");
    if(totalDiscount > 0) {
        document.getElementById("sumDiscount").innerText = "- Rp" + Math.floor(totalDiscount).toLocaleString();
        if(discountRow) discountRow.style.display = "flex";
    } else { if(discountRow) discountRow.style.display = "none"; }

    let roundedFinal = Math.floor(final);
    let serviceFeeRow = document.getElementById("sumServiceFeeRow");
    
    if (hasAnyDiscount && final % 1000 !== 0) { 
        roundedFinal = Math.ceil(final / 1000) * 1000;
        let serviceFee = roundedFinal - final;
        if(serviceFeeRow) serviceFeeRow.style.display = "flex";
        document.getElementById("sumServiceFee").innerText = "+ Rp" + Math.floor(serviceFee).toLocaleString();
        document.getElementById("feePercent").innerText = `(${((serviceFee / final) * 100).toFixed(2)}%)`;
    } else {
        if(serviceFeeRow) serviceFeeRow.style.display = "none";
    }

    window.lastBaseRoundedPrice = roundedFinal;
    let feeCalc = window.calculatePaymentFee(roundedFinal, window.selectedPaymentOption);
    let systemFee = feeCalc.totalFee + window.kodeUnik;

    let systemFeeRow = document.getElementById("sumSystemFeeRow");
    let systemFeeText = document.getElementById("sumSystemFee");
    let systemFeeLabel = document.getElementById("sumSystemFeeLabel");

    if(systemFeeLabel) systemFeeLabel.innerText = feeCalc.shortLabel;
    if(systemFeeRow && systemFeeText) {
        systemFeeRow.style.display = "flex";
        systemFeeText.innerText = "+ Rp" + systemFee.toLocaleString();
    }

    // --- UPDATE TOTAL AKHIR (DIJAMIN BULAT) ---
    currentPrice = Math.floor(roundedFinal + systemFee); 
    if(document.getElementById("sumTotal")) document.getElementById("sumTotal").innerText = "Rp" + currentPrice.toLocaleString();
    window.updateAccordionPrices();
}

window.renderCartUI = async function() {
    window.isCartMode = true; 
    let cart = JSON.parse(localStorage.getItem('rv_cart')) || [];
    
    // SEMBUNYIKAN FORM ISI DATA BIAR FOKUS KE TROLI DULU
    let formArea = document.getElementById("checkoutFormArea");
    if(formArea) formArea.style.display = "none";

    // Bikin list keranjang full layar ke kanan (Mode Desktop)
    let layoutGrid = document.querySelector(".product-layout-grid");
    if(layoutGrid) layoutGrid.style.gridTemplateColumns = "1fr";

    document.getElementById("productName").innerHTML = '<div style="display: flex; align-items: center; gap: 10px;"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg> Keranjang Belanja</div>';
    document.getElementById("productLogo").style.display = "none";
    let tagBox = document.querySelector(".tags");
    if(tagBox) tagBox.style.display = "none";
    
    let descArea = document.getElementById("productDesc");
    let titleDesc = descArea.previousElementSibling; 
    if(titleDesc && titleDesc.tagName === "H3") titleDesc.innerText = "Daftar Item Anda";

    if(cart.length === 0) {
        descArea.innerHTML = "<div style='text-align:center; padding: 40px 20px;'><h3 style='color:#ef4444; margin-bottom:10px;'>Keranjang Kosong!</h3><p style='color: #9ca3af;'>Yuk cari produk menarik di beranda.</p></div>";
        document.getElementById("sumProduct").innerText = "-";
        document.getElementById("sumSubtotal").innerText = "Rp0";
        document.getElementById("sumTotal").innerText = "Rp0";
        return;
    }

    const allProducts = await window.getProductsData();
    let html = "";
    let totalPrice = 0;
    let summaryTextHtml = ""; // Buat nampung list "x1 Produk"

    cart.forEach((item, index) => {
        let p = allProducts ? allProducts[item.id] : null;
        if(p) {
            let itemPrice = p.price;
            if(p.discount) {
                let isDiscountValid = false;
                if (p.discount.isPermanent) {
                    isDiscountValid = true;
                } else if (p.discount.end && new Date() < new Date(p.discount.end)) {
                    isDiscountValid = true;
                }
                if(isDiscountValid) {
                    itemPrice = itemPrice - (itemPrice * p.discount.percent / 100);
                }
            }
            totalPrice += (itemPrice * item.qty);
            
            // Format List Produk di Kotak Ringkasan Pembayaran Kanan
            summaryTextHtml += `<div style="margin-bottom: 4px; font-size: 13px; line-height: 1.4;"><span style="color:#0ea5e9; font-weight:bold;">x${item.qty}</span> ${p.name}</div>`;

            // Tampilan List Keranjang di Kiri
            html += `
            <div style="display: flex; align-items: center; justify-content: space-between; background: #0f172a; padding: 12px; border-radius: 10px; border: 1px solid #334155; margin-bottom: 12px; box-shadow: 0 4px 10px rgba(0,0,0,0.2);">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <img src="${p.logo}" style="width: 45px; height: 45px; border-radius: 8px; object-fit: cover; border: 1px solid #1e293b;">
                    <div>
                        <div style="font-weight: bold; font-size: 14px; color: white; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;">${p.name}</div>
                        <div style="color: #10b981; font-size: 13px; font-weight: bold; margin-top: 4px;">Rp${Math.floor(itemPrice).toLocaleString()}</div>
                    </div>
                </div>
                <div style="display: flex; align-items: center; gap: 10px; background: #1e293b; padding: 4px; border-radius: 6px;">
                    <button onclick="updateCartQty(${index}, -1)" style="background: transparent; color: #cbd5e1; border: none; width: 24px; height: 24px; font-size: 16px; cursor: pointer; font-weight: bold;">-</button>
                    <span style="color: white; font-size: 14px; min-width: 15px; text-align: center; font-weight: bold;">${item.qty}</span>
                    <button onclick="updateCartQty(${index}, 1)" style="background: transparent; color: #0ea5e9; border: none; width: 24px; height: 24px; font-size: 16px; cursor: pointer; font-weight: bold;">+</button>
                </div>
            </div>`;
        }
    });

    // Tambahin Tombol Lanjut Pembayaran KHUSUS di Halaman Keranjang
    html += `
    <div id="cartActionBox" style="margin-top: 25px; padding-top: 20px; border-top: 1px dashed #334155; text-align: right;">
        <div style="margin-bottom: 15px;">
            <span style="color: #9ca3af; font-size: 14px; margin-right: 10px;">Total Harga:</span>
            <span style="color: #22c55e; font-size: 24px; font-weight: bold;">Rp${Math.floor(totalPrice).toLocaleString()}</span>
        </div>
        <button onclick="lanjutKePembayaran()" style="background: #0ea5e9; color: white; border: none; padding: 14px 20px; border-radius: 8px; font-size: 15px; font-weight: bold; cursor: pointer; transition: 0.2s; width: 100%; box-shadow: 0 4px 15px rgba(14, 165, 233, 0.3);">Checkout</button>
    </div>`;

    descArea.innerHTML = html;
    window.cartRawTotal = totalPrice;
    window.cartSummaryNames = summaryTextHtml; // Lempar tulisan ke fungsi ringkasan
    window.showCartPrice();
};

// Fungsi Baru: Memunculkan Form Kanan Pas Tombol Checkout Ditekan
window.lanjutKePembayaran = function() {
    let formArea = document.getElementById("checkoutFormArea");
    let cartAction = document.getElementById("cartActionBox");
    let layoutGrid = document.querySelector(".product-layout-grid");
    
    if(formArea) formArea.style.display = "flex"; // Munculin form isi data
    if(cartAction) cartAction.style.display = "none"; // Umpetin tombol checkout keranjang
    
    // Balikin layout form supaya jadi dua kolom lagi (kiri produk, kanan form)
    if(layoutGrid) layoutGrid.style.gridTemplateColumns = "";
    
    // Auto scroll ke form nya biar halus
    window.scrollTo({ top: formArea.offsetTop - 100, behavior: 'smooth' });
}

window.showCartPrice = function() {
    let final = window.cartRawTotal || 0;
    let totalDiscount = 0;

    // Pasang List Produk Rinci di Ringkasan
    document.getElementById("sumProduct").innerHTML = window.cartSummaryNames || "Keranjang Kosong";
    document.getElementById("sumSubtotal").innerText = "Rp" + Math.floor(final).toLocaleString();

    if(discountPercent > 0) {
        let discAmount = final * discountPercent / 100;
        final = final - discAmount;
        totalDiscount = discAmount;
    }
    
    let discountRow = document.getElementById("sumDiscountRow");
    if(totalDiscount > 0) {
        document.getElementById("sumDiscount").innerText = "- Rp" + Math.floor(totalDiscount).toLocaleString();
        if(discountRow) discountRow.style.display = "flex";
    } else { 
        if(discountRow) discountRow.style.display = "none"; 
    }

    // --- TAMBAHAN: LOGIKA BIAYA LAYANAN (PEMBULATAN) BUAT KERANJANG ---
    let roundedFinal = final;
    let serviceFeeRow = document.getElementById("sumServiceFeeRow");
    
    if (final % 1000 !== 0) { 
        roundedFinal = Math.ceil(final / 1000) * 1000;
        let serviceFee = roundedFinal - final;
        if(serviceFeeRow) serviceFeeRow.style.display = "flex";
        document.getElementById("sumServiceFee").innerText = "+ Rp" + Math.floor(serviceFee).toLocaleString();
        document.getElementById("feePercent").innerText = `(${((serviceFee / final) * 100).toFixed(2)}%)`;
    } else {
        if(serviceFeeRow) serviceFeeRow.style.display = "none";
    }

    window.lastBaseRoundedPrice = roundedFinal;
    let feeCalc = window.calculatePaymentFee(roundedFinal, window.selectedPaymentOption);
    let systemFee = feeCalc.totalFee + window.kodeUnik;

    let systemFeeRow = document.getElementById("sumSystemFeeRow");
    let systemFeeText = document.getElementById("sumSystemFee");
    let systemFeeLabel = document.getElementById("sumSystemFeeLabel");

    if(systemFeeLabel) systemFeeLabel.innerText = feeCalc.shortLabel;
    if(systemFeeRow && systemFeeText) {
        systemFeeRow.style.display = "flex";
        systemFeeText.innerText = "+ Rp" + systemFee.toLocaleString();
    }

    // --- UPDATE TOTAL AKHIR ---
    currentPrice = Math.floor(roundedFinal + systemFee);
    if(document.getElementById("sumTotal")) document.getElementById("sumTotal").innerText = "Rp" + currentPrice.toLocaleString();
    window.updateAccordionPrices();
};

window.applyDiscount = async function() {
    try {
        let code = document.getElementById("discountInput").value.trim().toUpperCase();
        if(!code) return showToast("Masukkan kode diskon dulu!", "red");
        
        // [REST API] Nembak sekali lalu putus (0 Koneksi)
        const res = await fetch(`https://stockrv-fce01-default-rtdb.asia-southeast1.firebasedatabase.app/discountCodes/${code}.json`);
        const data = await res.json();
        
        if(!data) return showToast("Kode diskon tidak valid!", "red");
        if((data.used || 0) >= (data.maxUse || 0)) return showToast("Batas pemakaian kode habis!", "red");
        if(new Date(data.exp) < new Date()) return showToast("Kode diskon expired!", "red");

        discountPercent = data.percent || 0;
        currentDiscountCode = code;
        showToast("Diskon " + discountPercent + "% berhasil diterapkan!", "rgb(0, 248, 12)");

        // FIX: Cek apakah sedang di mode keranjang atau beli langsung
        if (window.isCartMode) {
            window.showCartPrice();
        } else {
            const products = await window.getProductsData();
            if(products && products[selectedProductID]) showPrice(products[selectedProductID]);
        }
    } catch(err) { 
        console.error(err); 
        showToast("Terjadi kesalahan sistem!", "red"); 
    }
}

/* ==========================================
   CHECKOUT, INVOICE & TELEGRAM (SUPPORT KERANJANG)
========================================== */

window.isValidEmailFormat = function(email) {
    return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,10}$/.test(email);
}

window.validateEmailLive = function(el) {
    // Otomatis hapus spasi kalau user ngetik atau paste spasi
    if (/\s/.test(el.value)) {
        el.value = el.value.replace(/\s+/g, "");
    }
    let val = el.value.trim();
    let errText = document.getElementById("emailError");

    if (!val) {
        el.style.borderColor = "#475569";
        if (errText) errText.style.display = "none";
        return;
    }

    if (window.isValidEmailFormat(val)) {
        el.style.borderColor = "#10b981"; // Hijau kalau valid
        if (errText) errText.style.display = "none";
    } else {
        el.style.borderColor = "#ef4444"; // Merah kalau format salah
        if (errText) errText.style.display = "block";
    }
}

window.checkout = async function() {
    try {
        let countryCode = document.getElementById("selectedCountryCode").innerText;
        let waRaw = document.getElementById("waInput").value.trim();
        if(waRaw.startsWith("0")) waRaw = waRaw.substring(1); 
        let wa = waRaw ? (countryCode + waRaw) : "";

        let catatan = document.getElementById("catatanInput").value.trim(); 
        let nama = document.getElementById("namaInput").value.trim();
        let emailEl = document.getElementById("emailInput");
        let email = emailEl.value.trim().toLowerCase();

        if(!wa) return showToast("Isi nomor WA terlebih dahulu!", "red");
        if(!email) return showToast("Isi Email terlebih dahulu!", "red");
        if(!window.isValidEmailFormat(email)) {
            emailEl.focus();
            window.validateEmailLive(emailEl);
            return showToast("Format email tidak valid!", "red");
        }
        if(!nama) return showToast("Isi Nama Lengkap terlebih dahulu!", "red");

        const products = await window.getProductsData();
        let paymentMethod = document.getElementById("payMethod").value;

        // --- LOGIKA CABANG: KERANJANG VS BELI LANGSUNG ---
        if (window.isCartMode) {
            let cart = JSON.parse(localStorage.getItem('rv_cart')) || [];
            if(cart.length === 0) return alert("Keranjang kosong! Silakan belanja dulu.");
            
            // Validasi stok semua barang di keranjang
            let cartItemsData = [];
            for(let item of cart) {
                let p = products[item.id];
                if(!p) return alert("Error: Ada produk yang tidak ditemukan!");
                if(p.stock < item.qty) return alert(`Mohon maaf, stock produk ${p.name} sisa ${p.stock}!`);
                cartItemsData.push({ id: item.id, name: p.name, qty: item.qty, price: p.price });
            }

            pendingOrderData = { 
                wa: wa, nama: nama, email: email, payment: paymentMethod, catatan: catatan,
                isCart: true, cartItems: cartItemsData,
                productNameSummary: "Keranjang Belanja (" + cart.length + " Item)"
            };
            
            document.getElementById("mItem").innerText = cart.length + " Item Keranjang";
            
            // Bikin list rincian produk buat ditampilin di popup konfirmasi
            let modalProductList = "";
            cartItemsData.forEach(item => {
                modalProductList += `<div style="font-size: 12px; margin-bottom: 3px; line-height: 1.3;"><span style="color:#0ea5e9; font-weight:bold;">x${item.qty}</span> ${item.name}</div>`;
            });
            document.getElementById("mProduct").innerHTML = modalProductList;
            
        } else {
            // Mode Single / Beli Langsung
            const data = products ? products[selectedProductID] : null;
            if(!data) return alert("Error: Produk tidak ditemukan di sistem!");
            if(data.stock <= 0) return alert("Mohon maaf, stock produk habis!");

            pendingOrderData = { 
                wa: wa, nama: nama, email: email, data: data, payment: paymentMethod, catatan: catatan,
                isCart: false, productNameSummary: data.name
            };

            document.getElementById("mItem").innerText = data.name;
            document.getElementById("mProduct").innerText = (data.subcategory || data.category || "PRODUK").toUpperCase();
        }

        document.getElementById("mPayment").innerText = paymentMethod;

        let cb = document.getElementById("agreeTerms");
        let btn = document.getElementById("btnPesanSekarang");
        if(cb && btn) {
            cb.checked = false;
            btn.disabled = true;
            btn.style.opacity = "0.5";
            btn.style.cursor = "not-allowed";
        }
        show("#confirmModal", "flex");
    } catch(err) { 
        console.error("ERROR CHECKOUT:", err);
        alert("Sistem Error Bang: " + err.message); 
    }
}

window.closeConfirmModal = function() { hide("#confirmModal"); }

window.proceedToWA = async function() {
    if(!pendingOrderData) return;
    showLoader();

    try {
        let payload = {
            productId: window.isCartMode ? "CART" : selectedProductID,
            productNameSummary: pendingOrderData.productNameSummary,
            cartItems: window.isCartMode ? pendingOrderData.cartItems : null,
            isCart: window.isCartMode,
            payment: pendingOrderData.payment,
            paymentOptionId: document.getElementById("payOptionId") ? document.getElementById("payOptionId").value : "",
            wa: pendingOrderData.wa,
            nama: pendingOrderData.nama,
            email: pendingOrderData.email,
            catatan: pendingOrderData.catatan || "-",
            discountCode: currentDiscountCode || "",
            kodeUnik: window.kodeUnik
        };

        // SEKARANG NEMBAK KE WORKER PERTAMA LU DENGAN TAMBAHAN /checkout DI BELAKANGNYA
        const response = await fetch("https://api.revine-network.workers.dev/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        
        if (!result.success) throw new Error(result.error || "Gagal memproses pesanan di server.");

        currentOrderId = result.orderId;
        currentRefNumber = result.noReferensi || "-";
        currentPrice = result.finalPrice;
        let waktuExpiredMutlak = result.expiredAt;

        let localHistory = JSON.parse(localStorage.getItem('rv_history')) || [];
        if (!localHistory.find(h => h.id === currentOrderId)) {
            localHistory.unshift({
                id: currentOrderId,
                noReferensi: currentRefNumber,
                date: new Date().toLocaleDateString('id-ID'),
                product: pendingOrderData.productNameSummary,
                price: currentPrice,
                status: "Menunggu Pembayaran"
            });
            localStorage.setItem('rv_history', JSON.stringify(localHistory));
        }
        
        history.pushState({ view: 'payment', id: currentOrderId }, "", "#payment-" + currentOrderId);
        localStorage.setItem("lastView", JSON.stringify({ view: 'payment', id: currentOrderId }));

        document.getElementById("payOrderId").innerText = currentOrderId;
        if (document.getElementById("payRefNumber")) document.getElementById("payRefNumber").innerText = currentRefNumber;
        document.getElementById("payTotalDisplay").innerText = "Rp" + Math.floor(currentPrice).toLocaleString();
        document.getElementById("payProductName").innerText = pendingOrderData.productNameSummary; 
        document.getElementById("payMethodDisplay").innerText = pendingOrderData.payment; 
        if (document.getElementById("payNama")) document.getElementById("payNama").innerText = window.maskName(pendingOrderData.nama);
        document.getElementById("payWANumber").innerText = window.maskPhone(pendingOrderData.wa);
        if (document.getElementById("payEmail")) document.getElementById("payEmail").innerText = window.maskEmail(pendingOrderData.email);
        document.getElementById("payCatatan").innerText = pendingOrderData.catatan || "-";

        startPaymentTimer(waktuExpiredMutlak); 

        if (window.isCartMode) {
            localStorage.removeItem("rv_cart");
            window.updateCartBadge();
        }

        setPaymentInstruction(pendingOrderData.payment, window.selectedPaymentOption, currentPrice);
        closeConfirmModal();
        hide(".banner"); hide(".flashsale"); hide(".best"); hide(".category"); hide(".popular-section"); 
        hide("#productList"); hide("#productPage"); hide("#cekPesananPage");
        show("#paymentStatusPage"); 
        window.scrollTo(0,0); 
        listenToOrderStatus(currentOrderId);

    } catch (err) {
        console.error(err);
        alert("Sistem Checkout Error: " + err.message);
    } finally {
        hideLoader();
    }
}

window.setPaymentInstruction = function(method, optData = null, amount = 0) {
    let qrisSec = document.getElementById("qrisSection");
    if (!qrisSec) return;

    // Reset / sembunyikan QRIS dinamis dulu tiap ganti instruksi
    if (typeof window.hideDynamicQRIS === "function") window.hideDynamicQRIS();
    qrisSec.style.display = "block";

    let opt = optData || window.selectedPaymentOption;
    if (opt && opt.instructionDetail) {
        // Khusus QRIS Dinamis (sembunyikan kotak #qrisSection biar nggak muncul kotak kosong)
        if (opt.instructionType === "qris_dynamic") {
            qrisSec.style.display = "none";
            qrisSec.innerHTML = "";

            let basePrice = typeof currentPrice !== "undefined" ? currentPrice : 0;
            let finalAmount = Math.floor(Number(amount || basePrice || 0));
            if (!finalAmount) {
                let dispText = document.getElementById("payTotalDisplay")?.innerText || "";
                finalAmount = parseInt(dispText.replace(/[^\d]/g, ""), 10) || 0;
            }

            if (typeof window.renderDynamicQRIS === "function") {
                window.renderDynamicQRIS(opt.instructionDetail, finalAmount);
            }
            return;
        }

        if (opt.instructionType === "qris") {
            let imgUrl = window.convertGithubMediaUrl(opt.instructionDetail);
            qrisSec.innerHTML = `<p style="color: white; margin-bottom: 10px;">Scan ${opt.name || method} ini untuk membayar:</p><img src="${imgUrl}" style="width: 200px; border-radius: 10px; margin-bottom: 10px; background:white; padding:10px;"><br><p style="font-size: 12px; color: #cbd5e1;">Pastikan nominal sesuai dengan Total Bayar.</p>`;
            return;
        } else {
            qrisSec.innerHTML = `<p style="color: white; margin-bottom: 10px;">Transfer ke ${opt.name || method}:</p><h2 style="color: #3b82f6;">${opt.instructionDetail}</h2>${opt.accountName ? `<p style="font-size: 12px; color: #cbd5e1; margin-top: 10px;">A/N: ${opt.accountName}</p>` : ""}`;
            return;
        }
    }

    if (method === "QRIS") {
        qrisSec.innerHTML = `<p style="color: white; margin-bottom: 10px;">Scan QRIS ini untuk membayar:</p><img src="https://i.imgur.com/j4n2X1Q.jpeg" style="width: 200px; border-radius: 10px; margin-bottom: 10px; background:white; padding:10px;"><br> <p style="font-size: 15px; color: #cbd5e1;">(refresh jika qris tidak muncul)</p> <p style="font-size: 12px; color: #cbd5e1;">Pastikan nominal sesuai dengan Total Bayar.</p>`;
    } else if (method === "Dana" || method === "Gopay" || method === "ShopeePay") {
        qrisSec.innerHTML = `<p style="color: white; margin-bottom: 10px;">Transfer ke nomor ${method}:</p><h2 style="color: #3b82f6;">0896-3642-9860</h2><p style="font-size: 12px; color: #cbd5e1; margin-top: 10px;">A/N: ILYAS MAULANA YUSUF</p>`;
    } else {
        qrisSec.innerHTML = `<p style="color: white; margin-bottom: 10px;">Transfer ke Rekening ${method}:</p><h2 style="color: #10b981;">901547937250</h2><p style="font-size: 12px; color: #cbd5e1; margin-top: 10px;">A/N: ILYAS MAULANA YUSUF</p>`;
    }
};

/* ==========================================
   REAL-TIME UPDATE & TOMBOL LANJUT WA
========================================== */
window.listenToOrderStatus = function(orderId) {
    const btnConfirm = document.getElementById("btnConfirmWA"); 

    // Hapus timer polling kalau sebelumnya udah jalan
    clearInterval(window.pollingInterval);

    // [SISTEM POLLING] Nanya ke Firebase setiap 3 detik
    window.pollingInterval = setInterval(async () => {
        try {
            const res = await fetch(`https://stockrv-fce01-default-rtdb.asia-southeast1.firebasedatabase.app/orders/${orderId}.json`);
            const data = await res.json();
            if (!data) return;

            let badge = document.getElementById("payStatusBadge");
            let countdownEl = document.getElementById("payCountdown");
            
            // Tangkap 2 UI kita
            let uiMenunggu = document.getElementById("uiMenungguPembayaran");
            let uiSukses = document.getElementById("uiPembayaranSukses");

            if(badge) badge.innerText = data.status;

            if (data.status === "Selesai") {
                window.setTransactionProgress(4); // <--- FIX PROGRESS KE 4
                clearInterval(paymentTimerInterval);
                clearInterval(window.pollingInterval); // Stop nanya ke DB kalau udah selesai
                
                if(countdownEl) { countdownEl.innerText = "Selesai"; countdownEl.style.color = "#10b981"; }
                if(badge) badge.style.color = "#10b981";
                
                // HIDE UI LAMA, SHOW UI ANIMASI SUKSES (Dari Admin Tele)
                if(uiMenunggu) uiMenunggu.style.display = "none";
                if(uiSukses) uiSukses.style.display = "block";
                
                if(typeof confetti === "function") confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
            } 
            else if (data.status === "Dibatalkan" || data.status.includes("Expired")) {
                window.setTransactionProgress(2); // <--- BALIK KE 2 KALAU BATAL
                clearInterval(paymentTimerInterval);
                clearInterval(window.pollingInterval); 
                
                if(countdownEl) { countdownEl.innerText = "-"; countdownEl.style.color = "#ef4444"; }
                if(badge) badge.style.color = "#ef4444";
                
                // Balikin ke UI menunggu tapi di-lock
                if(uiMenunggu) uiMenunggu.style.display = "block";
                if(uiSukses) uiSukses.style.display = "none";
                
                let qrisSec = document.getElementById("qrisSection");
                let uploadArea = document.getElementById("uploadStrukArea");
                if(uploadArea) uploadArea.style.display = "none";
                
                if(qrisSec) qrisSec.innerHTML = `<h3 style="color: #ef4444;">Pembayaran Dibatalkan ❌</h3><p style="color: #cbd5e1; margin-top: 10px; font-size: 14px;">Pesanan ini telah dibatalkan atau kedaluwarsa.</p>`;
                if (typeof window.hideDynamicQRIS === "function") window.hideDynamicQRIS();
                if(btnConfirm) { btnConfirm.disabled = true; btnConfirm.innerText = "Pesanan Dibatalkan"; btnConfirm.style.background = "#ef4444"; btnConfirm.style.cursor = "not-allowed"; }
            }
            else if (data.status.includes("Manual") || data.status.includes("Proses")) {
                window.setTransactionProgress(3); // <--- STEP 3 NUNGGU ACC ADMIN
            }
            else {
                // FIX KEDAP KEDIP: Cek dulu OCR udah kerja apa belum. 
                if (!window.isOcrDone) {
                    window.setTransactionProgress(2); // <--- DEFAULT STEP 2
                    if(btnConfirm) { btnConfirm.disabled = true; btnConfirm.innerText = "Menunggu Pembayaran"; btnConfirm.style.background = "#64748b"; btnConfirm.style.cursor = "not-allowed"; }
                    if(badge) badge.style.color = "#f59e0b";
                }
            }
        } catch(err) { console.error("Error cek status:", err); }
    }, 3000); 
}

window.konfirmasiKeWA = function() {
    let adminWA = window.adminWA || "6283898777946";
    let refLine = currentRefNumber && currentRefNumber !== "-" ? `\nNo Referensi: *${currentRefNumber}*` : "";
    let textWA = `*ORDER REVINE VAULT*\n\nOrder ID: *${currentOrderId}*${refLine}\nStatus di Web: Selesai\n\n_Halo admin, pembayaran pesanan saya sudah dikonfirmasi. Mohon data pesanannya ya!_`;
    window.open(`https://wa.me/${adminWA}?text=${encodeURIComponent(textWA)}`, "_blank");
}
/* ==========================================
   TIMER & EXPIRED LOGIC
========================================== */
let paymentTimerInterval;

window.startPaymentTimer = function(expireTimeTimestamp) {
    clearInterval(paymentTimerInterval);
    let display = document.getElementById('payCountdown');

    paymentTimerInterval = setInterval(function () {
        let sekarang = Date.now();
        let sisaWaktu = expireTimeTimestamp - sekarang;

        // Kalau waktu habis
        if (sisaWaktu <= 0) {
            if (typeof window.hideDynamicQRIS === "function") window.hideDynamicQRIS();
            clearInterval(paymentTimerInterval);
            if (display) display.textContent = "00:00";
            handlePaymentExpired(); 
            return;
        }

        // Hitung sisa menit dan detik
        let minutes = Math.floor((sisaWaktu % (1000 * 60 * 60)) / (1000 * 60));
        let seconds = Math.floor((sisaWaktu % (1000 * 60)) / 1000);

        minutes = minutes < 10 ? "0" + minutes : minutes;
        seconds = seconds < 10 ? "0" + seconds : seconds;

        if (display) display.textContent = minutes + ":" + seconds;
        
    }, 1000);
}

window.handlePaymentExpired = async function() {
    let badge = document.getElementById("payStatusBadge");
    let contentArea = document.getElementById("paymentContentArea");
    
    if(badge) {
        badge.innerText = "Kedaluwarsa";
        badge.style.color = "#ef4444";
    }
    
    if(contentArea) {
        contentArea.innerHTML = `
            <div style="text-align: center; padding: 30px; background: rgba(239, 68, 68, 0.1); border-radius: 10px; border: 1px solid #ef4444;">
                <h3 style="color: #ef4444;">Pembayaran Kedaluwarsa</h3>
                <p style="font-size: 13px; color: #cbd5e1; margin-top: 10px;">
                    Batas waktu pembayaran telah habis. Silakan buat pesanan baru.
                </p>
            </div>`;
    }

    if(currentOrderId) {
        // [REST API] Update status expired via Cloudflare Worker 🛡️
        await fetch(`https://api.revine-network.workers.dev/expire-order`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId: currentOrderId })
        });
    }

}

/* ==========================================
   BANNER SLIDER (INFINITE PEEK CAROUSEL)
========================================== */
let currentSlide = 1; // Mulai dari 1 karena kita nambahin clone di paling kiri
let slideInterval; 
let isTransitioning = false;

window.initSlider = function() {
    const sliderWrapper = document.getElementById("bannerSlider");
    if (!sliderWrapper) return;
    const slides = sliderWrapper.querySelectorAll("img");
    const dotsContainer = document.getElementById("bannerDots");
    const totalOriginalSlides = slides.length;

    if (totalOriginalSlides <= 1) return;

    if (!sliderWrapper.dataset.cloned) {
        // TRIK INFINITE: Copy gambar terakhir, taruh di paling depan (kiri)
        const lastClone = slides[totalOriginalSlides - 1].cloneNode(true);
        sliderWrapper.insertBefore(lastClone, slides[0]);

        // Copy sisa gambar, taruh di paling belakang (kanan)
        slides.forEach(slide => {
            sliderWrapper.appendChild(slide.cloneNode(true));
        });
        sliderWrapper.dataset.cloned = "true";

        // Pasang posisi awal ke index 1 diam-diam tanpa animasi
        setTimeout(() => updateSlider(false), 50);
    }

    if(dotsContainer) {
        dotsContainer.innerHTML = "";
        for (let i = 0; i < totalOriginalSlides; i++) {
            const dot = document.createElement("div"); dot.classList.add("dot");
            if (i === 0) dot.classList.add("active");
            dot.onclick = () => { if (isTransitioning) return; currentSlide = i + 1; updateSlider(); resetSlideInterval(); };
            dotsContainer.appendChild(dot);
        }
    }

    sliderWrapper.addEventListener('transitionend', () => {
        isTransitioning = false;
        // Kalau mentok ke kanan, teleport balik ke depan
        if (currentSlide > totalOriginalSlides) {
            currentSlide = 1; 
            updateSlider(false); 
        }
        // Kalau mentok ke kiri, teleport balik ke belakang
        if (currentSlide === 0) {
            currentSlide = totalOriginalSlides; 
            updateSlider(false); 
        }
    });
    startSlide();
}

window.updateSlider = function(withTransition = true) {
    const sliderWrapper = document.getElementById("bannerSlider"); 
    const dots = document.querySelectorAll(".slider-dots .dot");
    if (!sliderWrapper) return;

    const firstImg = sliderWrapper.querySelector("img");
    const style = window.getComputedStyle(firstImg);
    const slideWidth = firstImg.offsetWidth + parseFloat(style.marginRight);

    if (withTransition) {
        isTransitioning = true;
        sliderWrapper.style.transition = 'transform 0.5s ease-in-out';
    } else {
        sliderWrapper.style.transition = 'none';
    }
    
    // Geser container
    sliderWrapper.style.transform = `translateX(-${currentSlide * slideWidth}px)`;
    
    // Benerin indikator titik-titik di bawah
    let dotIndex = currentSlide - 1;
    if (dotIndex >= dots.length) dotIndex = 0;
    if (dotIndex < 0) dotIndex = dots.length - 1;

    dots.forEach((dot, index) => { 
        if (index === dotIndex) dot.classList.add("active"); 
        else dot.classList.remove("active"); 
    });

    if (withTransition) setTimeout(() => { isTransitioning = false; }, 600);
}

window.nextSlide = function() { 
    let bannerEl = document.querySelector(".banner");
    if (bannerEl && bannerEl.style.display === "none") return;
    if (isTransitioning) return; 
    currentSlide++; 
    updateSlider(); 
}

window.startSlide = function() { clearInterval(slideInterval); slideInterval = setInterval(nextSlide, 3000); }
window.resetSlideInterval = function() { startSlide(); }

/* ==========================================
   LOAD DATA AWAL & RESTORE PAGE
========================================== */

window.loadPopular = async function() {
    let container = document.querySelector(".popular");
    if(!container) return;

    try {
        const data = await window.getProductsData();
        if(!data) return;
        let html = "";
        
        for(let id in data) { 
            let p = data[id]; 
            if(p.popular) {
                // Teks sub-kategori/developer di bawah nama produk
                let subText = p.subcategory || p.category || "Premium";
                
                // STRUKTUR HORIZONTAL CEPER: Gambar kiri, teks kanan
                html += `
                <div class="pop-row-card" onclick="openProduct('${id}')">
                    <img src="${p.logo}" alt="${p.name}" class="pop-row-img">
                    <div class="pop-row-text">
                        <h3 class="pop-row-title">${p.name}</h3>
                        <p class="pop-row-subtitle">${subText}</p>
                    </div>
                </div>`;
            }
        }
        
        if(html === "") { hide(".popular-section"); return; }
        container.innerHTML = html;
        
    } catch(err) { 
        console.error("Error Popular:", err); 
    }
}

window.loadFlashCountdown = async function() {
    try {
        // PERUBAHAN DI SINI: Kita narik data dari Cloudflare Cache, BUKAN dari Firebase
        const products = await window.getProductsData();
        if(!products) return;
        
        let endTime = null;
        for(let id in products) { 
            if(products[id].discount) { 
                endTime = new Date(products[id].discount.end); 
                break; 
            } 
        }
        if(!endTime) return;

        setInterval(() => {
            let diff = endTime - new Date();
            let el = document.getElementById("countdown");
            if(!el) return;
            if(diff <= 0) { el.innerText = "Flash sale telah berakhir"; return; }
            let d = Math.floor(diff / (1000 * 60 * 60 * 24)); let h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            let m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)); let s = Math.floor((diff % (1000 * 60)) / 1000);
            el.innerText = `${d} hari ${h} jam ${m} menit ${s} detik`;
        }, 1000);
    } catch(err) { console.error(err); }
}

// Fungsi bantu buat manggil ulang data halaman payment pas di refresh
window.restorePaymentPage = async function(orderId) {
    showLoader();
    try {
        const res = await fetch(`https://stockrv-fce01-default-rtdb.asia-southeast1.firebasedatabase.app/orders/${orderId}.json`);
const orderData = await res.json();
if (orderData) {
    currentOrderId = orderId;
    currentRefNumber = orderData.noReferensi || "-";
    
    document.getElementById("payOrderId").innerText = orderId;
    if (document.getElementById("payRefNumber")) document.getElementById("payRefNumber").innerText = currentRefNumber;
    document.getElementById("payProductName").innerText = orderData.productName;
    document.getElementById("payMethodDisplay").innerText = orderData.payment;
    if (document.getElementById("payNama")) document.getElementById("payNama").innerText = window.maskName(orderData.nama);
    document.getElementById("payWANumber").innerText = window.maskPhone(orderData.waNumber);
    if (document.getElementById("payEmail")) document.getElementById("payEmail").innerText = window.maskEmail(orderData.email);
    document.getElementById("payCatatan").innerText = orderData.catatan || orderData.note || "-";
    document.getElementById("payTotalDisplay").innerText = "Rp" + Math.floor(orderData.price).toLocaleString();
            
            // CEK STATUS DULU BIAR QRIS TIDAK SEMPAT KEDIP DI ORDER BATAL/SELESAI
            let statusStr = String(orderData.status || "");
            let isClosedOrder = statusStr === "Selesai" || statusStr.includes("Batal") || statusStr.includes("Expired") || statusStr.includes("Kedaluwarsa");

            if (!isClosedOrder) {
                let optDetail = null;
                if (orderData.paymentOptionId) {
                    try {
                        let oRes = await fetch(`https://stockrv-fce01-default-rtdb.asia-southeast1.firebasedatabase.app/payment_options/${orderData.paymentOptionId}.json`);
                        optDetail = await oRes.json();
                    } catch(e) {}
                }
                setPaymentInstruction(orderData.payment, optDetail, orderData.price);

                // Tarik sisa waktu expired dari database, kalau kosong (order lama), kasih waktu 10 menit
                let waktuExp = orderData.expiredAt || (Date.now() + (10 * 60 * 1000));
                startPaymentTimer(waktuExp);
            } else {
                if (typeof window.hideDynamicQRIS === "function") window.hideDynamicQRIS();
            }
            
            hide(".banner"); hide(".flashsale"); hide(".best"); hide(".category"); hide(".popular-section");
            hide("#productList"); hide("#productPage"); hide("#cekPesananPage");
            show("#paymentStatusPage");
            
            listenToOrderStatus(orderId);
        } else {
            localStorage.removeItem("lastView"); 
            goHome(true);
        }
    } catch(e) { 
    console.error("Error restore:", e); 
    alert("Gagal memuat pesanan, koneksi mungkin tidak stabil.");
    goHome(true); 
}
    hideLoader();
}

document.addEventListener("DOMContentLoaded", async () => {
    const isCheckoutPage = window.location.pathname.includes("checkout");
    const isHistoryPage = window.location.pathname.includes("history");

    // Stop di sini jika sedang di halaman riwayat agar tidak memaksa load katalog beranda
    if (isHistoryPage) return;

    // === JIKA USER LAGI DI HALAMAN CHECKOUT ===
    if (isCheckoutPage) {
        if (window.location.hash.startsWith("#payment-")) {
            let orderId = window.location.hash.replace("#payment-", "");
            await window.restorePaymentPage(orderId);
        } else {
            const urlParams = new URLSearchParams(window.location.search);
            let mode = urlParams.get('mode');
            let prodId = urlParams.get('id');

            // Cadangan: kalau parameter URL terpotong saat refresh, ambil dari sessionStorage
            if (!mode && !prodId) {
                let saved = JSON.parse(sessionStorage.getItem("rv_last_checkout") || "null");
                if (saved) {
                    mode = saved.mode || null;
                    prodId = saved.id || null;
                }
            }

            // Muat kategori & opsi pembayaran dari Firebase
            await window.loadPaymentMethods();

            if (mode === 'cart') {
                sessionStorage.setItem("rv_last_checkout", JSON.stringify({ mode: "cart" }));
                showLoader();
                await window.renderCartUI();
                hideLoader();
            } else if (prodId) {
                sessionStorage.setItem("rv_last_checkout", JSON.stringify({ id: prodId }));
                selectedProductID = prodId;
                window.isCartMode = false;
                showLoader();
                try {
                    const allProducts = await window.getProductsData();
                    let data = allProducts ? allProducts[prodId] : null;
                    if (data) {
                        window.currentProductData = data;
                        document.getElementById("productName").innerText = data.name;
                        document.getElementById("productLogo").src = data.logo;
                        document.getElementById("productDesc").innerHTML = (data.description || "Tidak ada deskripsi").replace(/\\n/g, "\n").replace(/\n/g, "<br>");
                        if (typeof window.renderProductTags === "function") window.renderProductTags(data.tags);
                        discountPercent = 0; currentDiscountCode = "";
                        showPrice(data);
                    } else {
                        document.getElementById("productDesc").innerHTML = "Produk tidak ditemukan.";
                    }
                } catch(e) { console.error(e); }
                hideLoader();
            } else {
                window.location.href = "index.html";
            }
        }
    }

    // === JIKA USER LAGI DI HALAMAN BERANDA (INDEX) ===
    else {
        if (window.location.hash.startsWith("#produk-")) {
            let id = window.location.hash.replace("#produk-", "");
            window.location.href = "checkout.html?id=" + id;
            return;
        }
        if (window.location.hash.startsWith("#payment-")) {
            window.location.href = "checkout.html" + window.location.hash;
            return;
        }

        window.initSlider();
        let loadPop = window.loadPopular();
        window.loadFlashCountdown();

        let hash = window.location.hash;
        if (hash === "#cekPesananPage" || hash === "#faqPage" || hash === "#privacyPage" || hash === "#termsPage") {
            openPage(hash.replace("#", ""));
        } else if (hash.startsWith("#kategori-")) {
            let catName = hash.replace("#kategori-", "").replace(/-/g, " ");
            await openCategory(catName);
        } else {
            await window.openCategory('semua');
        }
        await loadPop;
        hideLoader();
    }
});

/* ==========================================
   NAVBAR & BURGER MENU LOGIC
========================================== */
window.toggleMobileMenu = function() {
    const menu = document.getElementById('mobileMenu');
    const burger = document.querySelector('.burger');
    menu.classList.toggle('active');
    burger.classList.toggle('toggle');
}

/* ==========================================
   LOGIKA CEK STATUS PESANAN (MANUAL)
========================================== */
window.cariPesanan = async function() {
    let orderId = document.getElementById("searchOrderId").value.trim();
    if(!orderId) return showToast("Masukkan Order ID terlebih dahulu!", "rgb(255, 0, 0)");

    showLoader();
    try {
        const res = await fetch(`https://stockrv-fce01-default-rtdb.asia-southeast1.firebasedatabase.app/orders/${orderId}.json`);
const data = await res.json();
if (data) {
            
            document.getElementById("resOrderId").innerText = orderId;
            if (document.getElementById("resRefNumber")) document.getElementById("resRefNumber").innerText = data.noReferensi || "-";
            document.getElementById("resDate").innerText = data.date || "-";
            document.getElementById("resProduct").innerText = data.productName;
            document.getElementById("resMethod").innerText = data.payment;
            document.getElementById("resTotal").innerText = "Rp" + Math.floor(data.price).toLocaleString();
            
            let statusEl = document.getElementById("resStatus");
            statusEl.innerText = data.status;
            
            if(data.status.includes("Selesai")) {
                statusEl.style.background = "rgba(16, 185, 129, 0.2)";
                statusEl.style.color = "#10b981";
            } else if(data.status.includes("Batal") || data.status.includes("Expired")) {
                statusEl.style.background = "rgba(239, 68, 68, 0.2)";
                statusEl.style.color = "#ef4444";
            } else {
                statusEl.style.background = "rgba(245, 158, 11, 0.2)";
                statusEl.style.color = "#f59e0b";
            }

            show("#searchResultArea");
        } else {
            hide("#searchResultArea");
            showToast("Pesanan tidak ditemukan! Cek lagi ID-nya.", "rgb(255, 0, 0)");
        }
    } catch(e) {
        console.error(e);
        showToast("Terjadi kesalahan sistem!", "rgb(255, 0, 0)");
    } finally {
        hideLoader();
    }
}



/* ==========================================
   PELACAK PENGUNJUNG REAL-TIME & HARIAN
========================================== */
document.addEventListener("DOMContentLoaded", () => {
    let today = new Date();
    // Bikin format tanggal YYYY-MM-DD (Misal: 2026-04-13)
    let dateStr = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, '0') + "-" + String(today.getDate()).padStart(2, '0');

    // Bikin ID pengunjung (Tetep dibutuhin buat pengunjung harian)
    let visitorId = "visitor_" + Date.now() + "_" + Math.floor(Math.random() * 1000);

    // --- 1. LIVE VISITOR (DIMATIKAN SEMENTARA BIAR GA LIMIT) ---
    // let visitorRef = window.ref(window.db, "visitors/" + visitorId);
    // window.set(visitorRef, { status: "online", masukJam: today.toLocaleTimeString() });
    // window.onDisconnect(visitorRef).remove(); 

    // --- 2. DATA PENGUNJUNG HARIAN (Riwayat per Hari) ---
    let lastVisit = localStorage.getItem("lastVisitDate");
    
    if (lastVisit !== dateStr) {
        // Kalau dia belum dihitung hari ini, masukin ke database harian
        let dailyRef = window.ref(window.db, "daily_visitors/" + dateStr + "/" + visitorId);
        window.set(dailyRef, { jamMasuk: today.toLocaleTimeString() });
        
        // Tandain di HP/Laptopnya kalau hari ini dia udah dicatat
        localStorage.setItem("lastVisitDate", dateStr);
    }
});



/* ==========================================
   INFINITE PARTICLES ENGINE
========================================== */
function initParticles() {
    const canvas = document.getElementById("particleCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    
    let width = canvas.width = window.innerWidth;
    let height = canvas.height = window.innerHeight;
    
    let particlesArray = [];
    const numberOfParticles = window.innerWidth < 768 ? 40 : 80;

    class Particle {
        constructor() {
            this.x = Math.random() * width;
            this.y = Math.random() * height;
            this.size = Math.random() * 2 + 1;
            this.speedX = Math.random() * 1 - 0.5;
            this.speedY = Math.random() * 1 - 0.5;
        }
        update() {
            this.x += this.speedX;
            this.y += this.speedY;
            if (this.x < 0 || this.x > width) this.speedX *= -1;
            if (this.y < 0 || this.y > height) this.speedY *= -1;
        }
        draw() {
            ctx.fillStyle = 'rgba(14, 165, 233, 0.7)'; // Warna biru neon
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    for (let i = 0; i < numberOfParticles; i++) {
        particlesArray.push(new Particle());
    }

    function animate() {
        ctx.clearRect(0, 0, width, height);
        for (let i = 0; i < particlesArray.length; i++) {
            particlesArray[i].update();
            particlesArray[i].draw();
            
            // Bikin garis hubung antar partikel (Efek Rasi Bintang)
            for (let j = i; j < particlesArray.length; j++) {
                const dx = particlesArray[i].x - particlesArray[j].x;
                const dy = particlesArray[i].y - particlesArray[j].y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance < 100) {
                    ctx.beginPath();
                    ctx.strokeStyle = `rgba(14, 165, 233, ${1 - distance/100})`;
                    ctx.lineWidth = 0.5;
                    ctx.moveTo(particlesArray[i].x, particlesArray[i].y);
                    ctx.lineTo(particlesArray[j].x, particlesArray[j].y);
                    ctx.stroke();
                }
            }
        }
        requestAnimationFrame(animate);
    }
    animate();

    window.addEventListener('resize', () => {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    });
}


/* ==========================================
   UI HANDLERS (Payment & Phone Dropdown)
========================================== */
window.toggleCountryDropdown = function() {
    document.getElementById("countryMenu").classList.toggle("show");
}

window.filterCountry = function() {
    let input = document.getElementById("searchCountry").value.toLowerCase();
    let items = document.querySelectorAll("#countryList li");
    items.forEach(item => {
        item.style.display = item.innerText.toLowerCase().includes(input) ? "block" : "none";
    });
}

window.selectCountry = function(code, element) {
    document.getElementById("selectedCountryCode").innerText = code;
    document.getElementById("countryMenu").classList.remove("show");
    document.getElementById("waInput").focus();
}

// Tutup dropdown kalau nge-klik di luar area
window.addEventListener('click', function(e) {
    if(!e.target.closest('.country-dropdown')) {
        let menu = document.getElementById("countryMenu");
        if(menu && menu.classList.contains("show")) menu.classList.remove("show");
    }
});

// Fungsi kalau klik logo payment
window.selectPayment = function(method, element) {
    document.getElementById("payMethod").value = method;
    document.querySelectorAll(".pay-card").forEach(card => card.classList.remove("active"));
    element.classList.add("active");
}



/* ==========================================
   SCROLL KATEGORI HORIZONTAL (DENGAN LOGIKA TOMBOL)
========================================== */
window.scrollCategory = function(direction) {
    const container = document.getElementById('categoryContainer');
    const scrollAmount = 250; 
    if (container) {
        container.scrollBy({ left: direction * scrollAmount, behavior: 'smooth' });
    }
}

window.checkCategoryScroll = function() {
    const container = document.getElementById('categoryContainer');
    const btnLeft = document.getElementById('catScrollLeft');
    const btnRight = document.getElementById('catScrollRight');

    if (!container || !btnLeft || !btnRight) return;
    if (window.innerWidth > 850) return;

    if (container.scrollLeft > 15) {
        btnLeft.classList.add('show');
    } else {
        btnLeft.classList.remove('show');
    }

    let maxScroll = container.scrollWidth - container.clientWidth;
    if (container.scrollLeft >= maxScroll - 15) {
        btnRight.classList.remove('show');
    } else {
        btnRight.classList.add('show');
    }
}

document.addEventListener("DOMContentLoaded", () => {
    if (!window.db || !window.ref || !window.set) return;

    let today = new Date();
    let catContainer = document.getElementById('categoryContainer');
    if(catContainer) {
        catContainer.addEventListener('scroll', checkCategoryScroll);
        setTimeout(checkCategoryScroll, 300);
    }
});



/* ==========================================
   ENGINE MULTI-COUNTDOWN CARD INDIVIDUAL (FIXED)
========================================== */
let cardCountdownInterval;
window.initCardCountdowns = function() {
    clearInterval(cardCountdownInterval); // Reset biar ga tabrakan bray
    
    cardCountdownInterval = setInterval(() => {
        let activeTimers = document.querySelectorAll(".p-card-countdown");
        if(activeTimers.length === 0) return;
        
        let skrg = new Date();
        activeTimers.forEach(el => {
            let targetWaktuStr = el.getAttribute("data-end");
            if(!targetWaktuStr) return;
            
            let targetWaktu = new Date(targetWaktuStr);
            let selisih = targetWaktu - skrg;
            
            if(selisih <= 0) {
                el.innerHTML = "Promo Berakhir";
                el.style.color = "#050505";
                el.style.background = "rgba(100, 116, 139, 0.1)";
                el.style.borderColor = "rgba(100, 116, 139, 0.2)";
                return;
            }
            
            let hari = Math.floor(selisih / (1000 * 60 * 60 * 24));
            let jam = Math.floor((selisih % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            let menit = Math.floor((selisih % (1000 * 60 * 60)) / (1000 * 60));
            let detik = Math.floor((selisih % (1000 * 60)) / 1000);
            
            jam = jam < 10 ? "0" + jam : jam;
            menit = menit < 10 ? "0" + menit : menit;
            detik = detik < 10 ? "0" + detik : detik;
            
            if(hari > 0) {
                el.innerHTML = `${hari} hari ${jam}:${menit}:${detik}`;
            } else {
                el.innerHTML = `${jam}:${menit}:${detik}`;
            }
        });
    }, 1000);
}


/* ==========================================
   FAQ ACCORDION LOGIC
========================================== */
window.toggleFAQ = function(element) {
    // Fitur tambahan: Bikin accordion rapi (tutup yang lain pas satu dibuka)
    let allFaq = document.querySelectorAll('.faq-item');
    allFaq.forEach(item => {
        if (item !== element) {
            item.classList.remove('active'); // Tutup item lain
        }
    });

    // Buka/tutup item yang lagi diklik
    element.classList.toggle('active');
}


// ================= LOGIKA CHECKBOX SYARAT KETENTUAN =================
window.toggleOrderButton = function() {
    let cb = document.getElementById("agreeTerms");
    let btn = document.getElementById("btnPesanSekarang");
    if(cb.checked) {
        btn.disabled = false;
        btn.style.opacity = "1";
        btn.style.cursor = "pointer";
    } else {
        btn.disabled = true;
        btn.style.opacity = "0.5";
        btn.style.cursor = "not-allowed";
    }
}

/* ==========================================
   FUNGSI TRACKER PROGRESS TRANSAKSI (FIXED)
========================================== */
window.setTransactionProgress = function(step) {
    const fill = document.getElementById('trxProgressFill');
    if(!fill) return;

    // FIX GARIS NEMBUS: Lebar maksimal sekarang 75%, jadi berenti pas di tengah ikon Selesai
    let percentages = [0, 0, 25, 50, 75];
    fill.style.width = percentages[step] + "%";

    for(let i = 1; i <= 4; i++) {
        let s = document.getElementById('trxStep' + i);
        if(!s) continue;
        s.classList.remove('active', 'completed');
        
        if (i < step) {
            s.classList.add('completed'); // Tahap kelewat = Biru Solid
        } else if (i === step) {
            if (step === 4) {
                // FIX IKON KOPONG: Kalau udah tahap akhir (Selesai), langsung set Biru Solid
                s.classList.add('completed'); 
            } else {
                // Tahap yang lagi jalan (1, 2, 3) = Biru kedap-kedip
                s.classList.add('active'); 
            }
        }
    }
}

/* ==========================================
   SISTEM PENGATURAN WEB DINAMIS (FULL SYNC)
========================================== */
document.addEventListener("DOMContentLoaded", () => {
    if (!window.db || !window.ref || !window.onValue) return;

    const settingsRef = window.ref(window.db, "settings/web");

    // Helper untuk update/buat tag <meta> SEO secara otomatis
    const setMetaTag = (name, content) => {
        if (!content) return;
        let meta = document.querySelector(`meta[name="${name}"]`);
        if (!meta) {
            meta = document.createElement("meta");
            meta.setAttribute("name", name);
            document.head.appendChild(meta);
        }
        meta.setAttribute("content", content);
    };
    
    window.onValue(settingsRef, (snapshot) => {
        if(snapshot.exists()) {
            let data = snapshot.val();

            // 1. MODE MAINTENANCE 
            if(data.maintenance === true) {
                window.showMaintenanceScreen();
            } else {
                window.hideMaintenanceScreen();
            }

            // 2. UPDATE NAMA BRAND & SEO (TITLE, KEYWORDS, DESCRIPTION)
            if(data.seoTitle || data.name) {
                document.title = data.seoTitle || data.name;
            }
            if(data.name) {
                document.querySelectorAll(".header-left h2, .ff-logo h2").forEach(el => el.innerText = data.name);
            }
            setMetaTag("keywords", data.seoKeywords);
            setMetaTag("description", data.seoDesc);

            // 3. UPDATE LOGO & FAVICON
            if(data.logoUrl) {
                document.querySelectorAll("#header-logo, .ff-logo img").forEach(el => el.src = data.logoUrl);
            }
            if(data.faviconUrl) {
                let favicon = document.querySelector("link[rel~='icon']");
                if(favicon) favicon.href = data.faviconUrl;
            }

            // 4. UPDATE LINK WHATSAPP & EMAIL SUPPORT
            let waNumber = "6283898777946";
            if(data.wa) {
                let cleanWa = String(data.wa).replace(/\D/g, "");
                if(cleanWa) {
                    waNumber = cleanWa.startsWith("0") ? "62" + cleanWa.substring(1) : cleanWa;
                }
            }
            window.adminWA = waNumber;

            let waLinks = document.querySelectorAll("a[href^='https://wa.me/']");
            waLinks.forEach(link => link.href = `https://wa.me/${waNumber}`);

            let maintWaBtn = document.getElementById("maintenanceWaBtn");
            if(maintWaBtn) maintWaBtn.href = `https://wa.me/${waNumber}`;

            let footerWaText = document.querySelector(".ff-contact-list li:first-child");
            if(footerWaText) footerWaText.innerText = `📞 +${waNumber}`;

            if(data.email) {
                let footerEmailText = document.querySelector(".ff-contact-list li:nth-child(2)");
                if(footerEmailText) footerEmailText.innerText = `✉️ ${data.email}`;
            }

            // 5. UPDATE SOSIAL MEDIA FOOTER (WA, IG, TIKTOK, YOUTUBE)
            let socialsContainer = document.querySelector(".ff-socials");
            if(socialsContainer) {
                socialsContainer.style.flexWrap = "wrap";
                let socialHtml = `
                    <a href="https://wa.me/${waNumber}" target="_blank">
                        <img src="https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg" alt="WA"> WhatsApp
                    </a>
                `;
                if(data.ig) {
                    socialHtml += `
                        <a href="${data.ig}" target="_blank">
                            <img src="https://upload.wikimedia.org/wikipedia/commons/e/e7/Instagram_logo_2016.svg" alt="IG"> Instagram
                        </a>
                    `;
                }
                if(data.tiktok) {
                    socialHtml += `
                        <a href="${data.tiktok}" target="_blank">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg> TikTok
                        </a>
                    `;
                }
                if(data.yt) {
                    socialHtml += `
                        <a href="${data.yt}" target="_blank">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="#ef4444"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg> YouTube
                        </a>
                    `;
                }
                socialsContainer.innerHTML = socialHtml;
            }

            // 6. UPDATE TEKS PENGUMUMAN (MARQUEE PROMO)
            let marqueeBar = document.getElementById("promoMarqueeBar");
            let marqueeText = document.getElementById("promoMarqueeText");
            if(marqueeBar && marqueeText) {
                if(data.marquee && data.marquee.trim() !== "") {
                    marqueeText.innerText = data.marquee;
                    marqueeBar.style.display = "block";
                } else {
                    marqueeBar.style.display = "none";
                }
            }

            // 7. UPDATE BANNER SLIDER HOMEPAGE
            if(data.bannerUrls) {
                let sliderContainer = document.getElementById("bannerSlider");
                if(sliderContainer) {
                    let urls = data.bannerUrls.split(',').map(url => url.trim()).filter(url => url !== "");
                    
                    if(urls.length > 0) {
                        sliderContainer.innerHTML = ""; 
                        urls.forEach(url => {
                            let img = document.createElement("img");
                            img.src = url;
                            img.alt = "Banner Promosi";
                            sliderContainer.appendChild(img);
                        });
                        
                        delete sliderContainer.dataset.cloned;
                        if(typeof window.initSlider === "function") window.initSlider();
                    }
                }
            }

            // 8. UPDATE HALAMAN SYARAT & KETENTUAN (T&C)
            if(data.terms) {
                let termsContent = document.querySelector("#termsPage .info-content");
                if(termsContent) termsContent.innerHTML = data.terms.replace(/\\n|\n/g, "<br><br>"); 
            }

            // 9. UPDATE HALAMAN FAQ
            if(data.faq) {
                let faqContainer = document.querySelector("#faqPage .faq-container");
                if(faqContainer) {
                    faqContainer.innerHTML = `<div class="info-content" style="color:#cbd5e1; font-size:14px; line-height:1.6;">${data.faq.replace(/\\n|\n/g, "<br><br>")}</div>`;
                }
            }
        }
    });
});

window.showMaintenanceScreen = function() {
    let screen = document.getElementById("maintenanceOverlay");
    if(!screen) {
        screen = document.createElement("div");
        screen.id = "maintenanceOverlay";
        // Styling CSS langsung di-inject biar nutupin 100% layar
        screen.style.cssText = "position: fixed; inset: 0; background: #020617; z-index: 9999999; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 20px;";
        
        screen.innerHTML = `
            <img src="https://i.imgur.com/lqX0zmI.jpeg" style="width: 80px; border-radius: 15px; margin-bottom: 20px; box-shadow: 0 10px 25px rgba(0,0,0,0.5);">
            
            <h1 style="color: white; font-size: 26px; margin-bottom: 10px; display: flex; align-items: center; justify-content: center; gap: 10px;">
                Website Sedang Diperbaiki 
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#0ea5e9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="3"></circle>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                </svg>
            </h1>
            
            <p style="color: #cbd5e1; font-size: 15px; max-width: 400px; line-height: 1.6; margin-bottom: 25px;">
                Revine Vault sedang dalam masa perbaikan atau pembaruan sistem. Silakan kembali beberapa saat lagi ya!
            </p>
            <a id="maintenanceWaBtn" href="https://wa.me/${window.adminWA || '6283898777946'}" target="_blank" style="background: #0ea5e9; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold; transition: 0.3s; box-shadow: 0 5px 15px rgba(14, 165, 233, 0.4);">Hubungi Admin</a>
        `;
        document.body.appendChild(screen);
    }
    let maintWaBtn = document.getElementById("maintenanceWaBtn");
    if(maintWaBtn) maintWaBtn.href = `https://wa.me/${window.adminWA || "6283898777946"}`;

    screen.style.display = "flex";
    document.body.style.overflow = "hidden"; // Kunci scroll layar pembeli
}

window.hideMaintenanceScreen = function() {
    let screen = document.getElementById("maintenanceOverlay");
    if(screen) {
        screen.style.display = "none";
        document.body.style.overflow = "auto"; // Buka lagi scroll-nya
    }
}

window.renderProductTags = function(tagsData) {
    let container = document.getElementById("productTags");
    if (!container) return;

    const defaultTags = [
        { text: "Proses Cepat", color: "#e5f50e" },
        { text: "Full support", color: "#3b82f6" },
        { text: "Cs 24/7", color: "#3ff112" }
    ];

    let list = defaultTags;
    if (tagsData === "NONE") {
        list = [];
    } else if (Array.isArray(tagsData)) {
        list = tagsData;
    } else if (tagsData && typeof tagsData === "object") {
        list = Object.values(tagsData);
    }

    container.innerHTML = "";
    if (list.length === 0) {
        container.style.display = "none";
        return;
    }

    container.style.display = "flex";
    list.forEach(item => {
        let text = typeof item === "string" ? item : (item && item.text ? item.text : "");
        let color = (item && item.color) ? item.color : "#0ea5e9";
        if (!text) return;

        let div = document.createElement("div");
        div.textContent = text;
        div.style.background = color + "26";
        div.style.color = color;
        div.style.border = `1px solid ${color}`;
        container.appendChild(div);
    });
};


/* ==========================================
   SISTEM PILIH PEMBAYARAN ACCORDION DINAMIS
========================================== */
window.convertGithubMediaUrl = function(url) {
    if (!url) return "";
    let trimmed = String(url).trim();
    if (trimmed.startsWith("<svg")) return trimmed;
    let match = trimmed.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/blob\/([^\/]+)\/(.+)$/i);
    if (match) {
        return `https://cdn.jsdelivr.net/gh/${match[1]}/${match[2]}@${match[3]}/${match[4]}`;
    }
    return trimmed;
};

window.renderPaymentLogoHTML = function(rawLogo, altText = "Logo") {
    let clean = window.convertGithubMediaUrl(rawLogo);
    if (!clean) return `<span style="color:#0f172a;font-size:11px;font-weight:bold;">PAY</span>`;
    if (clean.startsWith("<svg")) return clean;
    return `<img src="${clean}" alt="${altText}">`;
};

window.calculatePaymentFee = function(baseAmount, opt) {
    let flat = (opt && opt.feeFlat !== undefined && opt.feeFlat !== "" && !isNaN(parseFloat(opt.feeFlat))) ? parseFloat(opt.feeFlat) : 0;
    let pct = (opt && opt.feePercent !== undefined && opt.feePercent !== "" && !isNaN(parseFloat(opt.feePercent))) ? parseFloat(opt.feePercent) : 0.5;
    let pctNominal = Math.floor(baseAmount * (pct / 100));
    let totalFee = Math.floor(flat) + pctNominal;

    let parts = [];
    if (flat > 0) parts.push(`Rp ${Math.floor(flat).toLocaleString('id-ID')}`);
    if (pct > 0) parts.push(`${pct}%`);
    let shortLabel = parts.length > 0 ? `(${parts.join(" + ")})` : "(Gratis)";
    return { flat, pct, totalFee, shortLabel };
};

window.formatFeeSubtext = function(opt) {
    let flat = (opt && opt.feeFlat !== undefined && opt.feeFlat !== "" && !isNaN(parseFloat(opt.feeFlat))) ? parseFloat(opt.feeFlat) : 0;
    let pct = (opt && opt.feePercent !== undefined && opt.feePercent !== "" && !isNaN(parseFloat(opt.feePercent))) ? parseFloat(opt.feePercent) : 0.5;
    let parts = [];
    if (flat > 0) parts.push(`Rp ${Math.floor(flat).toLocaleString('id-ID')}`);
    if (pct > 0) parts.push(`${pct}%`);
    let feeStr = parts.length > 0 ? `Termasuk fee ${parts.join(" + ")}` : "Bebas biaya layanan";
    if (opt && opt.subtext && opt.subtext.trim() !== "") {
        return `${opt.subtext.trim()} • ${feeStr}`;
    }
    return feeStr;
};

window.loadPaymentMethods = async function() {
    let container = document.getElementById("paymentAccordionContainer");
    if (!container) return;

    const fallbackCats = {
        pcat_qris: { name: "QRIS", order: 1 },
        pcat_ewallet: { name: "E-wallet", order: 2 }
    };
    const fallbackOpts = {
        popt_qris: { categoryId: "pcat_qris", name: "QRIS", logo: "https://upload.wikimedia.org/wikipedia/commons/a/a2/Logo_QRIS.svg", feeFlat: 0, feePercent: 0.5, order: 1, subtext: "", instructionType: "qris", instructionDetail: "https://i.imgur.com/j4n2X1Q.jpeg" },
        popt_dana: { categoryId: "pcat_ewallet", name: "Dana", logo: "https://cdn.jsdelivr.net/gh/hafidznoor/idn-finlogos@main/icons/dana.svg", feeFlat: 0, feePercent: 0.5, order: 1, subtext: "", instructionType: "transfer", instructionDetail: "0896-3642-9860", accountName: "ILYAS MAULANA YUSUF" },
        popt_gopay: { categoryId: "pcat_ewallet", name: "Gopay", logo: "https://upload.wikimedia.org/wikipedia/commons/8/86/Gopay_logo.svg", feeFlat: 0, feePercent: 0.5, order: 2, subtext: "", instructionType: "transfer", instructionDetail: "0896-3642-9860", accountName: "ILYAS MAULANA YUSUF" },
        popt_shopeepay: { categoryId: "pcat_ewallet", name: "ShopeePay", logo: "https://i.imgur.com/vYVoXPW.jpeg", feeFlat: 0, feePercent: 0.5, order: 3, subtext: "", instructionType: "transfer", instructionDetail: "0896-3642-9860", accountName: "ILYAS MAULANA YUSUF" }
    };

    try {
        const [catRes, optRes] = await Promise.all([
            fetch("https://stockrv-fce01-default-rtdb.asia-southeast1.firebasedatabase.app/payment_categories.json"),
            fetch("https://stockrv-fce01-default-rtdb.asia-southeast1.firebasedatabase.app/payment_options.json")
        ]);
        const cats = await catRes.json();
        const opts = await optRes.json();

        window.paymentCategories = (cats && Object.keys(cats).length > 0) ? cats : fallbackCats;
        window.paymentOptions = (opts && Object.keys(opts).length > 0) ? opts : fallbackOpts;
    } catch (e) {
        console.error("Gagal muat metode pembayaran, pakai default:", e);
        window.paymentCategories = fallbackCats;
        window.paymentOptions = fallbackOpts;
    }

    window.renderPaymentAccordion();
};

window.renderPaymentAccordion = function() {
    let container = document.getElementById("paymentAccordionContainer");
    if (!container) return;

    let sortedCats = Object.entries(window.paymentCategories).sort((a, b) => (a[1].order || 99) - (b[1].order || 99));
    let sortedOpts = Object.entries(window.paymentOptions).sort((a, b) => (a[1].order || 99) - (b[1].order || 99));

    let html = "";
    let firstOptId = null;

    sortedCats.forEach(([catId, cat], idx) => {
        let optsInCat = sortedOpts.filter(([, o]) => o.categoryId === catId);
        if (optsInCat.length === 0) return;

        let isOpen = idx === 0 ? "open" : "";
        let optionsHtml = "";

        optsInCat.forEach(([optId, o]) => {
            if (!firstOptId) firstOptId = optId;
            let isActive = (!window.selectedPaymentOption && optId === firstOptId) || (window.selectedPaymentOption && window.selectedPaymentOption.id === optId);
            let subtext = window.formatFeeSubtext(o);

            optionsHtml += `
                <div class="pay-option-item ${isActive ? 'active' : ''}" data-opt-id="${optId}" onclick="window.selectPaymentOption('${optId}')">
                    <div class="pay-opt-left">
                        <div class="pay-opt-logo">${window.renderPaymentLogoHTML(o.logo, o.name)}</div>
                        <div class="pay-opt-info">
                            <span class="pay-opt-name">${o.name}</span>
                            <span class="pay-opt-sub">${subtext}</span>
                        </div>
                    </div>
                    <div class="pay-opt-price" id="payOptPrice_${optId}">Rp 0</div>
                </div>
            `;
        });

        html += `
            <div class="pay-acc-group ${isOpen}" id="payAcc_${catId}">
                <div class="pay-acc-header" onclick="window.togglePaymentAccordion('${catId}')">
                    <span>${cat.name}</span>
                    <span class="pay-acc-chevron">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                    </span>
                </div>
                <div class="pay-acc-body">${optionsHtml}</div>
            </div>
        `;
    });

    container.innerHTML = html || `<div style="text-align:center;color:#94a3b8;">Belum ada metode pembayaran aktif.</div>`;

    if (firstOptId && !window.selectedPaymentOption) {
        let firstOpt = window.paymentOptions[firstOptId];
        window.selectedPaymentOption = { id: firstOptId, ...firstOpt };
        if (document.getElementById("payMethod")) document.getElementById("payMethod").value = firstOpt.name;
        if (document.getElementById("payOptionId")) document.getElementById("payOptionId").value = firstOptId;
    }

    window.updateAccordionPrices();
};

window.togglePaymentAccordion = function(catId) {
    let target = document.getElementById("payAcc_" + catId);
    if (!target) return;
    let willOpen = !target.classList.contains("open");
    document.querySelectorAll(".pay-acc-group").forEach(g => g.classList.remove("open"));
    if (willOpen) target.classList.add("open");
};

window.selectPaymentOption = function(optId) {
    let opt = window.paymentOptions[optId];
    if (!opt) return;

    window.selectedPaymentOption = { id: optId, ...opt };
    if (document.getElementById("payMethod")) document.getElementById("payMethod").value = opt.name;
    if (document.getElementById("payOptionId")) document.getElementById("payOptionId").value = optId;

    document.querySelectorAll(".pay-option-item").forEach(el => {
        el.classList.toggle("active", el.getAttribute("data-opt-id") === optId);
    });

    if (window.isCartMode) {
        window.showCartPrice();
    } else if (window.currentProductData) {
        showPrice(window.currentProductData);
    }
};

window.updateAccordionPrices = function() {
    let base = window.lastBaseRoundedPrice || 0;
    for (let optId in window.paymentOptions) {
        let el = document.getElementById("payOptPrice_" + optId);
        if (!el) continue;
        let feeCalc = window.calculatePaymentFee(base, window.paymentOptions[optId]);
        let optTotal = base > 0 ? Math.floor(base + feeCalc.totalFee + window.kodeUnik) : 0;
        el.innerText = "Rp " + optTotal.toLocaleString("id-ID");
    }
};


/* ==========================================
   SISTEM GANTI TEMA (PUTIH DEFAULT / HITAM)
========================================== */
window.applyTheme = function(theme) {
    const isLight = theme !== "dark";
    document.body.classList.toggle("light-theme", isLight);

    // Ikon Bulan saat mode Putih (klik -> ke Hitam), Ikon Matahari saat mode Hitam (klik -> ke Putih)
    const moonSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
    const sunSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`;

    document.querySelectorAll(".theme-toggle-btn").forEach(btn => {
        btn.innerHTML = isLight ? moonSvg : sunSvg;
        btn.title = isLight ? "Ganti ke Tema Gelap" : "Ganti ke Tema Terang";
    });
};

window.toggleTheme = function() {
    const nextTheme = document.body.classList.contains("light-theme") ? "dark" : "light";
    localStorage.setItem("rv_theme", nextTheme);
    window.applyTheme(nextTheme);
};

document.addEventListener("DOMContentLoaded", () => {
    const savedTheme = localStorage.getItem("rv_theme") || "light";
    window.applyTheme(savedTheme);
});

// =======================================================
// ⚡ ENGINE QRIS DINAMIS (EMVCo TLV + CRC16 + DOWNLOAD PNG)
// =======================================================
window.lastDynamicQrisAmount = 0;

window.calculateQRISCRC16 = function(str) {
    let crc = 0xFFFF;
    for (let c = 0; c < str.length; c++) {
        crc ^= str.charCodeAt(c) << 8;
        for (let i = 0; i < 8; i++) {
            if (crc & 0x8000) {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc = crc << 1;
            }
            crc &= 0xFFFF;
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
};

window.generateDynamicQRIS = function(rawQrisStatis, amount) {
    const cleanAmount = Math.floor(Number(amount));
    if (!rawQrisStatis || isNaN(cleanAmount) || cleanAmount <= 0) {
        return null;
    }

    const raw = rawQrisStatis.trim();
    const amountStr = cleanAmount.toString();
    const tag54 = "54" + amountStr.length.toString().padStart(2, "0") + amountStr;

    // Parse top-level EMVCo TLV (aman meski Tag 54 sudah ada sebelumnya)
    let i = 0;
    let tags = [];
    let parseOk = true;

    while (i + 4 <= raw.length) {
        let tag = raw.slice(i, i + 2);
        let len = parseInt(raw.slice(i + 2, i + 4), 10);
        if (isNaN(len) || i + 4 + len > raw.length) {
            parseOk = false;
            break;
        }
        let val = raw.slice(i + 4, i + 4 + len);
        tags.push({ tag, val });
        i += 4 + len;
    }

    let payloadWithoutCrc = "";

    if (parseOk && tags.length > 0) {
        let inserted54 = false;
        for (let item of tags) {
            if (item.tag === "63") continue; // Buang CRC lama
            if (item.tag === "54") continue; // Buang nominal lama jika ada

            let val = item.val;
            if (item.tag === "01") val = "12"; // Ubah statis (11) -> dinamis (12)

            if (item.tag === "58" && !inserted54) {
                payloadWithoutCrc += tag54;
                inserted54 = true;
            }
            payloadWithoutCrc += item.tag + val.length.toString().padStart(2, "0") + val;
        }
        if (!inserted54) payloadWithoutCrc += tag54;
        payloadWithoutCrc += "6304";
    } else {
        // Fallback jika string memakai struktur standar split 5802ID
        let qris = raw.slice(0, -4).replace("010211", "010212");
        let parts = qris.split("5802ID");
        if (parts.length !== 2) return null;
        payloadWithoutCrc = parts[0] + tag54 + "5802ID" + parts[1];
        if (!payloadWithoutCrc.endsWith("6304")) payloadWithoutCrc += "6304";
    }

    return payloadWithoutCrc + window.calculateQRISCRC16(payloadWithoutCrc);
};

window.renderDynamicQRIS = function(rawQrisStatis, amount) {
    const qrisSection = document.getElementById("qrisSection");
    const wrapper = document.getElementById("qrisDynamicWrapper");
    const canvas = document.getElementById("qrisDynamicCanvas");
    if (!wrapper || !canvas) return false;

    const cleanAmount = Math.floor(Number(amount));
    const dynamicString = window.generateDynamicQRIS(rawQrisStatis, cleanAmount);

    if (!dynamicString || typeof QRious !== "function") {
        console.error("Gagal generate QRIS Dinamis / library QRious belum termuat.");
        return false;
    }

    if (qrisSection) {
        qrisSection.style.display = "none";
    }

    new QRious({
        element: canvas,
        value: dynamicString,
        size: 300,
        level: "M",
        background: "#ffffff",
        foreground: "#000000"
    });

    window.lastDynamicQrisAmount = cleanAmount;
    wrapper.style.display = "block";
    return true;
};

window.hideDynamicQRIS = function() {
    const qrisSection = document.getElementById("qrisSection");
    const wrapper = document.getElementById("qrisDynamicWrapper");
    if (wrapper) wrapper.style.display = "none";
    if (qrisSection) {
        qrisSection.style.display = "block";
        const staticImg = qrisSection.querySelector("img");
        if (staticImg) staticImg.style.display = "";
    }
};

window.downloadDynamicQRIS = function() {
    const srcCanvas = document.getElementById("qrisDynamicCanvas");
    if (!srcCanvas) return;

    const padding = 28;
    const footerHeight = 46;
    const outCanvas = document.createElement("canvas");
    outCanvas.width = srcCanvas.width + padding * 2;
    outCanvas.height = srcCanvas.height + padding * 2 + footerHeight;

    const ctx = outCanvas.getContext("2d");
    // Background putih wajib ada (quiet zone) biar scanner DANA/GoPay/m-Banking langsung baca
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

    ctx.drawImage(srcCanvas, padding, padding);

    const nominalText = window.lastDynamicQrisAmount > 0
        ? "Total Bayar: Rp" + window.lastDynamicQrisAmount.toLocaleString("id-ID")
        : "QRIS Dinamis Revine Vault";
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(nominalText, outCanvas.width / 2, srcCanvas.height + padding + 32);

    const link = document.createElement("a");
    link.download = `QRIS-Revine-${window.lastDynamicQrisAmount || Date.now()}.png`;
    link.href = outCanvas.toDataURL("image/png");
    link.click();
};


// Pengaman otomatis: sembunyikan QRIS Dinamis tiap #qrisSection berubah jadi pesan batal/expired
(function initDynamicQrisAutoHide() {
    const checkAndHide = (qrisSec) => {
        const text = (qrisSec.textContent || "").toLowerCase();
        if (
            text.includes("dibatalkan") ||
            text.includes("expired") ||
            text.includes("waktu habis") ||
            text.includes("ditolak") ||
            text.includes("berhasil")
        ) {
            if (typeof window.hideDynamicQRIS === "function") {
                window.hideDynamicQRIS();
            }
        }
    };

    const startObserver = () => {
        const qrisSec = document.getElementById("qrisSection");
        if (!qrisSec || qrisSec.dataset.qrisObserverAttached) return;
        qrisSec.dataset.qrisObserverAttached = "1";

        checkAndHide(qrisSec);

        const observer = new MutationObserver(() => checkAndHide(qrisSec));
        observer.observe(qrisSec, { childList: true, subtree: true, characterData: true });
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startObserver);
    } else {
        startObserver();
    }
})();