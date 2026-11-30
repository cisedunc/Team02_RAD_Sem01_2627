// Unit tests for the MenuItem state machine and Brand rules. No database needed.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const MenuItem = require('../src/domain/hubs_menus/MenuItem');
const Brand = require('../src/domain/hubs_menus/Brand');
const Hub = require('../src/domain/hubs_menus/Hub');

const activeHub = new Hub({ hubId: 1, name: 'Hub District 1', status: 'Active' });
const closedHub = new Hub({ hubId: 3, name: 'Hub Thu Duc', status: 'Inactive' });

describe('MenuItem state machine', () => {
  test('create -> Draft, with cleaned input', () => {
    const item = MenuItem.create(1, '  Pho tom ', ' Shrimp pho ', '75,000');
    assert.equal(item.status, 'Draft');
    assert.equal(item.name, 'Pho tom');
    assert.equal(item.price, 75000);
  });

  test('create rejects bad input (exception 3a)', () => {
    assert.throws(() => MenuItem.create(1, '', 'x', 1000), /name is required/);
    assert.throws(() => MenuItem.create(1, 'A', '', 1000), /description is required/);
    assert.throws(() => MenuItem.create(1, 'A', 'x', ''), /price is required/);
    assert.throws(() => MenuItem.create(1, 'A', 'x', 'abc'), /price must be a number/);
    assert.throws(() => MenuItem.create(1, 'A', 'x', -5), /price must be greater than 0/);
    assert.throws(() => MenuItem.create(1, 'A'.repeat(101), 'x', 1000), /at most 100/);
  });

  test('Draft -> Active only with an active hub', () => {
    const item = MenuItem.create(1, 'A', 'x', 1000);
    assert.throws(() => item.publish([closedHub]), /no active hub/);
    assert.equal(item.status, 'Draft');
    const rows = item.publish([activeHub, closedHub]);
    assert.equal(item.status, 'Active');
    assert.deepEqual(rows.map((r) => r.hubId), [1]);
  });

  test('Active -> Archived -> Active', () => {
    const item = new MenuItem({ itemId: 5, brandId: 1, name: 'A', description: 'x', price: 1000, status: 'Active' });
    item.archive();
    assert.equal(item.status, 'Archived');
    assert.throws(() => item.update('B', 'y', 2000), /restore it first/);
    item.restore();
    assert.equal(item.status, 'Active');
  });

  test('wrong-state transitions are refused', () => {
    const draft = MenuItem.create(1, 'A', 'x', 1000);
    assert.throws(() => draft.archive(), /only an Active item/);
    assert.throws(() => draft.restore(), /only an Archived item/);
    draft.publish([activeHub]);
    assert.throws(() => draft.publish([activeHub]), /only a Draft item/);
    assert.equal(draft.canDiscard(), false);
  });
});

describe('Brand rules', () => {
  test('names are unique per brand, ignoring case and spaces', () => {
    const brand = new Brand({ brandId: 1, name: 'Pho Sai Gon', cuisineType: 'Noodles', status: 'Active' });
    brand.addItem(MenuItem.create(1, 'Pho ga', 'x', 1000));
    assert.throws(() => brand.addItem(MenuItem.create(1, ' PHO GA ', 'x', 1000)), /name already used/);
  });

  test('an archived brand takes no new items', () => {
    const brand = new Brand({ brandId: 4, name: 'Com Tam Corner', cuisineType: 'Rice', status: 'Archived' });
    assert.throws(() => brand.addItem(MenuItem.create(4, 'Com tam bi', 'x', 1000)), /active brand/);
  });

  test('getActiveHubs skips inactive hubs', () => {
    const brand = new Brand({ brandId: 3, name: 'Green Bowl', cuisineType: 'Salads', status: 'Active', hubs: [activeHub, closedHub] });
    assert.deepEqual(brand.getActiveHubs().map((h) => h.hubId), [1]);
  });
});
