// ReportController (package management.control): the use-case controller for
// UC-16 Produce management reports. One public method per system operation in the
// UC-16 SSD / final design class diagram (models/design/uc16_final.mmd).
// Read only: nothing here writes to the database (T16-11).
// Author: 522K0041. AI-assisted draft (Claude, 2026-12-03), see the AI Usage Log.
const DomainError = require('../../domain/DomainError');
const { SalesReport } = require('../../domain/reports/SalesReport');
const orderDAO = require('../../dataaccess/OrderDAO');
const hubDAO = require('../../dataaccess/HubDAO');
const brandDAO = require('../../dataaccess/BrandDAO');
const reportExporter = require('./ReportExporter');

// Report types shown in step 1. Only Sales is in this release; the others are
// listed in the activity diagram and come later.
const REPORT_TYPES = Object.freeze([
  { code: 'SALES', name: 'Sales', available: true },
  { code: 'HUB_WORKLOAD', name: 'Hub workload', available: false },
  { code: 'DELIVERY_PERFORMANCE', name: 'Delivery performance', available: false },
]);

const namesOf = (ids, records, idField, all) =>
  ids.length ? records.filter((r) => ids.includes(r[idField])).map((r) => r.name).join(', ') : all;

class ReportController {
  // Step 1: openReports() -> report types, hubs and brands for the filters.
  async openReports() {
    const [hubs, brands] = await Promise.all([hubDAO.findAll(), brandDAO.findAll()]);
    return { types: REPORT_TYPES, hubs, brands };
  }

  // Steps 2-4: runReport(type, from, to, hubIDs, brandIDs) -> SalesReport.
  // Exception 2a (invalid filters) throws DomainError.invalid; exception 3a (no data)
  // returns a report in state Empty.
  async runReport(type, from, to, hubIDs, brandIDs) {
    const reportType = REPORT_TYPES.find((t) => t.code === String(type || 'SALES').toUpperCase());
    if (!reportType) throw DomainError.invalid('unknown report type');
    if (!reportType.available) throw DomainError.invalid(`the ${reportType.name} report is not available yet`);

    const report = SalesReport.create(from, to, hubIDs, brandIDs);
    const errors = report.validate();
    if (errors.length) throw DomainError.invalid(errors.join('; '));

    // Filters must name hubs and brands that exist.
    const { hubs, brands } = await this.openReports();
    if (report.hubIDs.some((id) => !hubs.some((h) => h.hubId === id))) throw DomainError.invalid('unknown hub in the filter');
    if (report.brandIDs.some((id) => !brands.some((b) => b.brandId === id))) {
      throw DomainError.invalid('unknown brand in the filter');
    }
    report.labels = {
      hubs: namesOf(report.hubIDs, hubs, 'hubId', 'All hubs'),
      brands: namesOf(report.brandIDs, brands, 'brandId', 'All brands'),
    };

    report.startGenerating();
    const rows = await orderDAO.sumDeliveredLines(report.fromDate, report.toDate, report.hubIDs, report.brandIDs);
    if (rows.length === 0) report.markEmpty();
    else report.addLines(rows);
    return report;
  }

  // Step 5 (optional): exportReport(format) -> File.
  // The web app keeps no session, so the export request carries the same filters and the
  // report is produced again before export; the figures are the ones on screen.
  async exportReport(format, { type, from, to, hubIDs, brandIDs }) {
    if (!reportExporter.formats()[format]) throw DomainError.invalid('the export format must be Excel (xlsx) or PDF');
    const report = await this.runReport(type, from, to, hubIDs, brandIDs);
    report.markExported(); // an Empty report cannot be exported (guard in the state machine)
    return reportExporter.export(report, format);
  }
}

module.exports = new ReportController();
module.exports.REPORT_TYPES = REPORT_TYPES;
