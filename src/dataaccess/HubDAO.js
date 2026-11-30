// Data access for hubs (package dataaccess). SQL only; no business rules here.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const { pool } = require('../config/db');
const Hub = require('../domain/hubs_menus/Hub');

const toHub = (row) => new Hub({ hubId: row.hub_id, name: row.name, district: row.district, status: row.status });

class HubDAO {
  async findAll(db = pool) {
    const [rows] = await db.execute('SELECT hub_id, name, district, status FROM hub ORDER BY hub_id');
    return rows.map(toHub);
  }

  async findByID(hubId, db = pool) {
    const [rows] = await db.execute('SELECT hub_id, name, district, status FROM hub WHERE hub_id = ?', [hubId]);
    return rows.length ? toHub(rows[0]) : null;
  }

  // Hubs that cook for a brand (Hub 1..* -- 1..* Brand), active or not.
  async findByBrand(brandId, db = pool) {
    const [rows] = await db.execute(
      `SELECT h.hub_id, h.name, h.district, h.status
         FROM hub_brand hb JOIN hub h ON h.hub_id = hb.hub_id
        WHERE hb.brand_id = ?
        ORDER BY h.hub_id`,
      [brandId],
    );
    return rows.map(toHub);
  }

  // Derived kitchen load (busy-kitchen rule, A-05). Shared with UC-03.
  async findWorkload(db = pool) {
    const [rows] = await db.execute(
      `SELECT w.hub_id AS hubId, w.hub_name AS hubName, h.status, w.kitchen_capacity AS kitchenCapacity,
              w.open_orders AS openOrders, w.load_ratio AS loadRatio
         FROM v_hub_workload w JOIN hub h ON h.hub_id = w.hub_id
        ORDER BY w.hub_id`,
    );
    return rows.map((row) => ({ ...row, openOrders: Number(row.openOrders), loadRatio: Number(row.loadRatio) }));
  }
}

module.exports = new HubDAO();
