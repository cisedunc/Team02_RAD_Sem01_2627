// Order statuses, matching db/02_create_tables.sql.
// Transition rules are owned by UC-08 (Trần Huy Tiến, 522K0015).
// Status list: 522K0041(2026-11-30), reviewed by 522K0041.
// ORDER_TRANSITIONS: 522K0015 (Tran Huy Tien).
const OrderStatus = Object.freeze({
  PLACED: 'Placed',
  CONFIRMED: 'Confirmed',
  REJECTED: 'Rejected',
  PREPARING: 'Preparing',
  READY: 'Ready',
  PICKED_UP: 'PickedUp',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
});

// Explicit transition map: absent transitions are forbidden.
// Delivery-related transitions are invoked by UC-10, not by the kitchen screen.
const ORDER_TRANSITIONS = Object.freeze({
  [OrderStatus.PLACED]: Object.freeze([OrderStatus.CONFIRMED, OrderStatus.REJECTED, OrderStatus.CANCELLED]),
  [OrderStatus.CONFIRMED]: Object.freeze([OrderStatus.PREPARING, OrderStatus.CANCELLED]),
  [OrderStatus.REJECTED]: Object.freeze([]),
  [OrderStatus.PREPARING]: Object.freeze([OrderStatus.READY]),
  [OrderStatus.READY]: Object.freeze([OrderStatus.PICKED_UP]),
  [OrderStatus.PICKED_UP]: Object.freeze([OrderStatus.DELIVERED, OrderStatus.FAILED]),
  [OrderStatus.DELIVERED]: Object.freeze([]),
  [OrderStatus.CANCELLED]: Object.freeze([]),
  [OrderStatus.FAILED]: Object.freeze([]),
});

// Orders counted against kitchen capacity until delivery/cancellation/rejection/failure.
const OPEN_STATUSES = Object.freeze([
  OrderStatus.PLACED, OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.READY,
]);

module.exports = { OrderStatus, ORDER_TRANSITIONS, OPEN_STATUSES };
