const router = require('express').Router();
const pool = require('../config/db');

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, name, description, price, stock FROM products WHERE active = TRUE ORDER BY id'
    );
    res.json({ success: true, products: rows });
  } catch (err) { next(err); }
});

module.exports = router;
