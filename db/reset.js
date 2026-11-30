// Rebuilds a database from 02_create_tables.sql and 03_sample_data.sql.
//   npm run db:reset           -> the database named in .env (DB_NAME)
//   tests (tests/helpers/db.js) -> TEST_DB_NAME, so tests never touch your demo data
// It drops only the tables and views inside that one database.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');

const readScript = (file, dbName) =>
  fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/^USE\s+saigonbite\s*;/gim, `USE \`${dbName}\`;`);

function checkName(dbName) {
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error(`Unsafe database name: ${dbName}`);
  return dbName;
}

async function connect() {
  return mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'saigonbite',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
    charset: 'utf8mb4',
  });
}

async function listObjects(conn, dbName) {
  const [rows] = await conn.query(
    'SELECT table_name AS name, table_type AS type FROM information_schema.tables WHERE table_schema = ?',
    [dbName],
  );
  return rows;
}

// Drop every table and view, then create them again (02) and load the sample data (03).
async function rebuild(dbName) {
  checkName(dbName);
  const conn = await connect();
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${dbName}\``);
    const objects = await listObjects(conn, dbName);
    const views = objects.filter((o) => o.type === 'VIEW').map((o) => `\`${o.name}\``);
    const tables = objects.filter((o) => o.type !== 'VIEW').map((o) => `\`${o.name}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    if (views.length) await conn.query(`DROP VIEW IF EXISTS ${views.join(', ')}`);
    if (tables.length) await conn.query(`DROP TABLE IF EXISTS ${tables.join(', ')}`);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    await conn.query(readScript('02_create_tables.sql', dbName));
    await conn.query(readScript('03_sample_data.sql', dbName));
  } finally {
    await conn.end();
  }
}

// Faster: keep the tables, empty them and load the sample data again (used before every test).
async function reloadData(dbName) {
  checkName(dbName);
  const conn = await connect();
  try {
    await conn.query(`USE \`${dbName}\``);
    const tables = (await listObjects(conn, dbName)).filter((o) => o.type !== 'VIEW').map((o) => o.name);
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of tables) await conn.query(`TRUNCATE TABLE \`${table}\``);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    await conn.query(readScript('03_sample_data.sql', dbName));
  } finally {
    await conn.end();
  }
}

module.exports = { rebuild, reloadData };

if (require.main === module) {
  const dbName = process.argv[2] || process.env.DB_NAME || 'saigonbite';
  rebuild(dbName)
    .then(() => console.log(`Database "${dbName}" rebuilt with the sample data.`))
    .catch((err) => {
      console.error(`Could not rebuild "${dbName}": ${err.message}`);
      console.error('Check DB_USER and DB_PASSWORD in .env, and that this user may create the database (see README).');
      process.exit(1);
    });
}
