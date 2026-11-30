// MenuController (package management.control): the use-case controller for
// UC-14 Manage brands and menu items. One public method per system operation
// in the UC-14 SSD / final design class diagram (report 3.6).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const { withTransaction } = require('../../config/db');
const DomainError = require('../../domain/DomainError');
const MenuItem = require('../../domain/hubs_menus/MenuItem');
const brandDAO = require('../../dataaccess/BrandDAO');
const menuItemDAO = require('../../dataaccess/MenuItemDAO');

const isDuplicateName = (err) => err && err.code === 'ER_DUP_ENTRY';

// Loads a brand and checks the UC-14 pre-condition (brand exists and is Active).
async function loadActiveBrand(brandId, db) {
  const brand = await brandDAO.findByID(brandId, db);
  if (!brand || !brand.isActive()) throw DomainError.notFound('brand not found or not active');
  return brand;
}

async function loadItem(itemId, db, options) {
  const item = await menuItemDAO.findByID(itemId, db, options);
  if (!item) throw DomainError.notFound('menu item not found');
  return item;
}

class MenuController {
  // Step 1: list the brands the admin can manage.
  async openMenuManagement() {
    return brandDAO.findActive();
  }

  // Step 2: show one brand with its hubs and items.
  async selectBrand(brandId) {
    return loadActiveBrand(brandId);
  }

  // Steps 3-4: create a Draft item. Exceptions 3a (invalid input) and 3b (duplicate name).
  async addMenuItem(brandId, name, description, price) {
    return withTransaction(async (conn) => {
      const brand = await loadActiveBrand(brandId, conn);
      const item = MenuItem.create(brand.brandId, name, description, price);
      brand.addItem(item);
      try {
        return await menuItemDAO.save(item, conn);
      } catch (err) {
        if (isDuplicateName(err)) throw DomainError.conflict('name already used in this brand');
        throw err;
      }
    });
  }

  // Used by the edit screen and to find which brand page to go back to.
  async getMenuItem(itemId) {
    return loadItem(itemId);
  }

  // Step 5: Draft -> Active and one availability row per active hub (exception 5a).
  // Returns the item and the hubs it is now on (the DCD's List<Hub>).
  async publishMenuItem(itemId) {
    return withTransaction(async (conn) => {
      const item = await loadItem(itemId, conn, { forUpdate: true });
      const brand = await loadActiveBrand(item.brandId, conn);
      const rows = item.publish(brand.getActiveHubs());
      await menuItemDAO.save(item, conn);
      await menuItemDAO.saveAvailability(rows, conn);
      return { item, hubs: brand.getActiveHubs() };
    });
  }

  // Alternative flow: edit name, description or price (Draft or Active).
  async updateMenuItem(itemId, name, description, price) {
    return withTransaction(async (conn) => {
      const item = await loadItem(itemId, conn, { forUpdate: true });
      const brand = await loadActiveBrand(item.brandId, conn);
      item.update(name, description, price);
      if (brand.hasItemNamed(item.name, item.itemId)) throw DomainError.conflict('name already used in this brand');
      try {
        await menuItemDAO.save(item, conn);
      } catch (err) {
        if (isDuplicateName(err)) throw DomainError.conflict('name already used in this brand');
        throw err;
      }
      return item;
    });
  }

  // Alternative flow: Active -> Archived. Nothing is deleted (A-07).
  async archiveMenuItem(itemId) {
    return withTransaction(async (conn) => {
      const item = await loadItem(itemId, conn, { forUpdate: true });
      item.archive();
      await menuItemDAO.save(item, conn);
      return item;
    });
  }

  // Alternative flow: Archived -> Active, guard [brand Active].
  async restoreMenuItem(itemId) {
    return withTransaction(async (conn) => {
      const item = await loadItem(itemId, conn, { forUpdate: true });
      const brand = await brandDAO.findByID(item.brandId, conn, { withItems: false });
      if (!brand || !brand.isActive()) {
        throw DomainError.conflict('the brand is not active, so the item cannot be restored');
      }
      item.restore();
      await menuItemDAO.save(item, conn);
      return item;
    });
  }

  // Alternative flow: delete a Draft item that no order refers to.
  async discardMenuItem(itemId) {
    return withTransaction(async (conn) => {
      const item = await loadItem(itemId, conn, { forUpdate: true });
      if (!item.canDiscard() || (await menuItemDAO.isReferencedByOrders(item.itemId, conn))) {
        throw DomainError.conflict('only a Draft item that was never ordered can be discarded; archive it instead');
      }
      const brand = await brandDAO.findByID(item.brandId, conn);
      if (brand) brand.removeItem(item);
      await menuItemDAO.delete(item, conn);
      return item;
    });
  }
}

module.exports = new MenuController();
