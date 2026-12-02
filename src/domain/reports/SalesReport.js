// Domain classes SalesReport and SalesReportLine (UC-16, report 3.x and 4.3).
// Neither is stored: a report is built from Delivered orders each time it is run.
//
// Report state machine (models/uc16/state.mmd):
//   [*] --openReports--> Draft
//   Draft --runReport [filters invalid]--> Draft
//   Draft/Empty/Displayed/Exported --runReport [filters valid]--> Generating
//   Generating --[no delivered orders]--> Empty
//   Generating --[data found]--> Displayed
//   Displayed/Exported --exportReport--> Exported
//   An Empty report cannot be exported. No state changes order, payment or delivery data.
//
// Author: 522K0041. AI-assisted draft (Claude, 2026-12-03), see the AI Usage Log.
const DomainError = require('../DomainError');

const ReportStatus = Object.freeze({
  DRAFT: 'Draft',
  GENERATING: 'Generating',
  EMPTY: 'Empty',
  DISPLAYED: 'Displayed',
  EXPORTED: 'Exported',
});

const MAX_MONTHS = 12;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// 'YYYY-MM-DD' -> Date at midnight UTC, or null if it is not a real calendar date.
function toDate(text) {
  const match = DATE_PATTERN.exec(String(text ?? '').trim());
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? date : null;
}

function addMonths(date, months) {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

// Hub and brand filters: an empty list means "all". Every entry must be a positive whole number.
function toIdList(values) {
  const list = [].concat(values ?? []).map((v) => String(v).trim()).filter((v) => v !== '');
  const ids = list.map(Number);
  const valid = list.every((v, i) => /^\d+$/.test(v) && Number.isSafeInteger(ids[i]) && ids[i] > 0);
  return valid ? [...new Set(ids)] : null;
}

const money = (value) => Math.round(Number(value) * 100) / 100;

class SalesReportLine {
  constructor({ hubName, brandName, itemName, itemStatus = null, quantity, revenue }) {
    this.hubName = hubName;
    this.brandName = brandName;
    this.itemName = itemName;
    this.itemStatus = itemStatus; // shown so an Archived item is visible as such (T16-04)
    this.quantity = Number(quantity);
    this.revenue = money(revenue);
  }
}

class SalesReport {
  constructor({ fromDate, toDate, hubIDs, brandIDs }) {
    this.fromDate = fromDate;   // 'YYYY-MM-DD', as entered
    this.toDate = toDate;
    this.hubIDs = hubIDs;       // [] = all hubs
    this.brandIDs = brandIDs;   // [] = all brands
    this.status = ReportStatus.DRAFT;
    this.lines = [];            // SalesReportLine[] (composition 1 -- 0..*)
  }

  // create(from, to, hubIDs, brandIDs): a new report starts in Draft.
  static create(from, to, hubIDs = [], brandIDs = []) {
    return new SalesReport({
      fromDate: String(from ?? '').trim(),
      toDate: String(to ?? '').trim(),
      hubIDs: toIdList(hubIDs),
      brandIDs: toIdList(brandIDs),
    });
  }

  // Exception 2a. Returns the list of problems; an empty list means the filters are valid.
  validate() {
    const errors = [];
    const from = toDate(this.fromDate);
    const to = toDate(this.toDate);
    if (!this.fromDate) errors.push('the start date is required');
    else if (!from) errors.push('the start date is not a valid date');
    if (!this.toDate) errors.push('the end date is required');
    else if (!to) errors.push('the end date is not a valid date');
    if (from && to) {
      if (from > to) errors.push('the start date must be on or before the end date');
      else if (to >= addMonths(from, MAX_MONTHS)) errors.push(`the date range is limited to ${MAX_MONTHS} months`);
    }
    if (this.hubIDs === null) errors.push('the hub filter is not valid');
    if (this.brandIDs === null) errors.push('the brand filter is not valid');
    return errors;
  }

  // runReport [filters valid]: Draft, Empty, Displayed or Exported -> Generating.
  startGenerating() {
    const errors = this.validate();
    if (errors.length) throw DomainError.invalid(errors.join('; '));
    if (this.status === ReportStatus.GENERATING) throw DomainError.conflict('the report is already being generated');
    this.status = ReportStatus.GENERATING;
    this.lines = [];
  }

  // [data found]: Generating -> Displayed. grandTotal is derived from the lines.
  addLines(rows) {
    if (this.status !== ReportStatus.GENERATING) {
      throw DomainError.conflict(`lines can only be added while the report is generating (it is ${this.status})`);
    }
    if (!rows || rows.length === 0) throw DomainError.conflict('there are no lines to add; mark the report Empty');
    this.lines = rows.map((row) => (row instanceof SalesReportLine ? row : new SalesReportLine(row)));
    this.status = ReportStatus.DISPLAYED;
  }

  // [no delivered orders]: Generating -> Empty.
  markEmpty() {
    if (this.status !== ReportStatus.GENERATING) {
      throw DomainError.conflict(`only a report being generated can become Empty (it is ${this.status})`);
    }
    this.lines = [];
    this.status = ReportStatus.EMPTY;
  }

  // exportReport: Displayed or Exported -> Exported. An Empty report cannot be exported.
  markExported() {
    if (this.status === ReportStatus.EMPTY) throw DomainError.conflict('an empty report cannot be exported');
    if (this.status !== ReportStatus.DISPLAYED && this.status !== ReportStatus.EXPORTED) {
      throw DomainError.conflict(`only a displayed report can be exported (it is ${this.status})`);
    }
    this.status = ReportStatus.EXPORTED;
  }

  canExport() {
    return this.status === ReportStatus.DISPLAYED || this.status === ReportStatus.EXPORTED;
  }

  // /grandTotal
  getGrandTotal() {
    return money(this.lines.reduce((sum, line) => sum + line.revenue, 0));
  }

  getTotalQuantity() {
    return this.lines.reduce((sum, line) => sum + line.quantity, 0);
  }

  // Revenue grouped by one field (hubName or brandName), largest first. Used for the chart.
  totalsBy(field) {
    const totals = new Map();
    for (const line of this.lines) totals.set(line[field], money((totals.get(line[field]) || 0) + line.revenue));
    return [...totals].map(([name, revenue]) => ({ name, revenue })).sort((a, b) => b.revenue - a.revenue);
  }
}

module.exports = { SalesReport, SalesReportLine, ReportStatus, MAX_MONTHS };
