-- =====================================================================
-- SaigonBite OFDH - Team 02
-- 04_use_case_queries.sql  (report sections 4.3.2 and 4.3.5)
-- The SQL behind the data-access methods of UC-14 and UC-16, plus two
-- read queries the other use cases share. Everything runs inside a
-- transaction that is rolled back, so the sample data stays unchanged.
-- Author: 522K0041 (Vương Đức Anh). AI-assisted draft (Claude, 2026-11-28),
-- reviewed and adapted by 522K0041; logged in the AI Usage Log.
-- =====================================================================

USE saigonbite;
START TRANSACTION;

-- ---------------------------------------------------------------- UC-14 Manage brands and menu items
-- MenuItemDAO.save(item): addMenuItem(brandID, name, description, price) -> status Draft
-- Fails on uq_menu_item_name (exception 3b) or ck_menu_item_price (exception 3a).
SET @brand_id = 1;
INSERT INTO menu_item (brand_id, name, description, price)        -- status defaults to Draft
SELECT @brand_id, 'Pho tom', 'Shrimp pho with fresh herbs', 75000
FROM brand WHERE brand_id = @brand_id AND status = 'Active';      -- pre-condition: brand is Active
SET @item_id = LAST_INSERT_ID();

-- Brand.getActiveHubs(): guard [brand has an active hub]
SELECT h.hub_id, h.name
FROM hub_brand hb JOIN hub h ON h.hub_id = hb.hub_id
WHERE hb.brand_id = @brand_id AND h.status = 'Active';

-- MenuItem.publish(hubs): Draft -> Active and one availability row per active hub
UPDATE menu_item SET status = 'Active'
WHERE item_id = @item_id AND status = 'Draft'
  AND EXISTS (SELECT 1 FROM hub_brand hb JOIN hub h ON h.hub_id = hb.hub_id
              WHERE hb.brand_id = @brand_id AND h.status = 'Active');
INSERT INTO hub_item_availability (hub_id, item_id, is_available)
SELECT hb.hub_id, @item_id, TRUE
FROM hub_brand hb JOIN hub h ON h.hub_id = hb.hub_id
WHERE hb.brand_id = @brand_id AND h.status = 'Active';

-- updateMenuItem: a new price only affects new orders, because order_line keeps its own unit_price
UPDATE menu_item SET price = 78000 WHERE item_id = @item_id AND status IN ('Draft','Active');

-- archiveMenuItem: Active -> Archived (availability rows are kept)
UPDATE menu_item SET status = 'Archived' WHERE item_id = @item_id AND status = 'Active';

-- restoreMenuItem: Archived -> Active, guard [brand Active]
UPDATE menu_item m JOIN brand b ON b.brand_id = m.brand_id
SET m.status = 'Active'
WHERE m.item_id = @item_id AND m.status = 'Archived' AND b.status = 'Active';

-- discardMenuItem: only a Draft item that no order references (item 3 in the sample data)
DELETE FROM menu_item
WHERE item_id = 3 AND status = 'Draft'
  AND NOT EXISTS (SELECT 1 FROM order_line ol WHERE ol.item_id = 3);

-- ---------------------------------------------------------------- UC-16 Produce management reports
-- OrderDAO.sumDeliveredLines(from, to, hubIDs, brandIDs): gross item sales of Delivered
-- orders placed in the range, before delivery fee and voucher discount (A-12).
SET @from = '2026-11-01', @to = '2026-11-30';
SELECT h.name  AS hub,
       b.name  AS brand,
       m.name  AS item,
       SUM(ol.quantity)   AS quantity,
       SUM(ol.line_total) AS revenue
FROM orders o
JOIN order_line ol ON ol.order_id = o.order_id
JOIN menu_item  m  ON m.item_id   = ol.item_id
JOIN brand      b  ON b.brand_id  = m.brand_id
JOIN hub        h  ON h.hub_id    = o.hub_id
WHERE o.status = 'Delivered'
  AND o.placed_at >= @from
  AND o.placed_at <  DATE_ADD(@to, INTERVAL 1 DAY)
  -- optional filters: AND o.hub_id IN (...) AND b.brand_id IN (...)
GROUP BY h.name, b.name, m.name
ORDER BY revenue DESC;

-- SalesReport./grandTotal
SELECT SUM(ol.line_total) AS grand_total
FROM orders o JOIN order_line ol ON ol.order_id = o.order_id
WHERE o.status = 'Delivered'
  AND o.placed_at >= @from AND o.placed_at < DATE_ADD(@to, INTERVAL 1 DAY);

-- ---------------------------------------------------------------- shared reads
-- UC-03: what the customer can order at Hub District 7
SELECT * FROM v_orderable_menu WHERE hub_id = 2 ORDER BY brand_name, item_name;

-- UC-03 / UC-08: busy-kitchen rule
SELECT * FROM v_hub_workload;

ROLLBACK;
