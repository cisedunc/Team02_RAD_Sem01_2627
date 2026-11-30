// Test setup: points the app at the TEST database before anything connects,
// rebuilds it once per test file, and reloads the sample data before every test.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });
process.env.DB_NAME = process.env.TEST_DB_NAME || 'saigonbite_test';

const { before, beforeEach, after } = require('node:test');
const { rebuild, reloadData } = require('../../db/reset');
const { pool } = require('../../src/config/db');
const createApp = require('../../src/app');

const app = createApp();

before(() => rebuild(process.env.DB_NAME));
beforeEach(() => reloadData(process.env.DB_NAME));
after(() => pool.end());

// Run a query against the test database and return the rows.
async function q(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

const itemNamed = async (brandId, name) =>
  (await q('SELECT * FROM menu_item WHERE brand_id = ? AND name = ?', [brandId, name]))[0];

module.exports = { app, q, itemNamed };
