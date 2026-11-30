// Domain class MenuItem and its state machine (UC-14, report 2.2.6):
//
//   [*] --addMenuItem [valid]--> Draft
//   Draft --publishMenuItem [brand has an active hub]--> Active
//   Draft --discardMenuItem [never ordered]--> [*]
//   Active --archiveMenuItem--> Archived
//   Archived --restoreMenuItem [brand Active]--> Active
//   updateMenuItem is allowed in Draft and Active and does not change the state.
//
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const DomainError = require('../DomainError');
const HubItemAvailability = require('./HubItemAvailability');

const Status = Object.freeze({ DRAFT: 'Draft', ACTIVE: 'Active', ARCHIVED: 'Archived' });
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;
const PRICE_MAX = 9999999999; // DECIMAL(12,2)

// Exception 3a: required fields and a price greater than 0.
function validate(name, description, price) {
  const cleanName = String(name ?? '').trim();
  const cleanDescription = String(description ?? '').trim();
  const priceText = String(price ?? '').replace(/[\s,]/g, ''); // allow "75,000"

  if (!cleanName) throw DomainError.invalid('name is required');
  if (cleanName.length > NAME_MAX) throw DomainError.invalid(`name must be at most ${NAME_MAX} characters`);
  if (!cleanDescription) throw DomainError.invalid('description is required');
  if (cleanDescription.length > DESCRIPTION_MAX) {
    throw DomainError.invalid(`description must be at most ${DESCRIPTION_MAX} characters`);
  }
  if (priceText === '') throw DomainError.invalid('price is required');
  const cleanPrice = Number(priceText);
  if (!Number.isFinite(cleanPrice)) throw DomainError.invalid('price must be a number');
  if (cleanPrice <= 0) throw DomainError.invalid('price must be greater than 0');
  if (cleanPrice > PRICE_MAX) throw DomainError.invalid('price is too large');

  return { name: cleanName, description: cleanDescription, price: cleanPrice };
}

class MenuItem {
  constructor({ itemId = null, brandId, name, description, price, status = Status.DRAFT, availability = [] }) {
    this.itemId = itemId;
    this.brandId = brandId;
    this.name = name;
    this.description = description;
    this.price = price;
    this.status = status;
    this.availability = availability; // HubItemAvailability[]
  }

  // addMenuItem: a new item always starts as Draft.
  static create(brandId, name, description, price) {
    return new MenuItem({ brandId, ...validate(name, description, price), status: Status.DRAFT });
  }

  // publishMenuItem: Draft -> Active, one availability row per active hub of the brand.
  publish(hubs) {
    if (this.status !== Status.DRAFT) {
      throw DomainError.conflict(`only a Draft item can be published (this item is ${this.status})`);
    }
    const activeHubs = hubs.filter((hub) => hub.isActive());
    if (activeHubs.length === 0) {
      throw DomainError.conflict('no active hub cooks this brand, so the item cannot be published'); // exception 5a
    }
    this.status = Status.ACTIVE;
    this.availability = activeHubs.map(
      (hub) => new HubItemAvailability({ hubId: hub.hubId, itemId: this.itemId, isAvailable: true, hubName: hub.name }),
    );
    return this.availability;
  }

  // updateMenuItem: Draft or Active only. A new price affects new orders only,
  // because each OrderLine keeps its own unitPrice.
  update(name, description, price) {
    if (this.status === Status.ARCHIVED) {
      throw DomainError.conflict('an archived item cannot be edited; restore it first');
    }
    Object.assign(this, validate(name, description, price));
  }

  // archiveMenuItem: Active -> Archived. Availability rows and old orders are kept (A-07).
  archive() {
    if (this.status !== Status.ACTIVE) {
      throw DomainError.conflict(`only an Active item can be archived (this item is ${this.status})`);
    }
    this.status = Status.ARCHIVED;
  }

  // restoreMenuItem: Archived -> Active. The controller checks the guard [brand Active] first.
  restore() {
    if (this.status !== Status.ARCHIVED) {
      throw DomainError.conflict(`only an Archived item can be restored (this item is ${this.status})`);
    }
    this.status = Status.ACTIVE;
  }

  // discardMenuItem is allowed for a Draft item only; the controller also asks
  // MenuItemDAO.isReferencedByOrders() before deleting.
  canDiscard() {
    return this.status === Status.DRAFT;
  }
}

MenuItem.Status = Status;
MenuItem.validate = validate;
module.exports = MenuItem;
