// Placeholder pages for the use cases that are still being built, so the menu
// links work from day one. Each owner replaces their router with a real one.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const express = require('express');

const TEAM = {
  thien: 'Bạch Minh Thiện (522I0003)',
  tien: 'Trần Huy Tiến (522K0015)',
  ducanh: 'Vương Đức Anh (522K0041)',
};

const pages = [
  { path: '/order', uc: 'UC-03 Place an order', owner: TEAM.thien,
    files: ['src/routes/orderingRoutes.js', 'src/application/ordering/OrderController.js', 'src/views/ordering/'],
    uses: 'GET /api/menu?hubId=… for the menu, GET /api/hubs/workload for the busy-kitchen rule' },
  { path: '/order/track', uc: 'UC-04 Track an order', owner: TEAM.thien,
    files: ['src/routes/orderingRoutes.js', 'src/views/ordering/'],
    uses: 'OrderStatus in src/domain/orders/OrderStatus.js' },
  { path: '/kitchen', uc: 'UC-08 Prepare an order', owner: TEAM.tien,
    files: ['src/routes/operationsRoutes.js', 'src/application/operations/KitchenController.js', 'src/views/operations/'],
    uses: 'OrderStatus in src/domain/orders/OrderStatus.js (states from the Order state machine)' },
  { path: '/shipper', uc: 'UC-10 Deliver an order', owner: TEAM.tien,
    files: ['src/routes/operationsRoutes.js', 'src/application/operations/DeliveryController.js', 'src/views/operations/'],
    uses: 'delivery table; cash collected on delivery updates cash_payment' },
  { path: '/admin/reports', uc: 'UC-16 Produce management reports', owner: TEAM.ducanh,
    files: ['src/routes/reportRoutes.js', 'src/application/management/ReportController.js', 'src/views/management/'],
    uses: 'Delivered orders placed in the date range (A-12), read only' },
];

const router = express.Router();
for (const page of pages) {
  router.get(page.path, (req, res) => res.render('shared/placeholder', { title: page.uc, page }));
}

module.exports = { router, pages };
