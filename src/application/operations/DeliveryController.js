// Application controller for UC-10 Shipper operations.
// Author: 522K0015 (Trần Huy Tiến). AI-assisted implementation; reviewed against the team use-case scope.
const DomainError = require('../../domain/DomainError');
const deliveryDAO = require('../../dataaccess/DeliveryDAO');

class DeliveryController {
  async listForShipper(shipperId) {
    return deliveryDAO.findByShipper(shipperId);
  }
  async assign({ orderId, shipperId, distanceKm }) {
    return deliveryDAO.assign({ orderId, shipperId, distanceKm });
  }
  async pickup(deliveryId, shipperId) {
    return deliveryDAO.pickup(deliveryId, shipperId);
  }
  async complete(deliveryId, shipperId) {
    return deliveryDAO.complete(deliveryId, shipperId);
  }
  async fail(deliveryId, shipperId, reason) {
    return deliveryDAO.fail(deliveryId, shipperId, reason);
  }
}

module.exports = new DeliveryController();
