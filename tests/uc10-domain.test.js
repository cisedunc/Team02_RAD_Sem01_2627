// UC-10 domain tests (no database required).
// Author: 522K0015 (Trần Huy Tiến). AI-assisted tests; reviewed against UC-10 rules.
const test = require('node:test');
const assert = require('node:assert/strict');
const Delivery = require('../src/domain/delivery/Delivery');
const CashPayment = require('../src/domain/payments/CashPayment');
const D = Delivery.Status;
const P = CashPayment.Status;

const delivery = (status = D.ASSIGNED) => new Delivery({ orderId: 10, shipperId: 1, distanceKm: 2.5, status });

test('T10-01: a delivery starts Assigned and can be picked up', () => {
  const d = delivery();
  assert.equal(d.status, D.ASSIGNED);
  assert.equal(d.transitionTo(D.PICKED_UP).status, D.PICKED_UP);
});

test('T10-02: only PickedUp delivery can become Delivered', () => {
  assert.throws(() => delivery().transitionTo(D.DELIVERED), /cannot change delivery/);
  assert.equal(delivery(D.PICKED_UP).transitionTo(D.DELIVERED).status, D.DELIVERED);
});

test('T10-03: delivery failure requires a reason and is terminal', () => {
  const d = delivery(D.PICKED_UP);
  assert.throws(() => d.transitionTo(D.FAILED), /failure reason is required/);
  d.transitionTo(D.FAILED, { reason: 'Customer did not answer' });
  assert.equal(d.status, D.FAILED);
  assert.equal(d.failureReason, 'Customer did not answer');
  assert.throws(() => d.transitionTo(D.PICKED_UP), /cannot change delivery/);
});

test('T10-04: invalid delivery distance and oversized failure reason are rejected', () => {
  assert.throws(() => new Delivery({ orderId: 1, shipperId: 1, distanceKm: -1 }), /non-negative/);
  assert.throws(() => delivery(D.PICKED_UP).transitionTo(D.FAILED, { reason: 'x'.repeat(256) }), /at most 255/);
});

test('T10-05: cash payment can be collected once by a valid shipper', () => {
  const p = new CashPayment({ orderId: 10, amount: 120000 });
  p.collect(1);
  assert.equal(p.status, P.PAID);
  assert.equal(p.shipperId, 1);
  assert.ok(p.collectedAt instanceof Date);
  assert.throws(() => p.collect(1), /cannot collect cash payment/);
});

test('T10-06: pending cash payment can be cancelled after failed delivery', () => {
  const p = new CashPayment({ orderId: 10, amount: 120000 });
  p.cancel();
  assert.equal(p.status, P.CANCELLED);
  assert.throws(() => p.collect(1), /cannot collect cash payment/);
});
