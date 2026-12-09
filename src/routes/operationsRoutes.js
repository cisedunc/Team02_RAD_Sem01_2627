// JSON endpoints for UC-08 Kitchen and UC-10 Shipper operations.
// Author: 522K0015 (Trần Huy Tiến). AI-assisted implementation; reviewed against the team routes.
const express = require('express');
const deliveryController = require('../application/operations/DeliveryController');
const { statusOf } = require('./http');

const router = express.Router();
const send = (work) => async (req, res, next) => {
  try { res.json(await work(req)); }
  catch (err) { if (statusOf(err) === 500) return next(err); res.status(statusOf(err)).json({ error: err.message }); }
};

// UC-10: list a shipper's assigned and completed deliveries.
router.get('/shipper/deliveries', send((req) => deliveryController.listForShipper(req.query.shipperId)));
// UC-10: create a delivery assignment when an available shipper accepts a Ready order.
router.post('/shipper/deliveries', send((req) => deliveryController.assign(req.body)));
router.patch('/shipper/deliveries/:deliveryId/pickup', send((req) => deliveryController.pickup(req.params.deliveryId, req.body.shipperId)));
router.patch('/shipper/deliveries/:deliveryId/complete', send((req) => deliveryController.complete(req.params.deliveryId, req.body.shipperId)));
router.patch('/shipper/deliveries/:deliveryId/fail', send((req) => deliveryController.fail(req.params.deliveryId, req.body.shipperId, req.body.reason)));

module.exports = router;
