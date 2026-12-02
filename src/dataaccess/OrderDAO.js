// Data access for orders (package dataaccess). UC-16 needs one read-only query;
// the owners of UC-03, UC-04, UC-08 and UC-10 add their order methods to this class.
// Author: 522K0041. AI-assisted draft (Claude, 2026-12-03), see the AI Usage Log.
const { pool } = require('../config/db');
const { OrderStatus } = require('../domain/orders/OrderStatus');

const placeholders = (list) => list.map(() => '?').join(', ');

class OrderDAO {
  // sumDeliveredLines(from, to, hubIDs, brandIDs): gross item sales (quantity x unitPrice)
  // of Delivered orders placed from `from` up to and including `to`, by hub, brand and item.
  // Before delivery fee and voucher discount (A-12). Same SQL as db/04_use_case_queries.sql.
  // No customer columns are selected (A-09). Empty hubIDs / brandIDs = all.
  async sumDeliveredLines(from, to, hubIDs = [], brandIDs = [], db = pool) {
    const params = [OrderStatus.DELIVERED, from, to];
    let filters = '';
    if (hubIDs.length) {
      filters += ` AND o.hub_id IN (${placeholders(hubIDs)})`;
      params.push(...hubIDs);
    }
    if (brandIDs.length) {
      filters += ` AND b.brand_id IN (${placeholders(brandIDs)})`;
      params.push(...brandIDs);
    }
    const [rows] = await db.execute(
      `SELECT h.name AS hubName, b.name AS brandName, m.name AS itemName, m.status AS itemStatus,
              SUM(ol.quantity) AS quantity, SUM(ol.line_total) AS revenue
         FROM orders o
         JOIN order_line ol ON ol.order_id = o.order_id
         JOIN menu_item  m  ON m.item_id   = ol.item_id
         JOIN brand      b  ON b.brand_id  = m.brand_id
         JOIN hub        h  ON h.hub_id    = o.hub_id
        WHERE o.status = ?
          AND o.placed_at >= ?
          AND o.placed_at <  DATE_ADD(?, INTERVAL 1 DAY)${filters}
        GROUP BY h.hub_id, h.name, b.brand_id, b.name, m.item_id, m.name, m.status
        ORDER BY h.name, b.name, revenue DESC, m.name`,
      params,
    );
    return rows.map((row) => ({ ...row, quantity: Number(row.quantity), revenue: Number(row.revenue) }));
  }
}

module.exports = new OrderDAO();
