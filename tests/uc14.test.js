// Automated UC-14 test cases T14-01 to T14-16 (report 5.1, workbook "Test Cases").
// Each test starts from the sample data in db/03_sample_data.sql.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, q, itemNamed } = require('./helpers/setup');

const PHO_SAI_GON = 1;
const BANH_MI_BOX = 2;
const GREEN_BOWL = 3;
const COM_TAM_CORNER = 4; // archived brand

const addItem = (brandId, fields) =>
  request(app).post(`/admin/menu/brands/${brandId}/items`).type('form').send(fields);
const act = (itemId, action) => request(app).post(`/admin/menu/items/${itemId}/${action}`);
const menuAt = async (hubId) => (await request(app).get(`/api/menu?hubId=${hubId}`).expect(200)).body.items;
const namesOnMenu = async (hubId) => (await menuAt(hubId)).map((i) => i.name);
const hubsOf = async (itemId) =>
  (await q('SELECT hub_id FROM hub_item_availability WHERE item_id = ? ORDER BY hub_id', [itemId])).map((r) => r.hub_id);
const countItems = async (brandId) => (await q('SELECT COUNT(*) AS n FROM menu_item WHERE brand_id = ?', [brandId]))[0].n;

const phoTom = { name: 'Pho tom', description: 'Shrimp pho with fresh herbs', price: '75,000' };
const papaya = { name: 'Papaya salad', description: 'Green papaya, herbs and peanuts', price: '59000' };

describe('UC-14 Manage brands and menu items', () => {
  test('T14-01 a new item is saved as Draft and is not on any customer menu', async () => {
    const res = await addItem(PHO_SAI_GON, phoTom).expect(303);
    assert.match(res.headers.location, /^\/admin\/menu\/brands\/1\?done=added/);

    const item = await itemNamed(PHO_SAI_GON, 'Pho tom');
    assert.equal(item.status, 'Draft');
    assert.equal(Number(item.price), 75000);
    assert.ok(!(await namesOnMenu(1)).includes('Pho tom'));
    assert.ok(!(await namesOnMenu(2)).includes('Pho tom'));
  });

  test('T14-02 publishing makes it Active at every active hub of the brand', async () => {
    await addItem(PHO_SAI_GON, phoTom).expect(303);
    const { item_id: itemId } = await itemNamed(PHO_SAI_GON, 'Pho tom');

    await act(itemId, 'publish').expect(303);

    assert.equal((await itemNamed(PHO_SAI_GON, 'Pho tom')).status, 'Active');
    assert.deepEqual(await hubsOf(itemId), [1, 2]);
    assert.ok((await namesOnMenu(1)).includes('Pho tom'));
    assert.ok((await namesOnMenu(2)).includes('Pho tom'));
  });

  test('T14-03 no availability row is created for an inactive hub', async () => {
    await addItem(GREEN_BOWL, papaya).expect(303);
    const { item_id: itemId } = await itemNamed(GREEN_BOWL, 'Papaya salad');

    await act(itemId, 'publish').expect(303);

    assert.equal((await itemNamed(GREEN_BOWL, 'Papaya salad')).status, 'Active');
    assert.deepEqual(await hubsOf(itemId), [2]); // Hub Thu Duc (3) is Inactive
  });

  test('T14-04 publish is refused when no active hub cooks the brand (exception 5a)', async () => {
    await q("UPDATE hub SET status = 'Inactive' WHERE hub_id = 2"); // setup
    await addItem(GREEN_BOWL, papaya).expect(303);
    const { item_id: itemId } = await itemNamed(GREEN_BOWL, 'Papaya salad');

    const res = await act(itemId, 'publish').expect(409);

    assert.match(res.text, /no active hub cooks this brand/);
    assert.equal((await itemNamed(GREEN_BOWL, 'Papaya salad')).status, 'Draft');
    assert.deepEqual(await hubsOf(itemId), []);
  });

  test('T14-05 price must be greater than 0 (exception 3a)', async () => {
    const res = await addItem(PHO_SAI_GON, { name: 'Pho free', description: 'Free pho', price: '0' }).expect(400);
    assert.match(res.text, /price must be greater than 0/);
    assert.equal(await countItems(PHO_SAI_GON), 3);
  });

  test('T14-06 name is required (exception 3a)', async () => {
    const res = await addItem(PHO_SAI_GON, { name: '   ', description: 'No name', price: '50000' }).expect(400);
    assert.match(res.text, /name is required/);
    assert.equal(await countItems(PHO_SAI_GON), 3);
  });

  test('T14-07 name already used in the brand (exception 3b)', async () => {
    const res = await addItem(PHO_SAI_GON, { name: 'Pho ga', description: 'Again', price: '50000' }).expect(409);
    assert.match(res.text, /name already used in this brand/);
    // same name with different case and spaces is also refused
    await addItem(PHO_SAI_GON, { name: '  pho GA ', description: 'Again', price: '50000' }).expect(409);
    assert.equal(await countItems(PHO_SAI_GON), 3);
  });

  test('T14-08 the name only has to be unique inside its brand', async () => {
    await addItem(BANH_MI_BOX, { name: 'Pho ga', description: 'Chicken pho banh mi', price: '50000' }).expect(303);
    assert.equal((await itemNamed(BANH_MI_BOX, 'Pho ga')).status, 'Draft');
  });

  test('T14-09 an archived brand is not listed and cannot get new items', async () => {
    const list = await request(app).get('/admin/menu').expect(200);
    assert.match(list.text, /Pho Sai Gon/);
    assert.doesNotMatch(list.text, /Com Tam Corner/);

    await request(app).get(`/admin/menu/brands/${COM_TAM_CORNER}`).expect(404);
    await addItem(COM_TAM_CORNER, { name: 'Com tam bi', description: 'Shredded pork', price: '50000' }).expect(404);
    assert.equal(await countItems(COM_TAM_CORNER), 1);
  });

  test('T14-10 a price change does not touch existing orders', async () => {
    await request(app).post('/admin/menu/items/1/update').type('form')
      .send({ name: 'Pho bo tai', description: 'Rare beef pho', price: '70000' }).expect(303);

    const onMenu = (await menuAt(1)).find((i) => i.itemId === 1);
    assert.equal(onMenu.price, 70000);
    const lines = await q('SELECT order_id, unit_price FROM order_line WHERE item_id = 1 AND order_id IN (1, 8) ORDER BY order_id');
    assert.deepEqual(lines.map((l) => [l.order_id, Number(l.unit_price)]), [[1, 65000], [8, 60000]]);
  });

  test('T14-11 archive: Active to Archived, hidden from customers, orders keep it', async () => {
    await act(4, 'archive').expect(303); // Banh mi thit

    assert.equal((await q('SELECT status FROM menu_item WHERE item_id = 4'))[0].status, 'Archived');
    assert.ok(!(await namesOnMenu(1)).includes('Banh mi thit'));
    assert.deepEqual(await hubsOf(4), [1]); // availability row kept
    const orders = await q('SELECT order_id FROM order_line WHERE item_id = 4 ORDER BY order_id');
    assert.deepEqual(orders.map((o) => o.order_id), [1, 6]);
  });

  test('T14-12 restore: Archived to Active when the brand is Active', async () => {
    await act(6, 'restore').expect(303); // Banh mi xiu mai

    assert.equal((await q('SELECT status FROM menu_item WHERE item_id = 6'))[0].status, 'Active');
    assert.ok((await namesOnMenu(1)).includes('Banh mi xiu mai'));
  });

  test('T14-13 restore is refused when the brand is not Active', async () => {
    await act(9, 'archive').expect(303); // Com tam suon, brand Com Tam Corner is Archived

    const res = await act(9, 'restore').expect(409);

    assert.match(res.text, /brand is not active/);
    assert.equal((await q('SELECT status FROM menu_item WHERE item_id = 9'))[0].status, 'Archived');
  });

  test('T14-14 an archived brand hides its items from customers', async () => {
    const [item] = await q('SELECT m.status, a.is_available FROM menu_item m JOIN hub_item_availability a ON a.item_id = m.item_id WHERE m.item_id = 9 AND a.hub_id = 1');
    assert.equal(item.status, 'Active');
    assert.equal(item.is_available, 1);
    assert.ok(!(await namesOnMenu(1)).includes('Com tam suon'));
  });

  test('T14-15 a Draft item that was never ordered can be discarded', async () => {
    await act(3, 'discard').expect(303); // Pho dac biet

    assert.equal((await q('SELECT * FROM menu_item WHERE item_id = 3')).length, 0);
    const page = await request(app).get(`/admin/menu/brands/${PHO_SAI_GON}`).expect(200);
    assert.doesNotMatch(page.text, /Pho dac biet/);
  });

  test('T14-16 an ordered item cannot be deleted (A-07)', async () => {
    const page = await request(app).get(`/admin/menu/brands/${BANH_MI_BOX}`).expect(200);
    assert.ok(!page.text.includes('/admin/menu/items/6/discard'), 'Discard is not offered');

    await act(6, 'discard').expect(409);

    assert.equal((await q('SELECT * FROM menu_item WHERE item_id = 6')).length, 1);
    const lines = await q('SELECT item_id, quantity, unit_price FROM order_line WHERE order_id = 2 ORDER BY item_id');
    assert.deepEqual(lines.map((l) => [l.item_id, l.quantity, Number(l.unit_price)]), [[5, 1, 30000], [6, 2, 38000]]);
  });
});

describe('UC-14 state machine guards (extra checks)', () => {
  test('an Active item cannot be published again', async () => {
    const res = await act(1, 'publish').expect(409);
    assert.match(res.text, /only a Draft item can be published/);
  });

  test('a Draft item cannot be archived', async () => {
    await act(3, 'archive').expect(409);
    assert.equal((await q('SELECT status FROM menu_item WHERE item_id = 3'))[0].status, 'Draft');
  });

  test('an Archived item cannot be edited', async () => {
    await request(app).post('/admin/menu/items/6/update').type('form')
      .send({ name: 'Banh mi xiu mai', description: 'Meatball banh mi', price: '40000' }).expect(409);
    assert.equal(Number((await q('SELECT price FROM menu_item WHERE item_id = 6'))[0].price), 38000);
  });

  test('renaming to another item\'s name in the same brand is refused', async () => {
    await request(app).post('/admin/menu/items/2/update').type('form')
      .send({ name: 'Pho bo tai', description: 'Chicken pho', price: '60000' }).expect(409);
    assert.equal((await q('SELECT name FROM menu_item WHERE item_id = 2'))[0].name, 'Pho ga');
  });

  test('an Active item cannot be discarded', async () => {
    await act(1, 'discard').expect(409);
  });

  test('an unknown item or a non-numeric ID gives 404', async () => {
    await act(999, 'publish').expect(404);
    await act('abc', 'archive').expect(404);
  });
});
