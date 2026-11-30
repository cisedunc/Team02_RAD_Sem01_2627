// Read-only queries that several use cases share (UC-03 needs the menu of a hub
// and the kitchen workload). Kept here so nobody writes the same SQL twice.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const DomainError = require('../../domain/DomainError');
const hubDAO = require('../../dataaccess/HubDAO');
const menuItemDAO = require('../../dataaccess/MenuItemDAO');

class CatalogService {
  // What a customer can order at a hub right now: item Active, brand Active,
  // hub Active and the item not sold out there (view v_orderable_menu).
  async getOrderableMenu(hubId) {
    const id = Number(hubId);
    if (!Number.isInteger(id) || id <= 0) throw DomainError.invalid('hubId must be a positive whole number');
    const hub = await hubDAO.findByID(id);
    if (!hub) throw DomainError.notFound('hub not found');
    return { hub, items: await menuItemDAO.findOrderableAtHub(id) };
  }

  async getHubWorkload() {
    return hubDAO.findWorkload();
  }
}

module.exports = new CatalogService();
