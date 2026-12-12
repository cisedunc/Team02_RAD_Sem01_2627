const state = { token: localStorage.getItem('token'), user: JSON.parse(localStorage.getItem('user') || 'null'), products: [] };
const $ = s => document.querySelector(s);
const money = n => new Intl.NumberFormat('vi-VN', { style:'currency', currency:'VND', maximumFractionDigits:0 }).format(Number(n || 0));
const statusLabel = s => ({
  pending:'Pending', confirmed:'Confirmed', processing:'Processing',
  ready_for_delivery:'Ready for delivery', delivering:'Delivering',
  delivered:'Delivered', cancelled:'Cancelled'
}[s] || s);

function notify(message, error=false) {
  const box = $('#message'); box.textContent = message; box.hidden = false;
  box.classList.toggle('error', error);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function api(url, options={}) {
  const headers = { 'Content-Type':'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const response = await fetch(`/api${url}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Request failed');
  return data;
}
function setSession(data) {
  state.token = data.token; state.user = data.user;
  localStorage.setItem('token', state.token); localStorage.setItem('user', JSON.stringify(state.user));
  showApp();
}
function logout() {
  state.token = null; state.user = null;
  localStorage.removeItem('token'); localStorage.removeItem('user');
  $('#authPanel').hidden = false; $('#appPanel').hidden = true; $('#accountArea').innerHTML = '';
}
function showApp() {
  $('#authPanel').hidden = true; $('#appPanel').hidden = false;
  $('#accountArea').innerHTML = `Hi, ${escapeHtml(state.user?.name || 'Customer')} <button id="logoutBtn" class="secondary">Logout</button>`;
  $('#logoutBtn').onclick = logout;
  loadProducts();
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const f = new FormData(e.target);
    setSession(await api('/auth/login', { method:'POST', body:JSON.stringify(Object.fromEntries(f)) }));
    notify('Logged in successfully');
  } catch(err) { notify(err.message, true); }
});
$('#registerForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const f = new FormData(e.target);
    setSession(await api('/auth/register', { method:'POST', body:JSON.stringify(Object.fromEntries(f)) }));
    notify('Account created successfully');
  } catch(err) { notify(err.message, true); }
});

async function loadProducts() {
  try {
    const data = await api('/products');
    state.products = data.products;
    $('#products').innerHTML = state.products.map(p => `
      <article class="product">
        <h3>${escapeHtml(p.name)}</h3><p>${escapeHtml(p.description || '')}</p>
        <div class="price">${money(p.price)}</div>
        <div class="muted">Available: ${p.stock}</div>
        <label>Quantity <input type="number" min="0" max="99" value="0" data-product="${p.id}" class="qty"></label>
      </article>`).join('');
  } catch(err) { notify(err.message, true); }
}
function selectedItems() {
  return [...document.querySelectorAll('.qty')].map(input => ({
    productId:Number(input.dataset.product), quantity:Number(input.value)
  })).filter(x => x.quantity > 0);
}
function checkoutData() {
  const form = new FormData($('#checkoutForm'));
  return {
    items:selectedItems(),
    deliveryAddress:form.get('deliveryAddress'),
    voucherCode:form.get('voucherCode'),
    paymentMethod:form.get('paymentMethod')
  };
}
function showSummary(s) {
  $('#subtotal').textContent = money(s.subtotal);
  $('#delivery').textContent = money(s.deliveryFee);
  $('#discount').textContent = `-${money(s.discount)}`;
  $('#surcharge').textContent = money(s.surcharge);
  $('#total').textContent = money(s.total);
}
$('#quoteBtn').onclick = async () => {
  try {
    const data = await api('/orders/quote', { method:'POST', body:JSON.stringify(checkoutData()) });
    showSummary(data.summary); notify('Price calculated. Confirm the details before placing your order.');
  } catch(err) { notify(err.message, true); }
};
$('#checkoutForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const payload = checkoutData();
    if (!payload.items.length) throw new Error('Select at least one product');
    const data = await api('/orders', { method:'POST', body:JSON.stringify(payload) });
    notify(`Order created: ${data.order.orderCode}. Total: ${money(data.order.total)}`);
    e.target.reset(); document.querySelectorAll('.qty').forEach(x => x.value = 0);
    showSummary({ subtotal:0, deliveryFee:0, discount:0, surcharge:0, total:0 });
    await loadProducts();
  } catch(err) { notify(err.message, true); }
});

document.querySelectorAll('.tab').forEach(btn => btn.onclick = () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
  btn.classList.add('active');
  const tracking = btn.dataset.tab === 'track';
  $('#placeTab').hidden = tracking; $('#trackTab').hidden = !tracking;
  if (tracking) loadOrders();
});
$('#refreshOrders').onclick = loadOrders;

async function loadOrders() {
  try {
    const data = await api('/orders');
    $('#ordersList').innerHTML = data.orders.length ? data.orders.map(o => `
      <div class="order-card">
        <div><strong>${escapeHtml(o.order_code)}</strong><div class="muted">${new Date(o.created_at).toLocaleString()}</div>
          <span class="status">${statusLabel(o.order_status)}</span></div>
        <div><strong>${money(o.total)}</strong><br><button class="secondary" data-order="${o.id}">View tracking</button></div>
      </div>`).join('') : '<p class="muted">You have no orders yet.</p>';
    document.querySelectorAll('[data-order]').forEach(b => b.onclick = () => loadOrderDetail(b.dataset.order));
  } catch(err) { notify(err.message, true); }
}
async function loadOrderDetail(id) {
  try {
    const { order:o } = await api(`/orders/${id}`);
    $('#orderDetail').innerHTML = `
      <div class="panel">
        <h2>${escapeHtml(o.order_code)} <span class="status">${statusLabel(o.order_status)}</span></h2>
        <div class="detail-grid">
          <p><b>Payment:</b> ${escapeHtml(o.payment_method)} / ${escapeHtml(o.payment_status)}</p>
          <p><b>Address:</b> ${escapeHtml(o.delivery_address)}</p>
          <p><b>Subtotal:</b> ${money(o.subtotal)}</p><p><b>Delivery:</b> ${money(o.delivery_fee)}</p>
          <p><b>Discount:</b> ${money(o.discount_amount)}</p><p><b>Surcharge:</b> ${money(o.surcharge)}</p>
          <p><b>Total:</b> ${money(o.total)}</p>
        </div>
        <h3>Items</h3>
        ${o.items.map(i => `<p>${escapeHtml(i.product_name)} × ${i.quantity} — ${money(i.line_total)}</p>`).join('')}
        <h3>Order progress</h3>
        ${o.order_status === 'cancelled' ? '<p class="status">This order was cancelled.</p>' : ''}
        <ul class="timeline">${o.timeline.map(t => `<li class="${t.completed ? 'done' : ''}">${t.completed ? '✓' : '○'} ${escapeHtml(t.label)}</li>`).join('')}</ul>
      </div>`;
  } catch(err) { notify(err.message, true); }
}

if (state.token && state.user) showApp();
