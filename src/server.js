// Starts the web server: npm start (or npm run dev to restart on every save).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const createApp = require('./app');
const { pool, settings } = require('./config/db');

const port = Number(process.env.PORT || 3000);

async function main() {
  try {
    await pool.query('SELECT 1 FROM hub LIMIT 1');
  } catch (err) {
    console.error(`Cannot use database "${settings.database}" on ${settings.host}:${settings.port} as ${settings.user}.`);
    console.error(`Reason: ${err.message}`);
    console.error('Check .env, then run "npm run db:reset" to create the tables and sample data.');
    process.exit(1);
  }
  createApp().listen(port, () => {
    console.log(`SaigonBite is running at http://localhost:${port} (database: ${settings.database})`);
  });
}

main();
