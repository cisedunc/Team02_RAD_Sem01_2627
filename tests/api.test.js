// Shared JSON endpoints used by the other use cases (UC-03 menu and busy-kitchen rule).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { app, q } = require('./helpers/setup');

describe('Shared API', () => {
  test('GET /api/menu lists only what can be ordered at the hub', async () => {
    const res = await request(app).get('/api/menu?hubId=1').expect(200);
    assert.equal(res.body.hub.name, 'Hub District 1');
    assert.deepEqual(res.body.items.map((i) => i.itemId).sort(), [1, 2, 4, 5]);
  });

  test('an item sold out at one hub is still on the other hub\'s menu', async () => {
    const hub2 = (await request(app).get('/api/menu?hubId=2').expect(200)).body.items.map((i) => i.name);
    assert.ok(!hub2.includes('Pho ga')); // sold out at Hub District 7
    const hub1 = (await request(app).get('/api/menu?hubId=1').expect(200)).body.items.map((i) => i.name);
    assert.ok(hub1.includes('Pho ga'));
  });

  test('an inactive hub has an empty menu', async () => {
    const res = await request(app).get('/api/menu?hubId=3').expect(200);
    assert.deepEqual(res.body.items, []);
  });

  test('bad or unknown hubId', async () => {
    await request(app).get('/api/menu').expect(400);
    await request(app).get('/api/menu?hubId=abc').expect(400);
    await request(app).get('/api/menu?hubId=99').expect(404);
  });

  test('GET /api/hubs/workload counts open orders only', async () => {
    const res = await request(app).get('/api/hubs/workload').expect(200);
    const hub1 = res.body.find((h) => h.hubId === 1);
    assert.equal(hub1.openOrders, 2); // order 6 Preparing and order 7 Placed
    await q("UPDATE orders SET status = 'Ready' WHERE order_id = 7");
    const again = await request(app).get('/api/hubs/workload').expect(200);
    assert.equal(again.body.find((h) => h.hubId === 1).openOrders, 2); // Ready is still open
  });

  test('pages that are not built yet still open', async () => {
    for (const path of ['/', '/order', '/order/track', '/kitchen', '/shipper', '/admin/reports']) {
      await request(app).get(path).expect(200);
    }
    await request(app).get('/no-such-page').expect(404);
    await request(app).get('/api/no-such-endpoint').expect(404);
  });
});
