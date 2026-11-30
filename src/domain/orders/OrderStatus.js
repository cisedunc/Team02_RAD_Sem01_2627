// Order statuses, exactly as in the domain model and the orders.status ENUM
// (db/02_create_tables.sql). Shared by UC-03, UC-04, UC-08, UC-10 and UC-16.
// The allowed transitions between them belong to the Order state machine (UC-08 owner).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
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

module.exports = { OrderStatus, OPEN_STATUSES };
