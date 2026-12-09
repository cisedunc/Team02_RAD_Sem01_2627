// Transactional persistence for UC-10: assign, pick up, deliver or fail.
// Author: 522K0015 (Trần Huy Tiến). AI-assisted implementation; reviewed against db/02_create_tables.sql.
const { pool, withTransaction } = require('../config/db');
const DomainError = require('../domain/DomainError');
const Delivery = require('../domain/delivery/Delivery');
const { OrderStatus } = require('../domain/orders/OrderStatus');
const paymentDAO = require('./PaymentDAO');

const positiveId = (v, label) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw DomainError.invalid(`${label} must be a positive integer`);
  return n;
};

class DeliveryDAO {
  async findByShipper(shipperId, db = pool) {
    const id = positiveId(shipperId, 'shipperId');
    const [rows] = await db.execute(
      `SELECT d.delivery_id AS deliveryId, d.order_id AS orderId, d.shipper_id AS shipperId,
              d.distance_km AS distanceKm, d.assigned_at AS assignedAt, d.picked_up_at AS pickedUpAt,
              d.delivered_at AS deliveredAt, d.status, d.failure_reason AS failureReason, o.status AS orderStatus
         FROM delivery d JOIN orders o ON o.order_id = d.order_id
        WHERE d.shipper_id = ? ORDER BY d.assigned_at DESC, d.delivery_id DESC`, [id]);
    return rows;
  }

  async assign({ orderId, shipperId, distanceKm }) {
    const oid = positiveId(orderId, 'orderId');
    const sid = positiveId(shipperId, 'shipperId');
    const distance = Number(distanceKm);
    if (!Number.isFinite(distance) || distance < 0) throw DomainError.invalid('distanceKm must be a non-negative number');

    return withTransaction(async (conn) => {
      const [[order]] = await conn.execute(
        `SELECT o.order_id, o.status, h.max_delivery_km
           FROM orders o JOIN hub h ON h.hub_id = o.hub_id
          WHERE o.order_id = ? FOR UPDATE`, [oid]);
      if (!order) throw DomainError.notFound(`order ${oid} was not found`);
      if (order.status !== OrderStatus.READY) throw DomainError.conflict('only a Ready order can be assigned for delivery');
      if (distance > Number(order.max_delivery_km)) throw DomainError.invalid(`delivery distance exceeds the hub limit of ${Number(order.max_delivery_km)} km`);

      const [[shipper]] = await conn.execute('SELECT shipper_id, status FROM shipper WHERE shipper_id = ? FOR UPDATE', [sid]);
      if (!shipper) throw DomainError.notFound(`shipper ${sid} was not found`);
      if (shipper.status !== 'Available') throw DomainError.conflict('shipper is not Available');

      const [result] = await conn.execute(
        `INSERT INTO delivery (order_id, shipper_id, distance_km, status)
         VALUES (?, ?, ?, 'Assigned')`, [oid, sid, distance]);
      await conn.execute("UPDATE shipper SET status = 'OnDelivery' WHERE shipper_id = ?", [sid]);
      return this.findById(result.insertId, conn);
    });
  }

  async findById(deliveryId, db = pool) {
    const id = positiveId(deliveryId, 'deliveryId');
    const [rows] = await db.execute(
      `SELECT delivery_id AS deliveryId, order_id AS orderId, shipper_id AS shipperId,
              distance_km AS distanceKm, assigned_at AS assignedAt, picked_up_at AS pickedUpAt,
              delivered_at AS deliveredAt, status, failure_reason AS failureReason
         FROM delivery WHERE delivery_id = ?`, [id]);
    return rows[0] || null;
  }

  async _lockedDelivery(deliveryId, conn) {
    const [[row]] = await conn.execute(
      `SELECT d.*, o.status AS order_status
         FROM delivery d JOIN orders o ON o.order_id = d.order_id
        WHERE d.delivery_id = ? FOR UPDATE`, [positiveId(deliveryId, 'deliveryId')]);
    if (!row) throw DomainError.notFound(`delivery ${deliveryId} was not found`);
    return row;
  }

  async _assertOwner(row, shipperId) {
    if (row.shipper_id !== positiveId(shipperId, 'shipperId')) throw DomainError.conflict('delivery is assigned to a different shipper');
  }

  async pickup(deliveryId, shipperId) {
    return withTransaction(async (conn) => {
      const row = await this._lockedDelivery(deliveryId, conn);
      await this._assertOwner(row, shipperId);
      const delivery = new Delivery({ deliveryId: row.delivery_id, orderId: row.order_id, shipperId: row.shipper_id, distanceKm: row.distance_km, status: row.status, failureReason: row.failure_reason });
      delivery.transitionTo(Delivery.Status.PICKED_UP);
      if (row.order_status !== OrderStatus.READY) throw DomainError.conflict('order must be Ready before pickup');
      await conn.execute("UPDATE delivery SET status = 'PickedUp', picked_up_at = NOW() WHERE delivery_id = ?", [row.delivery_id]);
      await conn.execute("UPDATE orders SET status = 'PickedUp' WHERE order_id = ?", [row.order_id]);
      return this.findById(row.delivery_id, conn);
    });
  }

  async complete(deliveryId, shipperId) {
    return withTransaction(async (conn) => {
      const row = await this._lockedDelivery(deliveryId, conn);
      await this._assertOwner(row, shipperId);
      const delivery = new Delivery({ deliveryId: row.delivery_id, orderId: row.order_id, shipperId: row.shipper_id, distanceKm: row.distance_km, status: row.status, failureReason: row.failure_reason });
      delivery.transitionTo(Delivery.Status.DELIVERED);
      if (row.order_status !== OrderStatus.PICKED_UP) throw DomainError.conflict('order must be PickedUp before delivery completion');
      const payment = await paymentDAO.collectForDelivery(row.order_id, row.shipper_id, conn);
      await conn.execute("UPDATE delivery SET status = 'Delivered', delivered_at = NOW() WHERE delivery_id = ?", [row.delivery_id]);
      await conn.execute("UPDATE orders SET status = 'Delivered' WHERE order_id = ?", [row.order_id]);
      await conn.execute("UPDATE shipper SET status = 'Available' WHERE shipper_id = ?", [row.shipper_id]);
      return { ...(await this.findById(row.delivery_id, conn)), payment };
    });
  }

  async fail(deliveryId, shipperId, reason) {
    const cleanReason = String(reason ?? '').trim();
    if (!cleanReason) throw DomainError.invalid('a failure reason is required');
    if (cleanReason.length > 255) throw DomainError.invalid('failure reason must be at most 255 characters');
    return withTransaction(async (conn) => {
      const row = await this._lockedDelivery(deliveryId, conn);
      await this._assertOwner(row, shipperId);
      const delivery = new Delivery({ deliveryId: row.delivery_id, orderId: row.order_id, shipperId: row.shipper_id, distanceKm: row.distance_km, status: row.status, failureReason: row.failure_reason });
      delivery.transitionTo(Delivery.Status.FAILED, { reason: cleanReason });
      if (row.order_status !== OrderStatus.PICKED_UP) throw DomainError.conflict('order must be PickedUp before delivery can fail');
      await conn.execute("UPDATE delivery SET status = 'Failed', failure_reason = ? WHERE delivery_id = ?", [cleanReason, row.delivery_id]);
      await conn.execute("UPDATE orders SET status = 'Failed' WHERE order_id = ?", [row.order_id]);
      await paymentDAO.cancelPendingCashForOrder(row.order_id, conn);
      await conn.execute("UPDATE shipper SET status = 'Available' WHERE shipper_id = ?", [row.shipper_id]);
      return this.findById(row.delivery_id, conn);
    });
  }
}

module.exports = new DeliveryDAO();
