// Front end: talks to the Express API with fetch().
// (In the old Electron version this used window.electronAPI to read a JSON file.)

const api = {
  async request(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  },
  get: (url) => api.request('GET', url),
  post: (url, body) => api.request('POST', url, body),
  put: (url, body) => api.request('PUT', url, body),
  del: (url) => api.request('DELETE', url),
};

const peso = (n) => '₱' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Escape text before putting it into HTML, so product names cannot inject code.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(message, type = 'success') {
  const icons = { success: 'fa-circle-check', error: 'fa-circle-xmark', warning: 'fa-triangle-exclamation' };
  const el = document.createElement('div');
  el.className = `toast show ${type}`;
  el.innerHTML = `<i class="fas ${icons[type]} toast-icon"></i><span>${esc(message)}</span>`;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

document.addEventListener('DOMContentLoaded', async () => {
  const tableBody = document.getElementById('inventory-table');
  const searchInput = document.getElementById('search-product');
  const categoryFilter = document.getElementById('filter-category');
  let products = [];
  let lowStockThreshold = 5;

  const modal = (id) => bootstrap.Modal.getOrCreateInstance(document.getElementById(id));

  // === Settings from the server (store name, categories, low-stock limit) ===
  const cfg = await api.get('/api/config');
  lowStockThreshold = cfg.lowStockThreshold;
  document.getElementById('store-name').textContent = cfg.storeName;
  document.title = `${cfg.storeName} Inventory`;
  for (const c of cfg.categories) {
    categoryFilter.add(new Option(c, c));
    document.querySelectorAll('.category-select').forEach((sel) => sel.add(new Option(c, c)));
  }

  function stockStatus(stock) {
    if (stock === 0) return { cls: 'status-out-of-stock', label: 'Out of stock' };
    if (stock <= lowStockThreshold) return { cls: 'status-low-stock', label: 'Low' };
    return { cls: 'status-in-stock', label: '' };
  }

  // === Load and show products ===
  async function loadProducts() {
    const params = new URLSearchParams({ search: searchInput.value.trim(), category: categoryFilter.value });
    products = await api.get(`/api/products?${params}`);
    renderProducts();
  }

  function renderProducts() {
    if (products.length === 0) {
      tableBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No products found</td></tr>';
      return;
    }
    tableBody.innerHTML = products.map((p) => {
      const s = stockStatus(p.stock);
      return `
        <tr>
          <td>${esc(p.name)}</td>
          <td>${esc(p.category)}</td>
          <td>${peso(p.price)}</td>
          <td><span class="status-indicator ${s.cls}"></span>${p.stock}<span class="stock-label">${s.label}</span></td>
          <td>
            <div class="action-buttons">
              <button class="btn btn-success btn-sm" data-action="in" data-id="${p.id}" title="Stock in"><i class="fas fa-plus"></i></button>
              <button class="btn btn-warning btn-sm" data-action="out" data-id="${p.id}" title="Stock out (sale)"><i class="fas fa-minus"></i></button>
              <button class="btn btn-primary btn-sm" data-action="edit" data-id="${p.id}" title="Edit"><i class="fas fa-pen"></i></button>
              <button class="btn btn-danger btn-sm" data-action="delete" data-id="${p.id}" title="Delete"><i class="fas fa-trash"></i></button>
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  async function loadSummary() {
    const s = await api.get('/api/summary');
    document.getElementById('sum-products').textContent = s.totalProducts;
    document.getElementById('sum-units').textContent = s.totalUnits;
    document.getElementById('sum-value').textContent = peso(s.inventoryValue);
    document.getElementById('sum-low').textContent = s.lowStock;
    document.getElementById('sum-out').textContent = s.outOfStock;
  }

  async function loadTransactions() {
    const list = document.getElementById('transactions-list');
    const txs = await api.get('/api/transactions?limit=8');
    if (txs.length === 0) {
      list.innerHTML = '<li class="list-group-item text-muted">No stock movements yet</li>';
      return;
    }
    list.innerHTML = txs.map((t) => `
      <li class="list-group-item d-flex justify-content-between align-items-center">
        <span>
          <span class="${t.type === 'in' ? 'tx-in' : 'tx-out'}">${t.type === 'in' ? '+' : '−'}${t.quantity}</span>
          ${esc(t.productName)}${t.note ? ` <span class="text-muted">· ${esc(t.note)}</span>` : ''}
        </span>
        <span class="tx-time">${new Date(t.createdAt).toLocaleString('en-PH')}</span>
      </li>`).join('');
  }

  async function refresh() {
    await Promise.all([loadProducts(), loadSummary(), loadTransactions()]);
  }

  async function checkHealth() {
    const el = document.getElementById('db-status');
    try {
      const h = await api.get('/api/health');
      el.innerHTML = `<i class="fas fa-database me-1"></i>Connected to ${esc(h.databaseVersion)} at "${esc(h.databaseHost)}"`;
    } catch {
      el.innerHTML = '<i class="fas fa-database me-1"></i>Database not reachable';
    }
  }

  // === Search and filter ===
  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadProducts().catch((e) => toast(e.message, 'error')), 250);
  });
  categoryFilter.addEventListener('change', () => loadProducts().catch((e) => toast(e.message, 'error')));

  // === Add product ===
  document.getElementById('save-product').addEventListener('click', async () => {
    try {
      await api.post('/api/products', {
        name: document.getElementById('product-name').value,
        category: document.getElementById('product-category').value,
        price: document.getElementById('product-price').value,
        stock: document.getElementById('product-stock').value,
      });
      document.getElementById('add-product-form').reset();
      modal('addProductModal').hide();
      toast('Product added');
      await refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  // === Edit product ===
  document.getElementById('update-product').addEventListener('click', async () => {
    const id = document.getElementById('edit-product-id').value;
    try {
      await api.put(`/api/products/${id}`, {
        name: document.getElementById('edit-product-name').value,
        category: document.getElementById('edit-product-category').value,
        price: document.getElementById('edit-product-price').value,
        stock: document.getElementById('edit-product-stock').value,
      });
      modal('editProductModal').hide();
      toast('Product updated');
      await refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  // === Stock in / stock out ===
  document.getElementById('save-stock').addEventListener('click', async () => {
    const id = document.getElementById('stock-product-id').value;
    const type = document.getElementById('stock-type').value;
    try {
      const { product } = await api.post(`/api/products/${id}/stock`, {
        type,
        quantity: document.getElementById('stock-quantity').value,
        note: document.getElementById('stock-note').value,
      });
      modal('stockModal').hide();
      toast(`${product.name}: stock is now ${product.stock}`);
      if (product.stock <= lowStockThreshold) toast(`${product.name} is running low`, 'warning');
      await refresh();
    } catch (e) {
      toast(e.message, 'error');
    }
  });

  // === Row buttons ===
  tableBody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const product = products.find((p) => p.id === Number(btn.dataset.id));
    if (!product) return;

    if (btn.dataset.action === 'edit') {
      document.getElementById('edit-product-id').value = product.id;
      document.getElementById('edit-product-name').value = product.name;
      document.getElementById('edit-product-category').value = product.category;
      document.getElementById('edit-product-price').value = product.price;
      document.getElementById('edit-product-stock').value = product.stock;
      modal('editProductModal').show();
    }

    if (btn.dataset.action === 'in' || btn.dataset.action === 'out') {
      const isIn = btn.dataset.action === 'in';
      document.getElementById('stock-form').reset();
      document.getElementById('stock-product-id').value = product.id;
      document.getElementById('stock-type').value = btn.dataset.action;
      document.getElementById('stock-modal-title').textContent = isIn ? 'Stock In (restock)' : 'Stock Out (sale)';
      document.getElementById('stock-product-name').textContent = product.name;
      document.getElementById('stock-current').textContent = product.stock;
      modal('stockModal').show();
    }

    if (btn.dataset.action === 'delete') {
      if (!confirm(`Delete "${product.name}"?`)) return;
      try {
        await api.del(`/api/products/${product.id}`);
        toast('Product deleted');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    }
  });

  // === Initial load ===
  try {
    await refresh();
  } catch (e) {
    toast(e.message, 'error');
  }
  checkHealth();
});
