// Payment persistence used by UC-10 delivery completion/failure.
// Author: 522K0015 (Trần Huy Tiến). AI-assisted implementation; reviewed against db/02_create_tables.sql.
const { pool } = require('../config/db');
const DomainError = require('../domain/DomainError');

class PaymentDAO {
  // A cash-on-delivery payment is collected atomically with successful delivery.
  async collectForDelivery(orderId, shipperId, db = pool) {
    const [cashRows] = await db.execute(
      `SELECT p.payment_id, p.status, p.amount, cp.shipper_id, cp.collected_at
         FROM payment p JOIN cash_payment cp ON cp.payment_id = p.payment_id
        WHERE p.order_id = ? AND p.payment_type = 'Cash'
        ORDER BY p.created_at DESC, p.payment_id DESC LIMIT 1 FOR UPDATE`, [orderId]);
    if (cashRows.length) {
      const cash = cashRows[0];
      if (cash.status === 'Pending') {
        await db.execute("UPDATE payment SET status = 'Paid' WHERE payment_id = ?", [cash.payment_id]);
        await db.execute('UPDATE cash_payment SET shipper_id = ?, collected_at = NOW() WHERE payment_id = ?', [shipperId, cash.payment_id]);
        return { paymentId: cash.payment_id, paymentType: 'Cash', status: 'Paid', amount: Number(cash.amount) };
      }
      if (cash.status === 'Paid' && cash.collected_at) {
        return { paymentId: cash.payment_id, paymentType: 'Cash', status: 'Paid', amount: Number(cash.amount) };
      }
      // A cancelled/failed cash attempt may be followed by a successful online attempt.
      if (!['Cancelled', 'Failed'].includes(cash.status)) {
        throw DomainError.conflict(`cash payment cannot be collected from ${cash.status} status`);
      }
    }

    const [paidRows] = await db.execute(
      "SELECT payment_id, payment_type, status, amount FROM payment WHERE order_id = ? AND status = 'Paid' ORDER BY created_at DESC, payment_id DESC LIMIT 1 FOR UPDATE",
      [orderId]);
    if (!paidRows.length) throw DomainError.conflict('payment must be Paid before delivery can be completed');
    return { paymentId: paidRows[0].payment_id, paymentType: paidRows[0].payment_type, status: 'Paid', amount: Number(paidRows[0].amount) };
  }

  // If a cash-on-delivery attempt is not collected because delivery failed, cancel it.
  async cancelPendingCashForOrder(orderId, db = pool) {
    await db.execute(
      `UPDATE payment p JOIN cash_payment cp ON cp.payment_id = p.payment_id
          SET p.status = 'Cancelled'
        WHERE p.order_id = ? AND p.payment_type = 'Cash' AND p.status = 'Pending'`, [orderId]);
  }
}

module.exports = new PaymentDAO();
