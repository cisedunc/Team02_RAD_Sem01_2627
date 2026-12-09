// Author: 522K0015 (Trần Huy Tiến). AI-assisted test updates; reviewed and validated by author.
const test = require('node:test');
const assert = require('node:assert/strict');
const Order = require('../src/domain/orders/Order');
const { OrderStatus: S, ORDER_TRANSITIONS } = require('../src/domain/orders/OrderStatus');

const order = (status = S.PLACED) => new Order({ status });

test('new order starts Placed', () => assert.equal(order().status, S.PLACED));

test('A-14: Placed can be confirmed', () => {
  assert.equal(order().transitionTo(S.CONFIRMED).status, S.CONFIRMED);
});

test('A-14: Placed can be rejected only with a reason', () => {
  const o = order();
  assert.throws(() => o.transitionTo(S.REJECTED), /reason is required/);
  o.transitionTo(S.REJECTED, { reason: 'Kitchen is closed' });
  assert.equal(o.status, S.REJECTED);
  assert.equal(o.cancelReason, 'Kitchen is closed');
});

test('kitchen flow: Confirmed -> Preparing -> Ready', () => {
  const o = order(S.CONFIRMED);
  o.transitionTo(S.PREPARING).transitionTo(S.READY);
  assert.equal(o.status, S.READY);
});

test('delivery flow: Ready -> PickedUp -> Delivered', () => {
  const o = order(S.READY);
  o.transitionTo(S.PICKED_UP).transitionTo(S.DELIVERED);
  assert.equal(o.status, S.DELIVERED);
});

test('delivery failure is allowed only after pickup and requires a reason', () => {
  const o = order(S.PICKED_UP);
  assert.throws(() => o.transitionTo(S.FAILED), /reason is required/);
  o.transitionTo(S.FAILED, { reason: 'Customer could not be reached' });
  assert.equal(o.status, S.FAILED);
  assert.equal(o.failureReason, 'Customer could not be reached');
});

test('Placed and Confirmed can be cancelled with a reason', () => {
  for (const status of [S.PLACED, S.CONFIRMED]) {
    const o = order(status);
    assert.throws(() => o.transitionTo(S.CANCELLED), /reason is required/);
    o.transitionTo(S.CANCELLED, { reason: 'Customer requested' });
    assert.equal(o.status, S.CANCELLED);
    assert.equal(o.cancelReason, 'Customer requested');
  }
});

test('cancellation is not allowed after preparation starts (A-11)', () => {
  for (const status of [S.PREPARING, S.READY, S.PICKED_UP]) {
    assert.throws(
      () => order(status).transitionTo(S.CANCELLED, { reason: 'Changed mind' }),
      /cannot change order/,
    );
  }
});

test('cannot skip states or move backwards', () => {
  assert.throws(() => order().transitionTo(S.PREPARING), /cannot change order/);
  assert.throws(() => order(S.READY).transitionTo(S.PREPARING), /cannot change order/);
});

test('terminal states cannot be changed', () => {
  for (const terminal of [S.REJECTED, S.DELIVERED, S.CANCELLED, S.FAILED]) {
    assert.throws(() => order(terminal).transitionTo(S.CONFIRMED), /cannot change order/);
  }
});

test('reject invalid status and oversized reason', () => {
  assert.throws(() => order('Bogus'), /unknown order status/);
  assert.throws(
    () => order().transitionTo(S.REJECTED, { reason: 'x'.repeat(256) }),
    /at most 255/,
  );
});

test('transition map explicitly defines every status', () => {
  for (const status of Object.values(S)) {
    assert.ok(Object.hasOwn(ORDER_TRANSITIONS, status));
    assert.ok(Object.isFrozen(ORDER_TRANSITIONS[status]));
  }
});
