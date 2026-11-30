// JSON endpoints other use cases (and teammates' screens) can call.
//   GET /api/health              database reachable?
//   GET /api/menu?hubId=1        what a customer can order at hub 1 (UC-03)
//   GET /api/hubs/workload       open orders per hub vs. kitchen capacity (A-05)
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const express = require('express');
const { pool } = require('../config/db');
const catalog = require('../application/shared/CatalogService');
const { statusOf } = require('./http');

const router = express.Router();

router.get('/health', async (req, res) => {
  try {
    const [[row]] = await pool.query('SELECT DATABASE() AS db, COUNT(*) AS hubs FROM hub');
    res.json({ status: 'ok', database: row.db, hubs: Number(row.hubs) });
  } catch (err) {
    res.status(503).json({ status: 'error', message: err.message });
  }
});

router.get('/menu', async (req, res) => {
  try {
    const { hub, items } = await catalog.getOrderableMenu(req.query.hubId);
    res.json({ hub: { hubId: hub.hubId, name: hub.name, status: hub.status }, items });
  } catch (err) {
    if (statusOf(err) === 500) throw err;
    res.status(statusOf(err)).json({ error: err.message });
  }
});

router.get('/hubs/workload', async (req, res) => {
  res.json(await catalog.getHubWorkload());
});

module.exports = router;
