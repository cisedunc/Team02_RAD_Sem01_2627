// ReportExporter (service, UC-16): export(report, format) -> File.
// Writes exactly the figures shown on screen: same lines, same grand total (T16-10).
// No customer data is in a report, so none can reach the file (A-09, T16-12).
// Author: 522K0041. AI-assisted draft (Claude, 2026-12-03), see the AI Usage Log.
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const DomainError = require('../../domain/DomainError');

const FORMATS = Object.freeze({
  xlsx: { label: 'Excel', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  pdf: { label: 'PDF', contentType: 'application/pdf' },
});

const vnd = (amount) => `${Number(amount).toLocaleString('en-US')} VND`;
const ddmmyyyy = (iso) => iso.split('-').reverse().join('/');

function headerLines(report) {
  const labels = report.labels || {};
  return [
    `Period: ${ddmmyyyy(report.fromDate)} to ${ddmmyyyy(report.toDate)} (orders placed in this period)`,
    `Hubs: ${labels.hubs || 'All hubs'}`,
    `Brands: ${labels.brands || 'All brands'}`,
    'Gross item sales of Delivered orders, before delivery fee and voucher discount (A-12).',
  ];
}

async function toExcel(report) {
  const book = new ExcelJS.Workbook();
  book.creator = 'SaigonBite OFDH';
  const sheet = book.addWorksheet('Sales report');
  sheet.columns = [{ width: 22 }, { width: 22 }, { width: 30 }, { width: 12 }, { width: 18 }];

  sheet.addRow(['SaigonBite sales report']).font = { bold: true, size: 14 };
  for (const line of headerLines(report)) sheet.addRow([line]);
  sheet.addRow([]);

  const head = sheet.addRow(['Hub', 'Brand', 'Item', 'Quantity', 'Revenue (VND)']);
  head.font = { bold: true };
  for (const line of report.lines) {
    const name = line.itemStatus === 'Archived' ? `${line.itemName} (Archived)` : line.itemName;
    sheet.addRow([line.hubName, line.brandName, name, line.quantity, line.revenue]);
  }
  const total = sheet.addRow(['Grand total', '', '', report.getTotalQuantity(), report.getGrandTotal()]);
  total.font = { bold: true };
  sheet.getColumn(5).numFmt = '#,##0';

  return Buffer.from(await book.xlsx.writeBuffer());
}

function toPdf(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(16).text('SaigonBite sales report');
    doc.moveDown(0.5).font('Helvetica').fontSize(10);
    for (const line of headerLines(report)) doc.text(line);
    doc.moveDown();

    const cols = [48, 150, 262, 410, 470];
    const row = (cells, bold = false) => {
      const y = doc.y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica');
      cells.forEach((cell, i) => {
        const right = i >= 3;
        const width = i === 4 ? 77 : (cols[i + 1] || 547) - cols[i] - 6;
        doc.text(String(cell), cols[i], y, { width, align: right ? 'right' : 'left' });
      });
      doc.moveDown(0.4);
      doc.x = 48;
    };
    row(['Hub', 'Brand', 'Item', 'Qty', 'Revenue'], true);
    for (const line of report.lines) {
      const name = line.itemStatus === 'Archived' ? `${line.itemName} (Archived)` : line.itemName;
      row([line.hubName, line.brandName, name, line.quantity, vnd(line.revenue)]);
    }
    row(['Grand total', '', '', report.getTotalQuantity(), vnd(report.getGrandTotal())], true);
    doc.end();
  });
}

class ReportExporter {
  formats() {
    return FORMATS;
  }

  // export(report, format) -> { filename, contentType, content }
  async export(report, format) {
    const spec = FORMATS[format];
    if (!spec) throw DomainError.invalid('the export format must be Excel (xlsx) or PDF');
    const content = format === 'xlsx' ? await toExcel(report) : await toPdf(report);
    const filename = `SaigonBite_sales_${report.fromDate}_to_${report.toDate}.${format}`;
    return { filename, contentType: spec.contentType, content };
  }
}

module.exports = new ReportExporter();
