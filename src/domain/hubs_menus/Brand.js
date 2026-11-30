// Domain class Brand: a virtual restaurant brand cooked by one or more hubs.
// Brand 1 <>-- 0..* MenuItem (composition): an item never moves to another brand.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const DomainError = require('../DomainError');

class Brand {
  constructor({ brandId, name, cuisineType, status, items = [], hubs = [] }) {
    this.brandId = brandId;
    this.name = name;
    this.cuisineType = cuisineType;
    this.status = status; // 'Active' | 'Archived'
    this.items = items;   // MenuItem[]
    this.hubs = hubs;     // Hub[] that cook for this brand
  }

  isActive() {
    return this.status === 'Active';
  }

  // Exception 3b: the name must be unique inside the brand (not across brands).
  // Matching ignores case and surrounding spaces, like the database collation.
  hasItemNamed(name, exceptItemId = null) {
    const wanted = String(name).trim().toLowerCase();
    return this.items.some((item) =>
      (exceptItemId == null || item.itemId !== exceptItemId) && item.name.trim().toLowerCase() === wanted);
  }

  addItem(item) {
    if (!this.isActive()) throw DomainError.conflict('items can only be added to an active brand');
    if (this.hasItemNamed(item.name)) throw DomainError.conflict('name already used in this brand');
    item.brandId = this.brandId;
    this.items.push(item);
  }

  removeItem(item) {
    this.items = this.items.filter((existing) => existing.itemId !== item.itemId);
  }

  getActiveHubs() {
    return this.hubs.filter((hub) => hub.isActive());
  }

  archive() {
    this.status = 'Archived';
  }
}

module.exports = Brand;
