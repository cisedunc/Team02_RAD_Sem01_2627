
// Order statuses, exactly as in the domain model and the orders.status ENUM
// (db/02_create_tables.sql). Shared by UC-03, UC-04, UC-08, UC-10 and UC-16.
// The allowed transitions between them belong to the Order state machine (UC-08 owner).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
// ORDER_TRANSITIONS: 522K0015 (Tran Huy Tien). AI-assisted (ChatGPT), reviewed by 522K0015.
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

// Orders the kitchen still has to deal with (same list as the v_hub_workload view).
const OPEN_STATUSES = Object.freeze([OrderStatus.PLACED, OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.READY]);

// Allowed lifecycle transitions. UC-08 owns kitchen transitions; UC-10 owns delivery transitions.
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

module.exports = { OrderStatus, ORDER_TRANSITIONS, OPEN_STATUSES };
