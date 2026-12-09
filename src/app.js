// Express application: wires the view layer (routes + EJS templates) together.
// Package diagram (report 4.2): routes/views = View, application = Application,
// domain = Domain, dataaccess = Data access.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const path = require('node:path');
const express = require('express');
const { statusOf } = require('./routes/http');

function createApp() {
  const app = express();

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.disable('x-powered-by');

  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Shared helpers for every template
  app.locals.vnd = (amount) => `${Number(amount).toLocaleString('en-US')} VND`;
  app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    next();
  });

  app.use('/', require('./routes/homeRoutes'));
  app.use('/admin/menu', require('./routes/managementRoutes'));
  app.use('/admin/reports', require('./routes/reportRoutes'));
  app.use('/api', require('./routes/apiRoutes'));
  app.use('/api', require('./routes/operationsRoutes'));
  app.use('/', require('./routes/placeholderRoutes').router);

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'not found' });
    res.status(404).render('shared/error', { title: 'Page not found', message: `There is no page at ${req.path}.` });
  });

  // Business-rule errors (DomainError) get 400/404/409; anything else is a 500.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = statusOf(err);
    if (status === 500) console.error(err);
    const message = status === 500 ? 'Something went wrong on the server. Check the terminal for details.' : err.message;
    if (req.path.startsWith('/api/')) return res.status(status).json({ error: message });
    res.status(status).render('shared/error', { title: status === 404 ? 'Not found' : 'Error', message });
  });

  return app;
}

module.exports = createApp;
