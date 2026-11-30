// Database connection pool (MySQL 8 or MariaDB 10.5+).
// Every data-access class uses this pool, or a connection from withTransaction().
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');

const settings = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'saigonbite',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'saigonbite',
};

const pool = mysql.createPool({
  ...settings,
  connectionLimit: 10,
  charset: 'utf8mb4',
  decimalNumbers: true, // DECIMAL prices come back as numbers, not strings
  dateStrings: true,    // DATETIME stays as 'YYYY-MM-DD hh:mm:ss' (no time-zone shifts)
});

// Runs work(conn) inside one transaction: commit if it finishes, roll back if it throws.
async function withTransaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, withTransaction, settings };
