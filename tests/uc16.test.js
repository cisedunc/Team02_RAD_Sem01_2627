// Automated UC-16 test cases T16-01 to T16-12 (report 5.1, workbook "Test Cases"),
// plus the Report state-machine guards. Each test starts from db/03_sample_data.sql.
// Author: 522K0041. AI-assisted draft (Claude, 2026-12-03), see the AI Usage Log.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const ExcelJS = require('exceljs');
const { app, q } = require('./helpers/setup');
const reportController = require('../src/application/management/ReportController');
const { SalesReport, ReportStatus } = require('../src/domain/reports/SalesReport');

const HUB_DISTRICT_7 = 2;
const PHO_SAI_GON = 1;
const NOVEMBER = ['2026-11-01', '2026-11-30'];

const run = (from, to, { hubIds = [], brandIds = [] } = {}) =>
  reportController.runReport('SALES', from, to, hubIds, brandIds);

const page = (query) => request(app).get('/admin/reports').query({ run: 1, type: 'SALES', ...query });

// Reads the exported workbook back: the item rows and the grand-total row.
async function readWorkbook(buffer) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  const rows = [];
  book.getWorksheet('Sales report').eachRow((row) => rows.push(row.values.slice(1)));
  const head = rows.findIndex((r) => r[0] === 'Hub');
  const total = rows.find((r) => r[0] === 'Grand total');
  return { lines: rows.slice(head + 1, rows.indexOf(total)), total, text: JSON.stringify(rows) };
}

const binary = (res, done) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

describe('UC-16 Produce management reports (sales report)', () => {
  test('T16-01 totals are the gross item sales of Delivered orders in the range (orders 1, 2, 3, 8)', async () => {
    const report = await run(...NOVEMBER);
    assert.equal(report.status, ReportStatus.DISPLAYED);
    assert.equal(report.getGrandTotal(), 575000);

    // the same total computed straight from the tables, Delivered only
    const [{ total }] = await q(
      `SELECT SUM(ol.line_total) AS total FROM orders o JOIN order_line ol ON ol.order_id = o.order_id
        WHERE o.status = 'Delivered' AND o.placed_at >= '2026-11-01' AND o.placed_at < '2026-12-01'`);
    assert.equal(Number(total), 575000);

    const res = await page({ from: NOVEMBER[0], to: NOVEMBER[1] }).expect(200);
    assert.match(res.text, /id="grand-total">575,000 VND</);
  });

  test('T16-02 hub filter: Hub District 7 only (orders 3 and 8)', async () => {
    const report = await run(...NOVEMBER, { hubIds: [HUB_DISTRICT_7] });
    assert.equal(report.getGrandTotal(), 304000);
    assert.ok(report.lines.every((l) => l.hubName === 'Hub District 7'));
  });

  test('T16-03 brand filter: Pho Sai Gon gives one line per hub for Pho bo tai', async () => {
    const report = await run(...NOVEMBER, { brandIds: [PHO_SAI_GON] });
    const lines = report.lines.map((l) => [l.hubName, l.itemName, l.quantity, l.revenue]);
    assert.deepEqual(lines, [
      ['Hub District 1', 'Pho bo tai', 2, 130000],
      ['Hub District 7', 'Pho bo tai', 3, 180000],
    ]);
    assert.equal(report.getGrandTotal(), 310000);
  });

  test('T16-04 an archived item that was sold is still in the report', async () => {
    const report = await run(...NOVEMBER);
    const line = report.lines.find((l) => l.itemName === 'Banh mi xiu mai');
    assert.ok(line, 'Banh mi xiu mai is missing');
    assert.equal(line.brandName, 'Banh Mi Box');
    assert.equal(line.itemStatus, 'Archived');
    assert.equal(line.quantity, 2);
    assert.equal(line.revenue, 76000);

    const res = await page({ from: NOVEMBER[0], to: NOVEMBER[1] }).expect(200);
    assert.match(res.text, /Banh mi xiu mai <span class="badge archived">Archived<\/span>/);
  });

  test('T16-05 gross item sales, before delivery fee and voucher discount (A-12)', async () => {
    const report = await run('2026-11-20', '2026-11-20');
    assert.equal(report.getGrandTotal(), 165000); // not the order total of 163,500
  });

  test('T16-06 the range uses placedAt and includes the whole end date', async () => {
    const report = await run('2026-11-21', '2026-11-21'); // order 2 placed 21/11 at 18:30
    assert.equal(report.getGrandTotal(), 106000);
  });

  test('T16-07 exception 3a: no data, and Export is not offered', async () => {
    const report = await run('2026-10-01', '2026-10-31');
    assert.equal(report.status, ReportStatus.EMPTY);
    assert.equal(report.canExport(), false);

    const res = await page({ from: '2026-10-01', to: '2026-10-31' }).expect(200);
    assert.match(res.text, /No data for these filters/);
    assert.doesNotMatch(res.text, /\/admin\/reports\/export/);

    // and asking for the file directly is refused by the state machine
    const file = await request(app).get('/admin/reports/export')
      .query({ format: 'xlsx', from: '2026-10-01', to: '2026-10-31' }).expect(409);
    assert.match(file.text, /an empty report cannot be exported/);
  });

  test('T16-08 exception 2a: the start date is after the end date', async () => {
    await assert.rejects(run('2026-11-30', '2026-11-01'), /start date must be on or before the end date/);
    const res = await page({ from: '2026-11-30', to: '2026-11-01' }).expect(400);
    assert.match(res.text, /start date must be on or before the end date/);
    assert.doesNotMatch(res.text, /id="grand-total"/);
  });

  test('T16-09 exception 2a: the range is longer than 12 months', async () => {
    await assert.rejects(run('2025-01-01', '2026-11-30'), /range is limited to 12 months/);
    const res = await page({ from: '2025-01-01', to: '2026-11-30' }).expect(400);
    assert.match(res.text, /range is limited to 12 months/);
    assert.doesNotMatch(res.text, /id="grand-total"/);

    // exactly 12 months is still allowed
    assert.equal((await run('2025-12-01', '2026-11-30')).getGrandTotal(), 575000);
  });

  test('T16-10 the Excel file has the same lines and grand total as the screen', async () => {
    const report = await run(...NOVEMBER);
    const res = await request(app).get('/admin/reports/export')
      .query({ format: 'xlsx', from: NOVEMBER[0], to: NOVEMBER[1] })
      .buffer(true).parse(binary).expect(200);
    assert.match(res.headers['content-disposition'], /SaigonBite_sales_2026-11-01_to_2026-11-30\.xlsx/);

    const file = await readWorkbook(res.body);
    assert.equal(file.total[4], 575000);
    assert.deepEqual(
      file.lines.map((r) => [r[0], r[1], String(r[2]).replace(' (Archived)', ''), r[3], r[4]]),
      report.lines.map((l) => [l.hubName, l.brandName, l.itemName, l.quantity, l.revenue]),
    );

    const pdf = await request(app).get('/admin/reports/export')
      .query({ format: 'pdf', from: NOVEMBER[0], to: NOVEMBER[1] })
      .buffer(true).parse(binary).expect(200);
    assert.equal(pdf.headers['content-type'], 'application/pdf');
    assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
  });

  test('T16-11 running and exporting a report changes no data', async () => {
    const snapshot = () => Promise.all([
      q('SELECT status, COUNT(*) AS n FROM orders GROUP BY status ORDER BY status'),
      q('SELECT COUNT(*) AS n, SUM(quantity) AS qty FROM order_line'),
      q('SELECT status, COUNT(*) AS n FROM payment GROUP BY status ORDER BY status'),
      q('SELECT status, COUNT(*) AS n FROM delivery GROUP BY status ORDER BY status'),
      q('SELECT item_id, status, price FROM menu_item ORDER BY item_id'),
    ]);
    const before = await snapshot();

    await page({ from: NOVEMBER[0], to: NOVEMBER[1] }).expect(200);
    await request(app).get('/admin/reports/export').query({ format: 'xlsx', from: NOVEMBER[0], to: NOVEMBER[1] }).expect(200);

    assert.deepEqual(await snapshot(), before);
    const [{ n }] = await q("SELECT COUNT(*) AS n FROM orders WHERE status = 'Delivered'");
    assert.equal(Number(n), 4);
    assert.equal(before[0].reduce((s, r) => s + Number(r.n), 0), 8);
  });

  test('T16-12 no customer name, phone number or address appears (A-09)', async () => {
    const rows = await q(
      `SELECT full_name AS v FROM customer
       UNION SELECT mobile_phone FROM local_customer
       UNION SELECT email FROM foreign_tourist
       UNION SELECT passport_number FROM foreign_tourist
       UNION SELECT address_line FROM delivery_address`);
    const secrets = rows.map((r) => r.v).filter(Boolean);
    assert.ok(secrets.length > 0);

    const html = (await page({ from: NOVEMBER[0], to: NOVEMBER[1] }).expect(200)).text;
    const res = await request(app).get('/admin/reports/export')
      .query({ format: 'xlsx', from: NOVEMBER[0], to: NOVEMBER[1] }).buffer(true).parse(binary).expect(200);
    const { text } = await readWorkbook(res.body);
    for (const secret of secrets) {
      assert.ok(!html.includes(secret), `the page shows "${secret}"`);
      assert.ok(!text.includes(secret), `the Excel file contains "${secret}"`);
    }
  });
});

describe('Report state machine (no database)', () => {
  test('a new report is Draft; invalid filters keep it Draft', () => {
    const report = SalesReport.create('2026-11-30', '2026-11-01');
    assert.equal(report.status, ReportStatus.DRAFT);
    assert.throws(() => report.startGenerating(), /start date/);
    assert.equal(report.status, ReportStatus.DRAFT);
  });

  test('dates must be real dates and filters must be positive IDs', () => {
    assert.deepEqual(SalesReport.create('', '2026-11-01').validate(), ['the start date is required']);
    assert.deepEqual(SalesReport.create('2026-02-30', '2026-03-01').validate(), ['the start date is not a valid date']);
    assert.deepEqual(SalesReport.create('2026-11-01', '2026-11-30', ['x']).validate(), ['the hub filter is not valid']);
    assert.deepEqual(SalesReport.create('2026-11-01', '2026-11-30', [], ['0']).validate(), ['the brand filter is not valid']);
  });

  test('Generating -> Empty cannot be exported; Generating -> Displayed -> Exported can', () => {
    const empty = SalesReport.create('2026-10-01', '2026-10-31');
    empty.startGenerating();
    empty.markEmpty();
    assert.equal(empty.status, ReportStatus.EMPTY);
    assert.throws(() => empty.markExported(), /an empty report cannot be exported/);

    const report = SalesReport.create(...NOVEMBER);
    assert.throws(() => report.markExported(), /only a displayed report/);
    report.startGenerating();
    report.addLines([{ hubName: 'H', brandName: 'B', itemName: 'I', quantity: 2, revenue: 130000 }]);
    assert.equal(report.status, ReportStatus.DISPLAYED);
    report.markExported();
    report.markExported(); // export again in another format
    assert.equal(report.status, ReportStatus.EXPORTED);

    report.startGenerating(); // runReport with new valid filters
    assert.equal(report.status, ReportStatus.GENERATING);
  });

  test('unknown hub or brand IDs and unavailable report types are refused', async () => {
    await assert.rejects(run(...NOVEMBER, { hubIds: [99] }), /unknown hub/);
    await assert.rejects(run(...NOVEMBER, { brandIds: [99] }), /unknown brand/);
    await assert.rejects(reportController.runReport('HUB_WORKLOAD', ...NOVEMBER, [], []), /not available yet/);
  });
});
