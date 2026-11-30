// Data access for menu items and their hub availability (package dataaccess).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const { pool } = require('../config/db');
const MenuItem = require('../domain/hubs_menus/MenuItem');
const HubItemAvailability = require('../domain/hubs_menus/HubItemAvailability');

const ITEM_COLUMNS = 'item_id, brand_id, name, description, price, status';

const toItem = (row) => new MenuItem({
  itemId: row.item_id,
  brandId: row.brand_id,
  name: row.name,
  description: row.description,
  price: Number(row.price),
  status: row.status,
});

class MenuItemDAO {
  // forUpdate locks the row until the transaction ends, so two admins cannot
  // publish or archive the same item at the same moment.
  async findByID(itemId, db = pool, { forUpdate = false } = {}) {
    const [rows] = await db.execute(
      `SELECT ${ITEM_COLUMNS} FROM menu_item WHERE item_id = ?${forUpdate ? ' FOR UPDATE' : ''}`,
      [itemId],
    );
    return rows.length ? toItem(rows[0]) : null;
  }

  async findByBrand(brandId, db = pool) {
    const [rows] = await db.execute(
      `SELECT ${ITEM_COLUMNS} FROM menu_item WHERE brand_id = ?
        ORDER BY FIELD(status, 'Draft', 'Active', 'Archived'), name`,
      [brandId],
    );
    const items = rows.map(toItem);
    if (!items.length) return items;

    const [avail] = await db.execute(
      `SELECT a.hub_id, a.item_id, a.is_available, a.updated_at, h.name AS hub_name
         FROM hub_item_availability a
         JOIN hub h ON h.hub_id = a.hub_id
         JOIN menu_item m ON m.item_id = a.item_id
        WHERE m.brand_id = ?
        ORDER BY a.hub_id`,
      [brandId],
    );
    const byItem = new Map(items.map((item) => [item.itemId, item]));
    for (const row of avail) {
      byItem.get(row.item_id)?.availability.push(new HubItemAvailability({
        hubId: row.hub_id, itemId: row.item_id, isAvailable: row.is_available, updatedAt: row.updated_at, hubName: row.hub_name,
      }));
    }
    return items;
  }

  // Insert a new item (returns its new ID) or update an existing one.
  // A duplicate name raises ER_DUP_ENTRY on uq_menu_item_name; the controller turns it into exception 3b.
  async save(item, db = pool) {
    if (item.itemId == null) {
      const [result] = await db.execute(
        'INSERT INTO menu_item (brand_id, name, description, price, status) VALUES (?, ?, ?, ?, ?)',
        [item.brandId, item.name, item.description, item.price, item.status],
      );
      item.itemId = result.insertId;
      return item.itemId;
    }
    await db.execute(
      'UPDATE menu_item SET name = ?, description = ?, price = ?, status = ? WHERE item_id = ?',
      [item.name, item.description, item.price, item.status, item.itemId],
    );
    return item.itemId;
  }

  async saveAvailability(rows, db = pool) {
    for (const row of rows) {
      await db.execute(
        'INSERT INTO hub_item_availability (hub_id, item_id, is_available) VALUES (?, ?, ?)',
        [row.hubId, row.itemId, row.isAvailable],
      );
    }
  }

  async isReferencedByOrders(itemId, db = pool) {
    const [rows] = await db.execute('SELECT 1 FROM order_line WHERE item_id = ? LIMIT 1', [itemId]);
    return rows.length > 0;
  }

  // Only used by discardMenuItem (a Draft item never ordered). Availability rows go
  // with it (ON DELETE CASCADE); order_line has ON DELETE RESTRICT as a second safety net.
  async delete(item, db = pool) {
    await db.execute("DELETE FROM menu_item WHERE item_id = ? AND status = 'Draft'", [item.itemId]);
  }

  // What a customer can order at one hub (v_orderable_menu). Shared with UC-03.
  async findOrderableAtHub(hubId, db = pool) {
    const [rows] = await db.execute(
      `SELECT hub_id AS hubId, brand_id AS brandId, brand_name AS brandName, item_id AS itemId,
              item_name AS name, description, price
         FROM v_orderable_menu WHERE hub_id = ?
        ORDER BY brand_name, item_name`,
      [hubId],
    );
    return rows.map((row) => ({ ...row, price: Number(row.price) }));
  }
}

module.exports = new MenuItemDAO();
