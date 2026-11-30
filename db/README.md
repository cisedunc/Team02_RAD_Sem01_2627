# SaigonBite database (Team 02)

Easiest way, from the project folder (uses the account in `.env`):

    npm run db:reset        # drops and recreates every table and view, then loads 03_sample_data.sql

`npm test` does the same on its own database (`saigonbite_test`), so tests never touch your demo data.

Or run the scripts by hand, in this order (MySQL 8.0.16+ or MariaDB 10.5+):

    mysql -u root -p < 01_create_database.sql
    mysql -u root -p < 02_create_tables.sql
    mysql -u root -p < 03_sample_data.sql
    mysql -u root -p < 04_use_case_queries.sql   # demo queries, rolled back at the end

- 18 tables, one per persistent class of the domain model, plus the views
  v_orderable_menu (what a customer can order at a hub) and v_hub_workload.
- Order statuses: Placed, Confirmed, Rejected, Preparing, Ready, PickedUp,
  Delivered, Cancelled, Failed (must match the Order state machine, UC-08).
- Sample data covers every order state, a price change (order 8 keeps the old
  price), an archived item still shown on an old order, a declined card retried,
  and cash collected by a shipper.
- erd.png is generated from the created database (source: erd.mmd).

Author: 522K0041. AI-assisted draft (Claude, 2026-11-28), reviewed and adapted by 522K0041.
