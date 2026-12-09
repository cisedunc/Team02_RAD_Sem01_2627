// Cash collection rules used by UC-10.
// Author: 522K0015 (Trần Huy Tiến). AI-assisted implementation; reviewed against the team schema.
const DomainError = require('../DomainError');

const CashPaymentStatus = Object.freeze({ PENDING: 'Pending', PAID: 'Paid', FAILED: 'Failed', CANCELLED: 'Cancelled' });

class CashPayment {
  constructor({ paymentId = null, orderId, amount, status = CashPaymentStatus.PENDING, shipperId = null, collectedAt = null } = {}) {
    if (!Object.values(CashPaymentStatus).includes(status)) throw DomainError.invalid(`unknown payment status: ${status}`);
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) throw DomainError.invalid('cash payment amount must be greater than zero');
    this.paymentId = paymentId;
    this.orderId = orderId;
    this.amount = Number(amount);
    this.status = status;
    this.shipperId = shipperId;
    this.collectedAt = collectedAt;
  }

  collect(shipperId) {
    if (this.status !== CashPaymentStatus.PENDING) throw DomainError.conflict(`cannot collect cash payment in ${this.status} status`);
    if (!Number.isInteger(Number(shipperId)) || Number(shipperId) <= 0) throw DomainError.invalid('a valid shipper is required to collect cash');
    this.status = CashPaymentStatus.PAID;
    this.shipperId = Number(shipperId);
    this.collectedAt = new Date();
    return this;
  }

  cancel() {
    if (this.status !== CashPaymentStatus.PENDING) throw DomainError.conflict(`cannot cancel cash payment in ${this.status} status`);
    this.status = CashPaymentStatus.CANCELLED;
    return this;
  }
}

CashPayment.Status = CashPaymentStatus;
module.exports = CashPayment;
