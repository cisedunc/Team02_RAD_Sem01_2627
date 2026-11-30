// Small helpers shared by all routers (view layer).
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
const DomainError = require('../domain/DomainError');

const STATUS_BY_KIND = { invalid: 400, notFound: 404, conflict: 409 };

function statusOf(err) {
  return err instanceof DomainError ? STATUS_BY_KIND[err.kind] || 409 : 500;
}

// Route parameters must be positive whole numbers; anything else is "not found".
function idParam(value, label = 'record') {
  const id = Number(value);
  if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(id) || id <= 0) {
    throw DomainError.notFound(`${label} not found`);
  }
  return id;
}

module.exports = { statusOf, idParam };
