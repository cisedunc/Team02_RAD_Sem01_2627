// Order domain entity and state machine shared by UC-03, UC-04, UC-08 and UC-10.
// UC-08 handles kitchen confirmation/rejection and preparation; UC-10 handles delivery.
// Assumptions agreed for the project scope: customers may cancel before preparation;
// rejection is only possible while Placed; delivery failure happens after pickup.
// Author: 522K0015 (Trần Huy Tiến).
const DomainError = require('../DomainError');
const { OrderStatus, ORDER_TRANSITIONS } = require('./OrderStatus');

class Order {
  constructor({ orderId = null, status = OrderStatus.PLACED, cancelReason = null } = {}) {
    if (!Object.values(OrderStatus).includes(status)) {
      throw DomainError.invalid(`unknown order status: ${status}`);
    }
    this.orderId = orderId;
    this.status = status;
    this.cancelReason = cancelReason;
  }

  canTransitionTo(nextStatus) {
    return (ORDER_TRANSITIONS[this.status] || []).includes(nextStatus);
  }

  transitionTo(nextStatus, { reason = null } = {}) {
    if (!Object.values(OrderStatus).includes(nextStatus)) {
      throw DomainError.invalid(`unknown order status: ${nextStatus}`);
    }
    if (!this.canTransitionTo(nextStatus)) {
      throw DomainError.conflict(`cannot change order from ${this.status} to ${nextStatus}`);
    }

    const needsReason = [OrderStatus.REJECTED, OrderStatus.CANCELLED].includes(nextStatus);
    const cleanReason = String(reason ?? '').trim();
    if (needsReason && !cleanReason) {
      throw DomainError.invalid(`a reason is required when an order becomes ${nextStatus}`);
    }
    if (cleanReason.length > 255) {
      throw DomainError.invalid('reason must be at most 255 characters');
    }

    this.status = nextStatus;
    if (needsReason) this.cancelReason = cleanReason;
    return this;
  }
}

Order.Status = OrderStatus;
Order.Transitions = ORDER_TRANSITIONS;
module.exports = Order;
