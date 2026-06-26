// ================================================================
// 📦 SCRIPT.JS – नया UI, सभी फीचर्स
// ================================================================

// ---------- GLOBALS ----------
let currentUser = null;
let isSuperAdmin = false;
let currentPage = 'home';
let currentAdminSection = 'dashboard';
let selectedProductId = null;
let selectedOrderId = null;
let selectedComplaintId = null;
let currentLanguage = 'hi';
let currentOrderTab = 'pending';

const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

// ---------- SUPER ADMINS ----------
const SUPER_ADMINS = ['nitinshab43@gmail.com']; // Replace with your admin email

// ================================================================
// 🔐 AUTHENTICATION (User + Admin)
// ================================================================

async function handleLogin() {
    const email = $('login-email').value.trim();
    const pass = $('login-password').value.trim();
    const errEl = $('login-error');
    errEl.style.display = 'none';
    if (!email || !pass) {
        errEl.textContent = 'Please enter email and password.';
        errEl.style.display = 'block';
        return;
    }
    try {
        await auth.signInWithEmailAndPassword(email, pass);
        closeModal('login-modal');
        $('login-email').value = '';
        $('login-password').value = '';
    } catch (e) {
        errEl.textContent = e.message;
        errEl.style.display = 'block';
    }
}

async function handleSignup() {
    const email = $('login-email').value.trim();
    const pass = $('login-password').value.trim();
    const errEl = $('login-error');
    errEl.style.display = 'none';
    if (!email || !pass) {
        errEl.textContent = 'Please enter email and password.';
        errEl.style.display = 'block';
        return;
    }
    try {
        const cred = await auth.createUserWithEmailAndPassword(email, pass);
        // Create user document in Firestore
        await db.collection('users').doc(cred.user.uid).set({
            email: email,
            role: 'user', // default user
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        closeModal('login-modal');
        $('login-email').value = '';
        $('login-password').value = '';
        alert('✅ Account created! Please login.');
    } catch (e) {
        errEl.textContent = e.message;
        errEl.style.display = 'block';
    }
}

async function handleLogout() {
    await auth.signOut();
    location.reload();
}

auth.onAuthStateChanged(async user => {
    currentUser = user;
    if (user) {
        // Check if super admin (by email)
        isSuperAdmin = SUPER_ADMINS.includes(user.email);
        // Also check Firestore role for potential future admin roles
        const doc = await db.collection('users').doc(user.uid).get();
        const role = doc.exists ? doc.data().role : 'user';
        if (isSuperAdmin || role === 'admin') {
            isSuperAdmin = true;
            showAdminUI();
            loadAllAdminData();
        } else {
            // Normal user
            isSuperAdmin = false;
            hideAdminPanel();
        }
        // Update UI
        $('auth-btn').textContent = '👤 ' + (isSuperAdmin ? 'Admin' : 'User');
        $('auth-btn').onclick = () => { if (isSuperAdmin) toggleAdminPanel(); else handleLogout(); };
        $('nav-admin-link').style.display = isSuperAdmin ? 'inline-block' : 'none';
        $('mobile-nav-admin').style.display = isSuperAdmin ? 'block' : 'none';
        if (isSuperAdmin) {
            $('admin-user-badge').textContent = `👤 ${user.email}`;
        }
        // Load user orders
        loadUserOrders();
    } else {
        isSuperAdmin = false;
        $('auth-btn').textContent = 'Login';
        $('auth-btn').onclick = () => openModal('login-modal');
        $('nav-admin-link').style.display = 'none';
        $('mobile-nav-admin').style.display = 'none';
        hideAdminPanel();
        // Clear orders
        $('orders-container').innerHTML = '<p class="empty-message">Please login to see your orders.</p>';
    }
});

// ---------- ADMIN UI TOGGLE ----------
function toggleAdminPanel() {
    const panel = $('admin-panel');
    if (panel.style.display === 'none' || panel.style.display === '') {
        if (isSuperAdmin) showAdminUI();
    } else {
        hideAdminPanel();
    }
}
function showAdminUI() {
    $('admin-panel').style.display = 'block';
    document.body.style.overflow = 'hidden';
    updateAdminStats();
}
function hideAdminPanel() {
    $('admin-panel').style.display = 'none';
    document.body.style.overflow = '';
}
function adminNavigate(section) {
    currentAdminSection = section;
    $$('.admin-section').forEach(el => el.classList.remove('active'));
    const target = $(`admin-${section}`);
    if (target) target.classList.add('active');
    $$('.admin-nav-link').forEach(el => el.classList.remove('active'));
    const link = document.querySelector(`.admin-nav-link[data-admin="${section}"]`);
    if (link) link.classList.add('active');
    const titles = {
        dashboard: '📊 Dashboard',
        products: '📦 Products',
        categories: '📂 Categories',
        orders: '📋 Orders',
        complaints: '📞 Complaints',
        notices: '📢 Notices',
        promocodes: '🎫 Promo Codes',
        theme: '🎨 Theme',
        texts: '✏️ Texts',
        settings: '⚙️ Settings'
    };
    $('admin-page-title').textContent = titles[section] || section;
}
document.querySelectorAll('.admin-nav-link').forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        adminNavigate(link.dataset.admin);
    });
});
$('admin-view-site-btn').addEventListener('click', () => {
    hideAdminPanel();
    navigateTo('home');
});
$('admin-logout-btn').addEventListener('click', handleLogout);

// ================================================================
// 📊 DASHBOARD STATS
// ================================================================

async function updateAdminStats() {
    const products = await db.collection('products').get();
    const orders = await db.collection('orders').get();
    const pending = await db.collection('orders').where('status', '==', 'pending').get();
    const complaints = await db.collection('complaints').get();
    $('admin-stat-products').textContent = products.size;
    $('admin-stat-orders').textContent = orders.size;
    $('admin-stat-pending').textContent = pending.size;
    $('admin-stat-complaints').textContent = complaints.size;
}

// ================================================================
// 🔄 REAL-TIME LISTENERS (Admin + Public)
// ================================================================

function listenToCollection(collectionName, containerId, renderFn, orderByField = 'createdAt') {
    const container = $(containerId);
    if (!container) return;
    db.collection(collectionName).orderBy(orderByField, 'desc').onSnapshot(snapshot => {
        const items = [];
        snapshot.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
        renderFn(container, items);
        if (isSuperAdmin) updateAdminStats();
    }, error => console.error(`Error listening to ${collectionName}:`, error));
}

// ================================================================
// 📦 PRODUCTS & CATEGORIES RENDER
// ================================================================

function renderProducts(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">कोई प्रोडक्ट नहीं है।</p>';
        return;
    }
    container.innerHTML = items.map(p => `
        <div class="product-card glass-card">
            ${p.image ? `<img src="${p.image}" alt="${p.name}" />` : `<div style="height:150px;display:flex;align-items:center;justify-content:center;background:var(--surface);border-radius:12px;font-size:40px;">📦</div>`}
            <h4>${p.name}</h4>
            <div class="category-badge">${p.category || 'General'}</div>
            <div class="price">₹${p.price}</div>
            <p style="font-size:13px;color:var(--text-muted);margin:6px 0;">${p.description || ''}</p>
            <button class="btn btn-primary btn-sm" onclick="openOrderModal('${p.id}')">🛒 Order Now</button>
        </div>
    `).join('');
}

function renderAdminProducts(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No products.</p>';
        return;
    }
    container.innerHTML = items.map(p => `
        <div class="admin-list-item">
            <div><strong>${p.name}</strong> (₹${p.price}) <span class="badge">${p.category || 'General'}</span></div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="editProduct('${p.id}')">✏️</button>
                <button class="btn btn-sm btn-danger" onclick="deleteProduct('${p.id}')">🗑️</button>
            </div>
        </div>
    `).join('');
}

function renderCategories(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No categories.</p>';
        return;
    }
    // For admin list
    if (container.id === 'admin-categories-list') {
        container.innerHTML = items.map(c => `
            <div class="admin-list-item">
                <div>${c.icon || '📁'} <strong>${c.name}</strong></div>
                <div>
                    <button class="btn btn-sm btn-outline" onclick="editCategory('${c.id}')">✏️</button>
                    <button class="btn btn-sm btn-danger" onclick="deleteCategory('${c.id}')">🗑️</button>
                </div>
            </div>
        `).join('');
        return;
    }
    // For public display (home and categories page)
    const cards = items.map(c => `
        <div class="category-card" onclick="showCategoryProducts('${c.name}')">
            <div class="icon">${c.icon || '📁'}</div>
            <div class="name">${c.name}</div>
        </div>
    `).join('');
    container.innerHTML = cards;
}

// ================================================================
// 📋 ORDERS (User) – with tabs
// ================================================================

function renderUserOrders(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No orders.</p>';
        return;
    }
    // Filter based on current tab
    const filtered = items.filter(o => {
        if (currentOrderTab === 'pending') return o.status === 'pending' || o.status === 'approved';
        else return o.status === 'delivered' || o.status === 'cancelled';
    });
    if (!filtered.length) {
        container.innerHTML = `<p class="empty-message">No ${currentOrderTab} orders.</p>`;
        return;
    }
    container.innerHTML = filtered.map(o => `
        <div class="order-item">
            <div><strong>${o.productName || 'Product'}</strong> x ${o.quantity || 1}</div>
            <div>₹${o.totalPrice || 0} | ${o.paymentMethod || 'cash'}</div>
            <div>Status: <span class="status status-${o.status || 'pending'}">${o.status || 'pending'}</span></div>
            <div style="font-size:13px;color:var(--text-muted);">${o.address || ''}</div>
            ${o.status === 'pending' ? `<button class="btn btn-sm btn-danger" onclick="cancelOrder('${o.id}')">Cancel</button>` : ''}
            <button class="btn btn-sm btn-outline" onclick="viewOrderUser('${o.id}')">View</button>
        </div>
    `).join('');
}

function renderAdminOrders(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No orders.</p>';
        return;
    }
    container.innerHTML = items.map(o => `
        <div class="admin-list-item">
            <div><strong>${o.productName || 'Product'}</strong> x${o.quantity || 1} | ₹${o.totalPrice || 0} | ${o.paymentMethod || 'cash'} | <span class="status status-${o.status || 'pending'}">${o.status || 'pending'}</span></div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="viewOrderAdmin('${o.id}')">👁️</button>
                <button class="btn btn-sm btn-success" onclick="updateOrderStatus('${o.id}','approved')">✅</button>
                <button class="btn btn-sm btn-danger" onclick="updateOrderStatus('${o.id}','cancelled')">❌</button>
                <button class="btn btn-sm btn-warning" onclick="updateOrderStatus('${o.id}','delivered')">🚚</button>
            </div>
        </div>
    `).join('');
}

// ================================================================
// 📞 COMPLAINTS ADMIN
// ================================================================

function renderAdminComplaints(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No complaints.</p>';
        return;
    }
    container.innerHTML = items.map(c => `
        <div class="admin-list-item">
            <div><strong>${c.name || 'Unknown'}</strong> - ${c.phone || ''} | ${c.status || 'pending'}</div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="viewComplaintAdmin('${c.id}')">👁️</button>
                <button class="btn btn-sm btn-success" onclick="resolveComplaint('${c.id}')">✅</button>
                <button class="btn btn-sm btn-danger" onclick="rejectComplaint('${c.id}')">❌</button>
            </div>
        </div>
    `).join('');
}

// ================================================================
// 📢 NOTICES ADMIN
// ================================================================

function renderAdminNotices(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No notices.</p>';
        return;
    }
    container.innerHTML = items.map(n => `
        <div class="admin-list-item">
            <div>${n.text || 'Notice'}</div>
            <div>
                <button class="btn btn-sm btn-outline" onclick="editNotice('${n.id}')">✏️</button>
                <button class="btn btn-sm btn-danger" onclick="deleteNotice('${n.id}')">🗑️</button>
            </div>
        </div>
    `).join('');
}

// ================================================================
// 🎫 PROMO CODES ADMIN
// ================================================================

function renderAdminPromoCodes(container, items) {
    if (!items.length) {
        container.innerHTML = '<p class="empty-message">No promo codes.</p>';
        return;
    }
    container.innerHTML = items.map(c => `
        <div class="admin-list-item">
            <div><strong>${c.code}</strong> - ${c.discountType} ${c.discountValue}${c.discountType==='percentage'?'%':'₹'} ${c.used ? '✅ Used' : '❌ Unused'}</div>
            <div>
                <button class="btn btn-sm btn-danger" onclick="deletePromoCode('${c.id}')">🗑️</button>
            </div>
        </div>
    `).join('');
}

// ================================================================
// 🚀 LOAD ALL ADMIN DATA
// ================================================================

function loadAllAdminData() {
    listenToCollection('products', 'admin-products-list', renderAdminProducts);
    listenToCollection('categories', 'admin-categories-list', renderCategories);
    listenToCollection('orders', 'admin-orders-list', renderAdminOrders);
    listenToCollection('complaints', 'admin-complaints-list', renderAdminComplaints);
    listenToCollection('notices', 'admin-notices-list', renderAdminNotices);
    listenToCollection('promocodes', 'admin-promocodes-list', renderAdminPromoCodes);
    // Public listeners
    listenToCollection('products', 'home-products', renderProducts); // not used much
    listenToCollection('categories', 'home-categories', renderCategories);
    listenToCollection('categories', 'categories-list', renderCategories);
    listenToCollection('notices', 'notice-text', (container, items) => {
        if (items.length) {
            container.textContent = items[0].text || '📢 No notice';
        } else {
            container.textContent = '📢 No notice available';
        }
    });
    loadCategoriesDropdown();
    loadThemeSettings();
    loadAllTexts();
    loadSettings();
    // Load user orders if logged in
    if (currentUser) loadUserOrders();
}

// ================================================================
// 📦 PRODUCT CRUD
// ================================================================

function showAddProductModal() {
    $('product-modal-title').textContent = 'Add Product';
    $('product-edit-id').value = '';
    $('product-name').value = '';
    $('product-category').value = '';
    $('product-price').value = '';
    $('product-desc').value = '';
    $('product-image').value = '';
    // file input removed
    openModal('product-modal');
}

function editProduct(id) {
    db.collection('products').doc(id).get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            $('product-modal-title').textContent = 'Edit Product';
            $('product-edit-id').value = id;
            $('product-name').value = data.name || '';
            $('product-category').value = data.category || '';
            $('product-price').value = data.price || '';
            $('product-desc').value = data.description || '';
            $('product-image').value = data.image || '';
            openModal('product-modal');
        }
    });
}

async function saveProduct() {
    const id = $('product-edit-id').value;
    const name = $('product-name').value.trim();
    const category = $('product-category').value;
    const price = parseFloat($('product-price').value);
    const description = $('product-desc').value.trim();
    const image = $('product-image').value.trim();
    if (!name || !category || !price) {
        alert('Name, Category, and Price required.');
        return;
    }
    const data = { name, category, price, description, image, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        if (id) {
            await db.collection('products').doc(id).update(data);
        } else {
            data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            await db.collection('products').add(data);
        }
        closeModal('product-modal');
    } catch (e) { alert('Error saving product: ' + e.message); }
}

async function deleteProduct(id) {
    if (confirm('Delete this product?')) {
        await db.collection('products').doc(id).delete();
    }
}

// ================================================================
// 📂 CATEGORY CRUD
// ================================================================

function showAddCategoryModal() {
    $('category-modal-title').textContent = 'Add Category';
    $('category-edit-id').value = '';
    $('category-name').value = '';
    $('category-icon').value = '';
    openModal('category-modal');
}

function editCategory(id) {
    db.collection('categories').doc(id).get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            $('category-modal-title').textContent = 'Edit Category';
            $('category-edit-id').value = id;
            $('category-name').value = data.name || '';
            $('category-icon').value = data.icon || '';
            openModal('category-modal');
        }
    });
}

async function saveCategory() {
    const id = $('category-edit-id').value;
    const name = $('category-name').value.trim();
    const icon = $('category-icon').value.trim();
    if (!name) { alert('Category name required.'); return; }
    const data = { name, icon, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        if (id) {
            await db.collection('categories').doc(id).update(data);
        } else {
            data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            await db.collection('categories').add(data);
        }
        closeModal('category-modal');
    } catch (e) { alert('Error saving category: ' + e.message); }
}

async function deleteCategory(id) {
    if (confirm('Delete this category?')) {
        await db.collection('categories').doc(id).delete();
    }
}

// ================================================================
// 📢 NOTICE CRUD
// ================================================================

function showAddNoticeModal() {
    $('notice-modal-title').textContent = 'Add Notice';
    $('notice-edit-id').value = '';
    $('notice-text-input').value = '';
    openModal('notice-modal');
}

function editNotice(id) {
    db.collection('notices').doc(id).get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            $('notice-modal-title').textContent = 'Edit Notice';
            $('notice-edit-id').value = id;
            $('notice-text-input').value = data.text || '';
            openModal('notice-modal');
        }
    });
}

async function saveNotice() {
    const id = $('notice-edit-id').value;
    const text = $('notice-text-input').value.trim();
    if (!text) { alert('Notice text required.'); return; }
    const data = { text, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        if (id) {
            await db.collection('notices').doc(id).update(data);
        } else {
            data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            await db.collection('notices').add(data);
        }
        closeModal('notice-modal');
    } catch (e) { alert('Error saving notice: ' + e.message); }
}

async function deleteNotice(id) {
    if (confirm('Delete this notice?')) {
        await db.collection('notices').doc(id).delete();
    }
}

// ================================================================
// 🎫 PROMO CODE CRUD
// ================================================================

function showAddPromoCodeModal() {
    $('promo-modal-title').textContent = 'Add Promo Code';
    $('promo-edit-id').value = '';
    $('promo-code').value = '';
    $('promo-discount-type').value = 'fixed';
    $('promo-discount-value').value = '';
    $('promo-product-id').value = '';
    openModal('promo-modal');
}

function editPromoCode(id) {
    db.collection('promocodes').doc(id).get().then(doc => {
        if (doc.exists) {
            const data = doc.data();
            $('promo-modal-title').textContent = 'Edit Promo Code';
            $('promo-edit-id').value = id;
            $('promo-code').value = data.code || '';
            $('promo-discount-type').value = data.discountType || 'fixed';
            $('promo-discount-value').value = data.discountValue || '';
            $('promo-product-id').value = data.productId || '';
            openModal('promo-modal');
        }
    });
}

async function savePromoCode() {
    const id = $('promo-edit-id').value;
    const code = $('promo-code').value.trim().toUpperCase();
    const discountType = $('promo-discount-type').value;
    const discountValue = parseFloat($('promo-discount-value').value);
    const productId = $('promo-product-id').value.trim();
    if (!code || !discountValue) { alert('Code and value required.'); return; }
    const data = { code, discountType, discountValue, productId, used: false, createdAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        if (id) {
            await db.collection('promocodes').doc(id).update(data);
        } else {
            await db.collection('promocodes').add(data);
        }
        closeModal('promo-modal');
    } catch (e) { alert('Error saving promo code: ' + e.message); }
}

async function deletePromoCode(id) {
    if (confirm('Delete this promo code?')) {
        await db.collection('promocodes').doc(id).delete();
    }
}

// ================================================================
// 🛒 ORDER PLACEMENT (User)
// ================================================================

function openOrderModal(productId) {
    selectedProductId = productId;
    db.collection('products').doc(productId).get().then(doc => {
        if (doc.exists) {
            const p = doc.data();
            $('order-product-info').innerHTML = `
                <h4>${p.name}</h4>
                <p>Price: ₹${p.price}</p>
                <p>Category: ${p.category || 'General'}</p>
            `;
            $('order-qty').value = 1;
            $('order-name').value = '';
            $('order-phone').value = '';
            $('order-email').value = '';
            $('order-address').value = '';
            $('order-location').value = '';
            $('order-time').value = '';
            $('order-promo-code').value = '';
            openModal('order-placement-modal');
        }
    });
}

async function placeOrder() {
    const productId = selectedProductId;
    if (!productId) { alert('Product not selected.'); return; }
    const qty = parseInt($('order-qty').value) || 1;
    const name = $('order-name').value.trim();
    const phone = $('order-phone').value.trim();
    const email = $('order-email').value.trim();
    const address = $('order-address').value.trim();
    const location = $('order-location').value.trim();
    const time = $('order-time').value.trim();
    const promoCode = $('order-promo-code').value.trim().toUpperCase();

    if (!name || !phone || !address) {
        alert('Name, Phone, and Address required.');
        return;
    }

    try {
        const prodDoc = await db.collection('products').doc(productId).get();
        if (!prodDoc.exists) { alert('Product not found.'); return; }
        const product = prodDoc.data();
        let price = product.price || 0;
        let deliveryCharge = parseInt($('settings-delivery-charge').value) || 5;

        // Apply promo code if any
        let discount = 0;
        let promoUsed = false;
        let promoDocId = null;
        if (promoCode) {
            const promoSnap = await db.collection('promocodes').where('code', '==', promoCode).where('used', '==', false).get();
            if (!promoSnap.empty) {
                const promo = promoSnap.docs[0];
                const data = promo.data();
                // Check if productId matches (if set)
                if (data.productId && data.productId !== productId) {
                    alert('This promo code is not valid for this product.');
                    return;
                }
                // Calculate discount
                if (data.discountType === 'percentage') {
                    discount = price * (data.discountValue / 100);
                } else {
                    discount = data.discountValue;
                }
                promoUsed = true;
                promoDocId = promo.id;
                // Mark as used later after order success
            } else {
                alert('Invalid or already used promo code.');
                return;
            }
        }

        // Ensure price doesn't go below 0
        let finalPrice = price * qty - discount;
        if (finalPrice < 0) finalPrice = 0;
        // Add delivery charge if finalPrice > 0 (or always?)
        const totalPrice = finalPrice + (finalPrice > 0 ? deliveryCharge : 0);

        // Generate delivery code (only user sees)
        const deliveryCode = generateDeliveryCode();

        const orderData = {
            productId,
            productName: product.name,
            quantity: qty,
            price: price,
            totalPrice: totalPrice,
            deliveryCharge: finalPrice > 0 ? deliveryCharge : 0,
            paymentMethod: 'cash', // only cash
            name,
            phone,
            email,
            address,
            location,
            time,
            deliveryCode,
            promoCode: promoUsed ? promoCode : null,
            discount: discount,
            status: 'pending',
            userId: currentUser ? currentUser.uid : 'anonymous',
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        const orderRef = await db.collection('orders').add(orderData);
        // If promo used, mark it as used
        if (promoUsed && promoDocId) {
            await db.collection('promocodes').doc(promoDocId).update({ used: true, usedAt: firebase.firestore.FieldValue.serverTimestamp() });
        }
        alert(`✅ Order placed! Your delivery code is: ${deliveryCode}\nPlease share this code with delivery person.`);
        closeModal('order-placement-modal');
        navigateTo('myorders');
    } catch (e) {
        alert('Error placing order: ' + e.message);
    }
}

function generateDeliveryCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// ================================================================
// 📋 ORDER MANAGEMENT (User)
// ================================================================

function loadUserOrders() {
    if (!currentUser) return;
    listenToCollection('orders', 'orders-container', renderUserOrders);
}

function showOrderTab(tab) {
    currentOrderTab = tab;
    $$('.order-tabs .btn').forEach(btn => btn.classList.remove('active'));
    const btns = document.querySelectorAll('.order-tabs .btn');
    if (tab === 'pending') btns[0].classList.add('active');
    else btns[1].classList.add('active');
    // Re-render orders
    loadUserOrders();
}

function viewOrderUser(id) {
    db.collection('orders').doc(id).get().then(doc => {
        if (doc.exists) {
            const o = doc.data();
            alert(`📋 Order Details:\nProduct: ${o.productName}\nQuantity: ${o.quantity}\nTotal: ₹${o.totalPrice}\nStatus: ${o.status}\nDelivery Code: ${o.deliveryCode}\nAddress: ${o.address}`);
        }
    });
}

async function cancelOrder(id) {
    if (confirm('Cancel this order?')) {
        await db.collection('orders').doc(id).update({ status: 'cancelled', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
    }
}

// ================================================================
// 📋 ORDER MANAGEMENT (Admin)
// ================================================================

function viewOrderAdmin(id) {
    selectedOrderId = id;
    db.collection('orders').doc(id).get().then(doc => {
        if (doc.exists) {
            const o = doc.data();
            // Do NOT display delivery code
            $('order-detail-content').innerHTML = `
                <p><strong>Product:</strong> ${o.productName || 'N/A'}</p>
                <p><strong>Quantity:</strong> ${o.quantity || 1}</p>
                <p><strong>Total Price:</strong> ₹${o.totalPrice || 0}</p>
                <p><strong>Payment:</strong> Cash on Delivery (charge: ₹${o.deliveryCharge || 0})</p>
                <p><strong>Status:</strong> <span class="status status-${o.status || 'pending'}">${o.status || 'pending'}</span></p>
                <p><strong>Name:</strong> ${o.name || ''}</p>
                <p><strong>Phone:</strong> ${o.phone || ''}</p>
                <p><strong>Address:</strong> ${o.address || ''}</p>
                <p><strong>Location:</strong> ${o.location || ''}</p>
                <p><strong>Time:</strong> ${o.time || ''}</p>
                ${o.promoCode ? `<p><strong>Promo Code used:</strong> ${o.promoCode}</p>` : ''}
            `;
            $('order-verify-code').value = '';
            openModal('order-modal');
        }
    });
}

async function verifyOrderCode() {
    const code = $('order-verify-code').value.trim().toUpperCase();
    if (!code) { alert('Please enter delivery code from user.'); return; }
    const doc = await db.collection('orders').doc(selectedOrderId).get();
    if (doc.exists) {
        const o = doc.data();
        if (o.deliveryCode === code) {
            alert('✅ Code verified! Delivery approved.');
            await db.collection('orders').doc(selectedOrderId).update({ status: 'delivered', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
            closeModal('order-modal');
        } else {
            alert('❌ Wrong code! Order cancelled and user banned.');
            await db.collection('orders').doc(selectedOrderId).update({ status: 'cancelled', banned: true, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
            closeModal('order-modal');
            if (o.phone) {
                await db.collection('banned').doc(o.phone).set({ phone: o.phone, bannedAt: firebase.firestore.FieldValue.serverTimestamp() });
            }
        }
    }
}

async function updateOrderStatus(id, status) {
    if (confirm(`Mark order as ${status}?`)) {
        await db.collection('orders').doc(id).update({ status, updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        closeModal('order-modal');
    }
}

async function updateOrderStatusFromModal(status) {
    if (selectedOrderId) {
        await updateOrderStatus(selectedOrderId, status);
    }
}

// ================================================================
// 📞 COMPLAINT (User)
// ================================================================

async function submitComplaint() {
    const name = $('complaint-name').value.trim();
    const phone = $('complaint-phone').value.trim();
    const orderId = $('complaint-orderid').value.trim();
    const description = $('complaint-desc').value.trim();
    const imageUrl = $('complaint-image-url').value.trim();

    if (!name || !phone || !description) {
        alert('Name, Phone, and Description required.');
        return;
    }
    try {
        const data = {
            name,
            phone,
            orderId,
            description,
            imageUrl: imageUrl || '',
            status: 'pending',
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        await db.collection('complaints').add(data);
        alert('✅ Complaint submitted!');
        $('complaint-name').value = '';
        $('complaint-phone').value = '';
        $('complaint-orderid').value = '';
        $('complaint-desc').value = '';
        $('complaint-image-url').value = '';
        navigateTo('home');
    } catch (e) {
        alert('Error submitting complaint: ' + e.message);
    }
}

// ================================================================
// 📞 COMPLAINT (Admin)
// ================================================================

function viewComplaintAdmin(id) {
    selectedComplaintId = id;
    db.collection('complaints').doc(id).get().then(doc => {
        if (doc.exists) {
            const c = doc.data();
            $('complaint-detail-content').innerHTML = `
                <p><strong>Name:</strong> ${c.name || ''}</p>
                <p><strong>Phone:</strong> ${c.phone || ''}</p>
                <p><strong>Order ID:</strong> ${c.orderId || 'N/A'}</p>
                <p><strong>Description:</strong> ${c.description || ''}</p>
                <p><strong>Status:</strong> ${c.status || 'pending'}</p>
                ${c.imageUrl ? `<p><a href="${c.imageUrl}" target="_blank">View Attachment</a></p>` : ''}
            `;
            openModal('complaint-modal');
        }
    });
}

async function resolveComplaint(id) {
    if (confirm('Mark this complaint as resolved?')) {
        await db.collection('complaints').doc(id).update({ status: 'resolved', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        closeModal('complaint-modal');
    }
}
async function rejectComplaint(id) {
    if (confirm('Reject this complaint?')) {
        await db.collection('complaints').doc(id).update({ status: 'rejected', updatedAt: firebase.firestore.FieldValue.serverTimestamp() });
        closeModal('complaint-modal');
    }
}
async function resolveComplaintFromModal() {
    if (selectedComplaintId) await resolveComplaint(selectedComplaintId);
}
async function rejectComplaintFromModal() {
    if (selectedComplaintId) await rejectComplaint(selectedComplaintId);
}

// ================================================================
// 🎫 REDEEM CODE (User)
// ================================================================

async function redeemCode() {
    const code = $('redeem-code-input').value.trim().toUpperCase();
    if (!code) { alert('Please enter a code.'); return; }
    try {
        const snap = await db.collection('promocodes').where('code', '==', code).where('used', '==', false).get();
        if (snap.empty) {
            $('redeem-result').innerHTML = '<p style="color:red;">❌ Invalid or already used code.</p>';
            return;
        }
        const promo = snap.docs[0];
        const data = promo.data();
        // If productId is set, we can redirect to that product order
        // Or we can allow user to select any product and apply discount
        // For simplicity, we will show a list of products that can be ordered with this code
        // But we can also just apply discount to any product
        // We'll let user choose a product from a list
        // For now, we'll just show a message and let them go to products page with code pre-filled
        $('redeem-result').innerHTML = `
            <p style="color:green;">✅ Valid code! You can now place an order for any product and get ₹${data.discountValue} (or ${data.discountType}) discount.</p>
            <p>Go to <a href="#" onclick="navigateTo('categories')">Categories</a> and order a product. In the order form, enter promo code: <strong>${code}</strong></p>
        `;
        // Pre-fill the promo code in order form when user opens it later? We can store in session.
        sessionStorage.setItem('promoCode', code);
    } catch (e) {
        alert('Error: ' + e.message);
    }
}

// ================================================================
// 🔍 CATEGORY -> PRODUCTS VIEW
// ================================================================

function showCategoryProducts(categoryName) {
    // Navigate to products page and filter by category
    navigateTo('products');
    $('products-category-title').textContent = `📦 ${categoryName}`;
    $('products-category-sub').textContent = `सभी ${categoryName} प्रोडक्ट`;
    // Filter products
    setTimeout(() => {
        const container = $('products-container');
        const items = container.querySelectorAll('.product-card');
        items.forEach(el => {
            const cat = el.querySelector('.category-badge')?.textContent || '';
            el.style.display = cat === categoryName ? '' : 'none';
        });
    }, 300);
}

// ================================================================
// 🎨 THEME CUSTOMIZER
// ================================================================

async function loadThemeSettings() {
    try {
        const doc = await db.collection('settings').doc('theme').get();
        if (doc.exists) {
            const data = doc.data();
            applyTheme(data);
            if (data.primary) $('theme-primary').value = data.primary;
            if (data.secondary) $('theme-secondary').value = data.secondary;
            if (data.background) $('theme-bg').value = data.background;
            if (data.cardStyle) $('theme-card-style').value = data.cardStyle;
            if (data.mode) $('theme-mode').value = data.mode;
        }
    } catch (e) { console.error('Error loading theme:', e); }
}

function applyTheme(data) {
    const root = document.documentElement;
    if (data.primary) root.style.setProperty('--primary', data.primary);
    if (data.secondary) root.style.setProperty('--secondary', data.secondary);
    if (data.background) root.style.setProperty('--bg', data.background);
    if (data.cardStyle) {
        document.body.classList.remove('card-glass', 'card-solid', 'card-outline');
        document.body.classList.add(`card-${data.cardStyle}`);
    }
    if (data.mode) {
        document.body.classList.remove('dark-mode', 'light-mode');
        document.body.classList.add(`${data.mode}-mode`);
    }
}

async function saveThemeSettings() {
    const primary = $('theme-primary').value;
    const secondary = $('theme-secondary').value;
    const background = $('theme-bg').value;
    const cardStyle = $('theme-card-style').value;
    const mode = $('theme-mode').value;
    const data = { primary, secondary, background, cardStyle, mode, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    try {
        await db.collection('settings').doc('theme').set(data, { merge: true });
        applyTheme(data);
        alert('Theme saved!');
    } catch (e) { alert('Error saving theme: ' + e.message); }
}

function applyPreset(primary, secondary, bg) {
    document.documentElement.style.setProperty('--primary', primary);
    document.documentElement.style.setProperty('--secondary', secondary);
    document.documentElement.style.setProperty('--bg', bg);
    const data = { primary, secondary, background: bg, updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
    db.collection('settings').doc('theme').set(data, { merge: true })
        .then(() => {
            $('theme-primary').value = primary;
            $('theme-secondary').value = secondary;
            $('theme-bg').value = bg;
            alert('Theme preset applied!');
        })
        .catch(e => alert('Error: ' + e.message));
}

// ================================================================
// ✏️ TEXTS MANAGEMENT
// ================================================================

async function loadAllTexts() {
    try {
        const doc = await db.collection('settings').doc('texts').get();
        if (doc.exists) {
            const data = doc.data();
            const fields = ['text-shop-name', 'text-shop-tagline', 'text-hero-title', 'text-hero-subtitle', 'text-hero-badge', 'text-footer-copyright'];
            fields.forEach(fid => {
                const el = $(fid);
                if (el && data[fid] !== undefined) el.value = data[fid];
            });
            applyTexts(data);
        }
    } catch (e) { console.error('Error loading texts:', e); }
}

function applyTexts(data) {
    if (data['text-shop-name']) {
        document.querySelectorAll('.logo-title, .footer-title').forEach(el => el.textContent = data['text-shop-name']);
        document.getElementById('shop-name').textContent = data['text-shop-name'];
    }
    if (data['text-shop-tagline']) {
        document.querySelectorAll('.logo-sub').forEach(el => el.textContent = data['text-shop-tagline']);
        document.getElementById('shop-tagline').textContent = data['text-shop-tagline'];
    }
    if (data['text-hero-title']) {
        const h1 = document.querySelector('.hero-title');
        if (h1) h1.innerHTML = data['text-hero-title'];
    }
    if (data['text-hero-subtitle']) {
        const p = document.querySelector('.hero-subtitle');
        if (p) p.textContent = data['text-hero-subtitle'];
    }
    if (data['text-hero-badge']) {
        const badge = document.getElementById('hero-badge');
        if (badge) badge.textContent = data['text-hero-badge'];
    }
    if (data['text-footer-copyright']) {
        document.getElementById('footer-copyright').textContent = data['text-footer-copyright'];
    }
}

async function saveAllTexts() {
    const fields = ['text-shop-name', 'text-shop-tagline', 'text-hero-title', 'text-hero-subtitle', 'text-hero-badge', 'text-footer-copyright'];
    const data = {};
    fields.forEach(fid => {
        const el = $(fid);
        if (el) data[fid] = el.value;
    });
    try {
        await db.collection('settings').doc('texts').set(data, { merge: true });
        applyTexts(data);
        alert('Texts saved!');
    } catch (e) { alert('Error saving texts: ' + e.message); }
}

// ================================================================
// ⚙️ SETTINGS (Delivery charge only, no online payment)
// ================================================================

async function loadSettings() {
    try {
        const doc = await db.collection('settings').doc('website').get();
        if (doc.exists) {
            const data = doc.data();
            $('settings-delivery-charge').value = data.deliveryCharge || 5;
            $('settings-logo-image').value = data.logoImageUrl || '';
            $('settings-hero-image').value = data.heroImageUrl || '';
            $('settings-youtube').value = data.youtubeLink || '';
            $('settings-telegram').value = data.telegramLink || '';
            applySettings(data);
        }
    } catch (e) { console.error('Error loading settings:', e); }
}

function applySettings(data) {
    // Logo
    const logoArea = document.getElementById('logo-area');
    if (data.logoImageUrl) {
        logoArea.innerHTML = `<img src="${data.logoImageUrl}" alt="Logo" style="height:40px;object-fit:contain;" />`;
    }
    // Hero image
    const heroContainer = document.getElementById('hero-image-container');
    if (data.heroImageUrl) {
        heroContainer.innerHTML = `<img src="${data.heroImageUrl}" alt="Hero" style="max-width:100%;max-height:300px;border-radius:var(--radius);" />`;
    }
    // Social
    const socialContainer = document.getElementById('footer-social');
    let html = '';
    if (data.youtubeLink) html += `<a href="${data.youtubeLink}" target="_blank">▶️</a>`;
    if (data.telegramLink) html += `<a href="${data.telegramLink}" target="_blank">✈️</a>`;
    socialContainer.innerHTML = html;
}

async function saveSettings() {
    const data = {
        deliveryCharge: parseInt($('settings-delivery-charge').value) || 5,
        logoImageUrl: $('settings-logo-image').value.trim(),
        heroImageUrl: $('settings-hero-image').value.trim(),
        youtubeLink: $('settings-youtube').value.trim(),
        telegramLink: $('settings-telegram').value.trim(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    try {
        await db.collection('settings').doc('website').set(data, { merge: true });
        applySettings(data);
        alert('Settings saved!');
    } catch (e) { alert('Error saving settings: ' + e.message); }
}

// ================================================================
// 🌐 LANGUAGE TOGGLE (same as before)
// ================================================================

const translations = {
    hi: {
        shop_name: "Kirana Store",
        shop_tagline: "आपका अपना स्टोर",
        nav_home: "🏠 Home",
        nav_categories: "📂 Categories",
        nav_redeem: "🎫 Redeem",
        nav_orders: "📋 My Orders",
        nav_complaint: "📞 Complaint",
        nav_admin: "⚙️ Admin",
        login_btn: "Login",
        hero_title: "स्वागत है <span class='gradient-text'>आपके स्टोर</span> में",
        hero_subtitle: "आसानी से ऑर्डर करें, घर बैठे पाएँ",
        browse_categories: "📂 कैटेगरी ब्राउज़ करें",
        categories_title: "📂 कैटेगरी",
        categories_sub: "एक कैटेगरी चुनें और प्रोडक्ट देखें",
        back_to_categories: "⬅ वापस कैटेगरी",
        redeem_title: "🎫 रिडीम कोड",
        redeem_sub: "अपना प्रोमो कोड दर्ज करें और फ्री प्रोडक्ट पाएँ",
        enter_code: "कोड दर्ज करें",
        redeem_btn: "✅ रिडीम करें",
        my_orders: "📋 मेरे ऑर्डर",
        orders_sub: "आपके सभी ऑर्डर",
        pending_orders: "⏳ पेंडिंग",
        successful_orders: "✅ सक्सेसफुल",
        complaint_title: "📞 शिकायत दर्ज करें",
        complaint_sub: "किसी भी समस्या के लिए हमें बताएं",
        complaint_name: "आपका नाम",
        complaint_phone: "फोन नंबर",
        complaint_orderid: "ऑर्डर ID (अगर है)",
        complaint_desc: "शिकायत विवरण",
        complaint_image_url: "स्क्रीनशॉट URL (अगर है)",
        submit_complaint: "📤 शिकायत सबमिट करें",
        footer_title: "Kirana Store",
        footer_copyright: "© 2026 Kirana Store. All rights reserved."
    },
    en: {
        shop_name: "Kirana Store",
        shop_tagline: "Your Own Store",
        nav_home: "🏠 Home",
        nav_categories: "📂 Categories",
        nav_redeem: "🎫 Redeem",
        nav_orders: "📋 My Orders",
        nav_complaint: "📞 Complaint",
        nav_admin: "⚙️ Admin",
        login_btn: "Login",
        hero_title: "Welcome to <span class='gradient-text'>Your Store</span>",
        hero_subtitle: "Order easily, get at home",
        browse_categories: "📂 Browse Categories",
        categories_title: "📂 Categories",
        categories_sub: "Choose a category and see products",
        back_to_categories: "⬅ Back to Categories",
        redeem_title: "🎫 Redeem Code",
        redeem_sub: "Enter your promo code and get free product",
        enter_code: "Enter Code",
        redeem_btn: "✅ Redeem",
        my_orders: "📋 My Orders",
        orders_sub: "All your orders",
        pending_orders: "⏳ Pending",
        successful_orders: "✅ Successful",
        complaint_title: "📞 Submit Complaint",
        complaint_sub: "Tell us about any issue",
        complaint_name: "Your Name",
        complaint_phone: "Phone Number",
        complaint_orderid: "Order ID (if any)",
        complaint_desc: "Complaint Description",
        complaint_image_url: "Screenshot URL (if any)",
        submit_complaint: "📤 Submit Complaint",
        footer_title: "Kirana Store",
        footer_copyright: "© 2026 Kirana Store. All rights reserved."
    }
};

let currentLanguage = 'hi';
function toggleLanguage() {
    currentLanguage = currentLanguage === 'hi' ? 'en' : 'hi';
    applyLanguage(currentLanguage);
    localStorage.setItem('lang', currentLanguage);
}
function applyLanguage(lang) {
    const t = translations[lang];
    document.querySelectorAll('[data-translate]').forEach(el => {
        const key = el.dataset.translate;
        if (t[key]) {
            if (key === 'hero_title') el.innerHTML = t[key];
            else el.textContent = t[key];
        }
    });
}
const savedLang = localStorage.getItem('lang') || 'hi';
currentLanguage = savedLang;
applyLanguage(currentLanguage);
$('lang-toggle').addEventListener('click', toggleLanguage);

// ================================================================
// 🧭 PAGE NAVIGATION
// ================================================================

function navigateTo(page) {
    currentPage = page;
    $$('.page').forEach(el => el.classList.remove('active'));
    const target = $(`page-${page}`);
    if (target) target.classList.add('active');
    $$('.nav-link').forEach(el => el.classList.remove('active'));
    const link = document.querySelector(`.nav-link[data-page="${page}"]`);
    if (link) link.classList.add('active');
    closeMobileNav();
    hideAdminPanel();
}

document.querySelectorAll('.nav-link[data-page]').forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        navigateTo(link.dataset.page);
    });
});
$('mobile-menu-btn').addEventListener('click', () => {
    $('mobile-nav').classList.toggle('open');
});
function closeMobileNav() {
    $('mobile-nav').classList.remove('open');
}

// ================================================================
// 🎨 MODAL HELPERS
// ================================================================

function openModal(id) {
    const modal = $(id);
    if (modal) modal.style.display = 'flex';
}
function closeModal(id) {
    const modal = $(id);
    if (modal) modal.style.display = 'none';
}
document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', e => {
        if (e.target === modal) closeModal(modal.id);
    });
});

// ================================================================
// 🌓 THEME TOGGLE (public)
// ================================================================

$('theme-toggle').addEventListener('click', () => {
    const currentMode = document.body.classList.contains('dark-mode') ? 'dark' : 'light';
    const newMode = currentMode === 'dark' ? 'light' : 'dark';
    db.collection('settings').doc('theme').set({ mode: newMode }, { merge: true })
        .then(() => applyTheme({ mode: newMode }))
        .catch(e => console.error('Error toggling theme:', e));
});

// ================================================================
// 🚀 INIT
// ================================================================

loadCategoriesDropdown();
loadThemeSettings();
loadAllTexts();
loadSettings();
updateAdminStats();

console.log('✅ Online Shop script loaded!');