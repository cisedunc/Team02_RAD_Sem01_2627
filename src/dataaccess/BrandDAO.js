// Data access for brands (package dataaccess).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const { pool } = require('../config/db');
const Brand = require('../domain/hubs_menus/Brand');
const hubDAO = require('./HubDAO');
const menuItemDAO = require('./MenuItemDAO');

const toBrand = (row) => new Brand({ brandId: row.brand_id, name: row.name, cuisineType: row.cuisine_type, status: row.status });

class BrandDAO {
  // Brands shown in Menu management (pre-condition of UC-14: the brand is Active),
  // with how many items each one has in every state.
  async findActive(db = pool) {
    const [rows] = await db.execute(
      `SELECT b.brand_id, b.name, b.cuisine_type, b.status,
              SUM(m.status = 'Draft')    AS draft_items,
              SUM(m.status = 'Active')   AS active_items,
              SUM(m.status = 'Archived') AS archived_items
         FROM brand b LEFT JOIN menu_item m ON m.brand_id = b.brand_id
        WHERE b.status = 'Active'
        GROUP BY b.brand_id, b.name, b.cuisine_type, b.status
        ORDER BY b.name`,
    );
    return rows.map((row) => Object.assign(toBrand(row), {
      counts: {
        draft: Number(row.draft_items || 0),
        active: Number(row.active_items || 0),
        archived: Number(row.archived_items || 0),
      },
    }));
  }

  // Every brand, active or not (UC-16 filters: an archived brand still has past sales).
  async findAll(db = pool) {
    const [rows] = await db.execute('SELECT brand_id, name, cuisine_type, status FROM brand ORDER BY name');
    return rows.map(toBrand);
  }

  // One brand with its hubs and all its items (any state). Returns null if not found.
  async findByID(brandId, db = pool, { withItems = true } = {}) {
    const [rows] = await db.execute('SELECT brand_id, name, cuisine_type, status FROM brand WHERE brand_id = ?', [brandId]);
    if (!rows.length) return null;
    const brand = toBrand(rows[0]);
    brand.hubs = await hubDAO.findByBrand(brand.brandId, db);
    if (withItems) brand.items = await menuItemDAO.findByBrand(brand.brandId, db);
    return brand;
  }

  async save(brand, db = pool) {
    await db.execute('UPDATE brand SET name = ?, cuisine_type = ?, status = ? WHERE brand_id = ?',
      [brand.name, brand.cuisineType, brand.status, brand.brandId]);
  }
}

module.exports = new BrandDAO();
