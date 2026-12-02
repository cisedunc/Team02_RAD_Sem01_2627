# SaigonBite OFDH – Team 02

Online Food Delivery Hub for the SaigonBite case study (RAD final project, lecturer Pham Thai Ky Trung).

| Member | ID | Use cases |
|---|---|---|
| Bạch Minh Thiện | 522I0003 | UC-03 Place an order, UC-04 Track an order |
| Trần Huy Tiến | 522K0015 | UC-08 Prepare an order, UC-10 Deliver an order |
| Vương Đức Anh | 522K0041 | UC-14 Manage brands and menu items, UC-16 Produce management reports, database |

**Stack:** Node.js 22 LTS or newer · Express 5 · EJS · MySQL 8.0.16+ (or MariaDB 10.5+) · tests with `node:test` and supertest.

## What works now

- **UC-14**: Menu management at `/admin/menu`. You can add, publish, edit, archive, restore and discard menu items, following the MenuItem state machine.
- **UC-16**: Management reports at `/admin/reports`. The Sales report shows gross item sales of Delivered orders by hub, brand and item for a date range (at most 12 months), with optional hub and brand filters, a chart, and Excel or PDF export. It only reads data and shows no customer details.
- **Shared JSON for other use cases:**
  - `GET /api/menu?hubId=1` shows what a customer can order at a hub.
  - `GET /api/hubs/workload` shows open orders against kitchen capacity.
  - `GET /api/health` checks the database.
- **Placeholder pages** at `/order`, `/order/track`, `/kitchen`, and `/shipper` keep the menu links working until each owner builds their screen.
- **Not built yet:** login and roles. Every page is open to anyone who can reach the app, which is fine on localhost for the demo.

## First-time setup

1. **Install the packages:**

   ```bash
   npm install
   ```

2. **Create a MySQL account for the app.** Run this once as root in MySQL Workbench or the `mysql` client:

   ```sql
   CREATE USER IF NOT EXISTS 'saigonbite'@'localhost' IDENTIFIED BY 'saigonbite';
   GRANT ALL PRIVILEGES ON saigonbite.*      TO 'saigonbite'@'localhost';
   GRANT ALL PRIVILEGES ON saigonbite_test.* TO 'saigonbite'@'localhost';
   FLUSH PRIVILEGES;
   ```

3. **Copy `.env.example` to `.env`** and change the password if you used a different one. `.env` is never committed.

4. **Create the tables and load the sample data.** Run this again whenever you want a clean demo:

   ```bash
   npm run db:reset
   ```

5. **Start the app:**

   ```bash
   npm start          # or: npm run dev  (restarts on every save)
   ```

   Open http://localhost:3000.

## Tests

```bash
npm test
```

- The tests use their own database, `saigonbite_test`. They rebuild it automatically and reload the sample data before every test, so your demo data is never touched.
- Each test is named after its test case ID in the report (section 5.1) and the workbook, for example `T14-07 name already used in the brand`.

| File | What it checks |
|---|---|
| `tests/uc14.test.js` | T14-01 to T14-16, plus the state-machine guards |
| `tests/uc16.test.js` | T16-01 to T16-12, plus the Report state-machine guards |
| `tests/api.test.js` | the shared JSON endpoints |
| `tests/domain.test.js` | the MenuItem state machine and Brand rules, with no database |

## Folders = packages in the package diagram (report 4.2)

| Layer | Folder | UC-14 example |
|---|---|---|
| View | `src/routes/` (HTTP) and `src/views/` (EJS screens) | `managementRoutes.js`, `views/management/*.ejs` = MenuManagementView |
| Application | `src/application/<area>/` | `management/MenuController.js` |
| Domain | `src/domain/<package>/` | `hubs_menus/MenuItem.js`, `Brand.js`, `Hub.js` |
| Data access | `src/dataaccess/` | `MenuItemDAO.js`, `BrandDAO.js`, `HubDAO.js` |
| Database | `db/` | `02_create_tables.sql`, `03_sample_data.sql` |

Two rules keep the layers clean:

- **Routes never contain SQL.** They call one controller method and show the result.
- **Domain classes never touch the database.** The state machine lives in the domain classes; for example, `MenuItem.publish()` refuses anything that is not a Draft.

The app itself is only Node.js. The two Python files are optional helper scripts for the report, and the app never runs them:

- `db/05_db_checks.py` replays the UC-14 and UC-16 scenarios directly on the sample data to check the expected results (report 5.1).
- `models/architecture/gen_pkg.py` generates the package diagram (report 4.2).

## Adding your use case (Thiện: UC-03, UC-04 · Tiến: UC-08, UC-10)

Copy the UC-14 pattern:

1. **Controller.** Create `src/application/<ordering|operations>/<Name>Controller.js` with one method per system operation in your SSD.
   - Example: `placeOrder(customerId, hubId, lines, paymentType)`.
   - Use `withTransaction()` from `src/config/db.js` when a step writes to more than one table.
2. **Domain classes.** Put the classes from your design class diagram in `src/domain/orders/`, `src/domain/delivery/` or `src/domain/customers/`.
   - State checks go here and throw `DomainError` with a clear message.
   - Order statuses are already defined in `src/domain/orders/OrderStatus.js`, exactly as in the database. Use those names.
3. **DAOs.** Put the SQL in `src/dataaccess/<Name>DAO.js`, one class per table group (OrderDAO, PaymentDAO, DeliveryDAO, CustomerDAO).
4. **Routes and screens.**
   - Create `src/routes/<orderingRoutes|operationsRoutes>.js` and your screens in `src/views/<ordering|operations>/`.
   - Register the router in `src/app.js`, then delete your entry from `src/routes/placeholderRoutes.js`.
5. **Tests.** Add `tests/uc03.test.js` (and so on), with one `test('T03-01 …')` per row of your test cases. Run `npm test` before every push.
6. **Shared data.**
   - The menu of a hub comes from `GET /api/menu?hubId=` or `CatalogService.getOrderableMenu()`.
   - Kitchen load comes from `CatalogService.getHubWorkload()`.
   - Do not copy that SQL.

Records that orders point to are never deleted. Use the status columns instead (assumption A-07).

## Git workflow

- One branch per use case: `uc03-place-order`, `uc08-prepare-order`, and so on.
- Make small commits from your **own** GitHub account; the contribution table is checked against the commit history.
- Open a pull request into `main` and ask one teammate to review it.
- Never commit `.env` or `node_modules/`.

---

Parts of this code were drafted with AI assistance and reviewed by the author named in each file header. Every use is logged in the AI Usage Log of the team workbook.
