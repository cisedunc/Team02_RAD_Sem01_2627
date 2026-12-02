// ReportView (package management.view): the screen and download of UC-16.
// Running a report only reads data, so it is a GET with the filters in the URL:
// the result can be bookmarked, and Export sends the same filters back.
// Author: 522K0041. AI-assisted draft (Claude, 2026-12-03), see the AI Usage Log.
const express = require('express');
const DomainError = require('../domain/DomainError');
const reportController = require('../application/management/ReportController');
const { statusOf } = require('./http');

const router = express.Router();

const list = (value) => [].concat(value ?? []).map(String).filter((v) => v !== '');
const pad = (n) => String(n).padStart(2, '0');
const isoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; // local date

// Default period: the first day of last month up to today, so the screen opens on recent data.
function defaultFilters() {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  return { type: 'SALES', from: isoDate(start), to: isoDate(today), hubIds: [], brandIds: [] };
}

function filtersFrom(query) {
  return {
    type: String(query.type || 'SALES'),
    from: String(query.from ?? ''),
    to: String(query.to ?? ''),
    hubIds: list(query.hubId),
    brandIds: list(query.brandId),
  };
}

// Query string for the Export links: the same filters as the report on screen.
function exportQuery(filters, format) {
  const params = new URLSearchParams({ type: filters.type, from: filters.from, to: filters.to, format });
  filters.hubIds.forEach((id) => params.append('hubId', id));
  filters.brandIds.forEach((id) => params.append('brandId', id));
  return params.toString();
}

async function showPage(res, { filters, report = null, error = null, status = 200 }) {
  const options = await reportController.openReports();
  res.status(status).render('management/reports', {
    title: 'Management reports',
    ...options,
    filters,
    report,
    error,
    exportUrl: (format) => `/admin/reports/export?${exportQuery(filters, format)}`,
  });
}

// openReports(), and runReport(...) when the form was submitted (?run=1)
router.get('/', async (req, res) => {
  if (!req.query.run) return showPage(res, { filters: defaultFilters() });

  const filters = filtersFrom(req.query);
  try {
    const report = await reportController.runReport(filters.type, filters.from, filters.to, filters.hubIds, filters.brandIds);
    await showPage(res, { filters, report });
  } catch (err) {
    if (!(err instanceof DomainError)) throw err;
    await showPage(res, { filters, error: err.message, status: statusOf(err) });
  }
});

// exportReport(format)
router.get('/export', async (req, res) => {
  const filters = filtersFrom(req.query);
  try {
    const file = await reportController.exportReport(String(req.query.format || ''), {
      type: filters.type, from: filters.from, to: filters.to, hubIDs: filters.hubIds, brandIDs: filters.brandIds,
    });
    res.set('Content-Type', file.contentType);
    res.attachment(file.filename);
    res.send(file.content);
  } catch (err) {
    if (!(err instanceof DomainError)) throw err;
    await showPage(res, { filters, error: err.message, status: statusOf(err) });
  }
});

module.exports = router;
