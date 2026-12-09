// Delivery domain entity and UC-10 state machine.
// Author: 522K0015 (Trần Huy Tiến). AI-assisted implementation; reviewed against the team schema.
const DomainError = require('../DomainError');

const DeliveryStatus = Object.freeze({
  ASSIGNED: 'Assigned',
  PICKED_UP: 'PickedUp',
  DELIVERED: 'Delivered',
  FAILED: 'Failed',
});

const DELIVERY_TRANSITIONS = Object.freeze({
  [DeliveryStatus.ASSIGNED]: Object.freeze([DeliveryStatus.PICKED_UP]),
  [DeliveryStatus.PICKED_UP]: Object.freeze([DeliveryStatus.DELIVERED, DeliveryStatus.FAILED]),
  [DeliveryStatus.DELIVERED]: Object.freeze([]),
  [DeliveryStatus.FAILED]: Object.freeze([]),
});

class Delivery {
  constructor({ deliveryId = null, orderId, shipperId, distanceKm, status = DeliveryStatus.ASSIGNED, failureReason = null } = {}) {
    if (!Object.values(DeliveryStatus).includes(status)) throw DomainError.invalid(`unknown delivery status: ${status}`);
    if (!Number.isFinite(Number(distanceKm)) || Number(distanceKm) < 0) throw DomainError.invalid('distance must be a non-negative number');
    this.deliveryId = deliveryId;
    this.orderId = orderId;
    this.shipperId = shipperId;
    this.distanceKm = Number(distanceKm);
    this.status = status;
    this.failureReason = failureReason;
  }

  canTransitionTo(nextStatus) {
    return (DELIVERY_TRANSITIONS[this.status] || []).includes(nextStatus);
  }

  transitionTo(nextStatus, { reason = null } = {}) {
    if (!Object.values(DeliveryStatus).includes(nextStatus)) throw DomainError.invalid(`unknown delivery status: ${nextStatus}`);
    if (!this.canTransitionTo(nextStatus)) throw DomainError.conflict(`cannot change delivery from ${this.status} to ${nextStatus}`);
    const cleanReason = String(reason ?? '').trim();
    if (nextStatus === DeliveryStatus.FAILED && !cleanReason) throw DomainError.invalid('a failure reason is required');
    if (cleanReason.length > 255) throw DomainError.invalid('failure reason must be at most 255 characters');
    this.status = nextStatus;
    if (nextStatus === DeliveryStatus.FAILED) this.failureReason = cleanReason;
    return this;
  }
}

Delivery.Status = DeliveryStatus;
Delivery.Transitions = DELIVERY_TRANSITIONS;
module.exports = Delivery;
