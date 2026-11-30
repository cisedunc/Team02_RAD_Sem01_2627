// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const express = require('express');
const { pages } = require('./placeholderRoutes');

const router = express.Router();

router.get('/', (req, res) => {
  res.render('home', { title: 'SaigonBite', pages });
});

module.exports = router;
