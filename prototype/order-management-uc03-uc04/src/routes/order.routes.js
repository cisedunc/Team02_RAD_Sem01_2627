const router = require('express').Router();
const pool = require('../config/db');
const auth = require('../middleware/auth');

const roundMoney = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const ORDER_STATUSES = ['pending','confirmed','processing','ready_for_delivery','delivering','delivered','cancelled'];

router.use(auth);

// UC-03: validate voucher and return a price estimate. Final price is recalculated during checkout.
router.post('/quote', async (req, res, next) => {
  try {
    const { items, voucherCode, paymentMethod } = req.body;
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ success: false, message: 'Select at least one product' });
    const ids = [...new Set(items.map(x => Number(x.productId)))];
    if (ids.some(id => !Number.isInteger(id) || id <= 0)) return res.status(400).json({ success: false, message: 'Invalid product selection' });

    const [products] = await pool.query(
      `SELECT id, name, price, stock FROM products WHERE active = TRUE AND id IN (${ids.map(() => '?').join(',')})`, ids
    );
    if (products.length !== ids.length) return res.status(400).json({ success: false, message: 'One or more products are unavailable' });

    let subtotal = 0;
    for (const item of items) {
      const qty = Number(item.quantity);
      const p = products.find(x => x.id === Number(item.productId));
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) return res.status(400).json({ success: false, message: 'Quantity must be between 1 and 99' });
      if (qty > p.stock) return res.status(400).json({ success: false, message: `${p.name}: only ${p.stock} item(s) left` });
      subtotal += p.price * qty;
    }
    subtotal = roundMoney(subtotal);
    const deliveryFee = subtotal >= 200000 ? 0 : 15000;
    let discount = 0;
    if (voucherCode) {
      const [vouchers] = await pool.query('SELECT * FROM vouchers WHERE code = ? AND active = TRUE', [voucherCode.trim().toUpperCase()]);
      if (!vouchers.length) return res.status(400).json({ success: false, message: 'Voucher is invalid' });
      const v = vouchers[0];
      if (v.expires_at && new Date(v.expires_at) < new Date()) return res.status(400).json({ success: false, message: 'Voucher has expired' });
      if (v.usage_limit !== null && v.used_count >= v.usage_limit) return res.status(400).json({ success: false, message: 'Voucher usage limit reached' });
      if (subtotal < v.min_order) return res.status(400).json({ success: false, message: `Minimum order for this voucher is ${v.min_order}` });
      discount = v.discount_type === 'percent' ? subtotal * v.discount_value / 100 : v.discount_value;
      if (v.max_discount !== null) discount = Math.min(discount, v.max_discount);
      discount = Math.min(roundMoney(discount), subtotal);
    }
    const surcharge = paymentMethod === 'card' ? roundMoney((subtotal + deliveryFee - discount) * 0.02) : 0;
    res.json({ success: true, summary: { subtotal, deliveryFee, discount, surcharge, total: roundMoney(subtotal + deliveryFee - discount + surcharge) } });
  } catch (err) { next(err); }
});

// UC-03: create order. Stock, voucher usage, order and payment are committed atomically.
router.post('/', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { items, deliveryAddress, voucherCode, paymentMethod } = req.body;
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ success: false, message: 'Select at least one product' });
    if (!deliveryAddress || deliveryAddress.trim().length < 8) return res.status(400).json({ success: false, message: 'Enter a complete delivery address' });
    if (!['cash','card','bank_transfer'].includes(paymentMethod)) return res.status(400).json({ success: false, message: 'Choose a valid payment method' });

    const quantities = new Map();
    for (const item of items) {
      const id = Number(item.productId), qty = Number(item.quantity);
      if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 99) {
        return res.status(400).json({ success: false, message: 'Invalid product or quantity' });
      }
      quantities.set(id, (quantities.get(id) || 0) + qty);
    }
    if ([...quantities.values()].some(q => q > 99)) return res.status(400).json({ success: false, message: 'Maximum quantity per product is 99' });

    await conn.beginTransaction();
    const ids = [...quantities.keys()].sort((a,b) => a-b);
    const [products] = await conn.query(
      `SELECT id, name, price, stock FROM products WHERE active = TRUE AND id IN (${ids.map(() => '?').join(',')}) ORDER BY id FOR UPDATE`, ids
    );
    if (products.length !== ids.length) throw Object.assign(new Error('One or more products are unavailable'), { status: 400 });

    let subtotal = 0;
    const lines = [];
    for (const p of products) {
      const qty = quantities.get(p.id);
      if (p.stock < qty) throw Object.assign(new Error(`${p.name}: insufficient stock`), { status: 409 });
      const lineTotal = roundMoney(p.price * qty);
      subtotal += lineTotal;
      lines.push({ ...p, quantity: qty, lineTotal });
    }
    subtotal = roundMoney(subtotal);
    const deliveryFee = subtotal >= 200000 ? 0 : 15000;
    let discount = 0;
    let normalizedVoucher = null;

    if (voucherCode && voucherCode.trim()) {
      normalizedVoucher = voucherCode.trim().toUpperCase();
      const [vouchers] = await conn.query('SELECT * FROM vouchers WHERE code = ? AND active = TRUE FOR UPDATE', [normalizedVoucher]);
      if (!vouchers.length) throw Object.assign(new Error('Voucher is invalid'), { status: 400 });
      const v = vouchers[0];
      if (v.expires_at && new Date(v.expires_at) < new Date()) throw Object.assign(new Error('Voucher has expired'), { status: 400 });
      if (v.usage_limit !== null && v.used_count >= v.usage_limit) throw Object.assign(new Error('Voucher usage limit reached'), { status: 400 });
      if (subtotal < v.min_order) throw Object.assign(new Error(`Minimum order for voucher is ${v.min_order}`), { status: 400 });
      discount = v.discount_type === 'percent' ? subtotal * v.discount_value / 100 : v.discount_value;
      if (v.max_discount !== null) discount = Math.min(discount, v.max_discount);
      discount = Math.min(roundMoney(discount), subtotal);
      await conn.query('UPDATE vouchers SET used_count = used_count + 1 WHERE id = ?', [v.id]);
    }

    const surcharge = paymentMethod === 'card' ? roundMoney((subtotal + deliveryFee - discount) * 0.02) : 0;
    const total = roundMoney(subtotal + deliveryFee - discount + surcharge);
    const orderCode = `ORD-${Date.now()}-${Math.floor(Math.random()*900+100)}`;
    const paymentStatus = paymentMethod === 'cash' ? 'pending' : 'pending';

    const [orderResult] = await conn.query(
      `INSERT INTO orders
      (order_code,user_id,delivery_address,payment_method,payment_status,order_status,subtotal,delivery_fee,discount_amount,surcharge,total,voucher_code)
      VALUES (?,?,?,?,?,'pending',?,?,?,?,?,?)`,
      [orderCode, req.user.id, deliveryAddress.trim(), paymentMethod, paymentStatus, subtotal, deliveryFee, discount, surcharge, total, normalizedVoucher]
    );
    const orderId = orderResult.insertId;
    for (const line of lines) {
      await conn.query(
        'INSERT INTO order_items (order_id,product_id,product_name,unit_price,quantity,line_total) VALUES (?,?,?,?,?,?)',
        [orderId, line.id, line.name, line.price, line.quantity, line.lineTotal]
      );
      await conn.query('UPDATE products SET stock = stock - ? WHERE id = ?', [line.quantity, line.id]);
    }
    // Demo payment: no real card/bank gateway is connected. Non-cash payments remain pending.
    await conn.query(
      'INSERT INTO payments (order_id,amount,method,status,transaction_reference) VALUES (?,?,?,?,?)',
      [orderId, total, paymentMethod, paymentStatus, null]
    );
    await conn.commit();
    res.status(201).json({ success: true, message: 'Order placed successfully', order: { id: orderId, orderCode, orderStatus: 'pending', paymentStatus, subtotal, deliveryFee, discount, surcharge, total } });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally { conn.release(); }
});

// UC-04: list only the authenticated customer's orders.
router.get('/', async (req, res, next) => {
  try {
    const [orders] = await pool.query(
      `SELECT id, order_code, order_status, payment_status, total, created_at
       FROM orders WHERE user_id = ? ORDER BY created_at DESC`, [req.user.id]
    );
    res.json({ success: true, orders });
  } catch (err) { next(err); }
});

// UC-04: retrieve one order, enforcing ownership.
router.get('/:id', async (req, res, next) => {
  try {
    const [orders] = await pool.query(
      `SELECT id, order_code, delivery_address, payment_method, payment_status, order_status,
       subtotal, delivery_fee, discount_amount, surcharge, total, voucher_code, created_at, updated_at
       FROM orders WHERE id = ? AND user_id = ?`, [req.params.id, req.user.id]
    );
    if (!orders.length) return res.status(404).json({ success: false, message: 'Order not found' });
    const [items] = await pool.query(
      'SELECT product_name, unit_price, quantity, line_total FROM order_items WHERE order_id = ?', [orders[0].id]
    );
    const order = orders[0];
    const timeline = [
      ['pending','Order placed'], ['confirmed','Order confirmed'], ['processing','Preparing order'],
      ['ready_for_delivery','Ready for delivery'], ['delivering','Out for delivery'], ['delivered','Delivered']
    ];
    res.json({ success: true, order: { ...order, items, timeline: timeline.map(([status,label]) => ({ status, label, completed: ORDER_STATUSES.indexOf(order.order_status) >= ORDER_STATUSES.indexOf(status) && order.order_status !== 'cancelled' })) } });
  } catch (err) { next(err); }
});

module.exports = router;
