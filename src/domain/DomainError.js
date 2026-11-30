// A business rule was broken. The view layer turns `kind` into an HTTP status:
// invalid -> 400, notFound -> 404, conflict (wrong state or duplicate) -> 409.
// Author: 522K0041. AI-assisted draft (Claude, 2026-11-30), reviewed by 522K0041.
class DomainError extends Error {
  constructor(message, kind = 'conflict') {
    super(message);
    this.name = 'DomainError';
    this.kind = kind;
  }
  static invalid(message) { return new DomainError(message, 'invalid'); }
  static notFound(message) { return new DomainError(message, 'notFound'); }
  static conflict(message) { return new DomainError(message, 'conflict'); }
}

module.exports = DomainError;
