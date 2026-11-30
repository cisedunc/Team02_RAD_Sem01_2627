"""Database-level checks for the UC-14 and UC-16 test cases (report 5.1).

Each check runs in its own transaction and is rolled back, so the sample data
stays unchanged. It proves the expected results in the test table are what the
database actually produces; the system tests themselves are run through the app.

Run after 01-03:  python3 05_db_checks.py
Author: 522K0041. AI-assisted draft (Claude, 2026-11-29), reviewed by 522K0041.
"""
import subprocess

def run(sql):
    """Run SQL in one session inside a rolled-back transaction. Returns (ok, output)."""
    p = subprocess.run(['mariadb', '-N', '-B', 'saigonbite'],
                       input=f'START TRANSACTION;\n{sql}\nROLLBACK;\n',
                       capture_output=True, text=True)
    return p.returncode == 0, (p.stdout + p.stderr).strip()

ADD = ("INSERT INTO menu_item (brand_id, name, description, price) "
       "SELECT {b}, '{n}', 'Test item', {p} FROM brand WHERE brand_id = {b} AND status = 'Active';"
       "SET @id = LAST_INSERT_ID();")
PUBLISH = ("UPDATE menu_item SET status = 'Active' WHERE item_id = @id AND status = 'Draft' AND EXISTS "
           "(SELECT 1 FROM hub_brand hb JOIN hub h ON h.hub_id = hb.hub_id WHERE hb.brand_id = {b} AND h.status = 'Active');"
           "INSERT INTO hub_item_availability (hub_id, item_id) SELECT hb.hub_id, @id FROM hub_brand hb "
           "JOIN hub h ON h.hub_id = hb.hub_id JOIN menu_item m ON m.item_id = @id "
           "WHERE hb.brand_id = {b} AND h.status = 'Active' AND m.status = 'Active';")
SALES = ("SELECT COALESCE(SUM(ol.line_total), 0) FROM orders o JOIN order_line ol USING (order_id) "
         "JOIN menu_item m USING (item_id) WHERE o.status = 'Delivered' "
         "AND o.placed_at >= '{f}' AND o.placed_at < DATE_ADD('{t}', INTERVAL 1 DAY) {extra};")

CHECKS = [
    # --- UC-14
    ('T14-01 add item -> Draft, not orderable',
     ADD.format(b=1, n='Pho tom', p=75000) +
     "SELECT status, (SELECT COUNT(*) FROM v_orderable_menu WHERE item_id = @id) FROM menu_item WHERE item_id = @id;",
     'Draft\t0'),
    ('T14-02 publish -> Active, one row per active hub (2)',
     ADD.format(b=1, n='Pho tom', p=75000) + PUBLISH.format(b=1) +
     "SELECT m.status, COUNT(h.hub_id), GROUP_CONCAT(h.hub_id ORDER BY h.hub_id) FROM menu_item m "
     "LEFT JOIN hub_item_availability h ON h.item_id = m.item_id WHERE m.item_id = @id GROUP BY m.status;",
     'Active\t2\t1,2'),
    ('T14-03 publish skips the inactive hub',
     ADD.format(b=3, n='Papaya salad', p=59000) + PUBLISH.format(b=3) +
     "SELECT GROUP_CONCAT(hub_id) FROM hub_item_availability WHERE item_id = @id;",
     '2'),
    ('T14-04 no active hub -> publish refused, stays Draft',
     "UPDATE hub SET status = 'Inactive' WHERE hub_id = 2;" + ADD.format(b=3, n='Papaya salad', p=59000) +
     PUBLISH.format(b=3) +
     "SELECT status, (SELECT COUNT(*) FROM hub_item_availability WHERE item_id = @id) FROM menu_item WHERE item_id = @id;",
     'Draft\t0'),
    ('T14-05 price 0 rejected',
     "INSERT INTO menu_item (brand_id, name, description, price) VALUES (1, 'Pho free', 'x', 0);", 'ERROR'),
    ('T14-06 duplicate name in the same brand rejected',
     "INSERT INTO menu_item (brand_id, name, description, price) VALUES (1, 'Pho ga', 'x', 50000);", 'ERROR'),
    ('T14-07 same name in another brand accepted',
     ADD.format(b=2, n='Pho ga', p=50000) + "SELECT status FROM menu_item WHERE item_id = @id;", 'Draft'),
    ('T14-08 brand not Active -> nothing added',
     ADD.format(b=4, n='Com tam bi', p=50000) + "SELECT ROW_COUNT();", '0'),
    ('T14-09 price change leaves old order lines unchanged',
     "UPDATE menu_item SET price = 70000 WHERE item_id = 1;"
     "SELECT GROUP_CONCAT(unit_price ORDER BY order_id) FROM order_line WHERE item_id = 1;",
     '65000.00,65000.00,65000.00,60000.00'),
    ('T14-10 archive -> hidden, availability kept, old order still shows it',
     "UPDATE menu_item SET status = 'Archived' WHERE item_id = 4 AND status = 'Active';"
     "SELECT (SELECT COUNT(*) FROM v_orderable_menu WHERE item_id = 4), "
     "(SELECT COUNT(*) FROM hub_item_availability WHERE item_id = 4), "
     "(SELECT COUNT(*) FROM order_line WHERE item_id = 4);",
     '0\t1\t2'),
    ('T14-11 restore archived item of an Active brand',
     "UPDATE menu_item m JOIN brand b USING (brand_id) SET m.status = 'Active' "
     "WHERE m.item_id = 6 AND m.status = 'Archived' AND b.status = 'Active';"
     "SELECT COUNT(*) FROM v_orderable_menu WHERE item_id = 6 AND hub_id = 1;",
     '1'),
    ('T14-12 restore refused when the brand is Archived',
     "UPDATE menu_item SET status = 'Archived' WHERE item_id = 9;"
     "UPDATE menu_item m JOIN brand b USING (brand_id) SET m.status = 'Active' "
     "WHERE m.item_id = 9 AND m.status = 'Archived' AND b.status = 'Active';"
     "SELECT status FROM menu_item WHERE item_id = 9;",
     'Archived'),
    ('T14-13 archived brand hides its Active item',
     "SELECT m.status, b.status, (SELECT COUNT(*) FROM v_orderable_menu WHERE item_id = 9) "
     "FROM menu_item m JOIN brand b USING (brand_id) WHERE m.item_id = 9;",
     'Active\tArchived\t0'),
    ('T14-14 discard a Draft never ordered',
     "DELETE FROM menu_item WHERE item_id = 3 AND status = 'Draft' "
     "AND NOT EXISTS (SELECT 1 FROM order_line WHERE item_id = 3);"
     "SELECT COUNT(*) FROM menu_item WHERE item_id = 3;",
     '0'),
    ('T14-15 ordered item cannot be deleted',
     "DELETE FROM menu_item WHERE item_id = 6;", 'ERROR'),
    # --- UC-16
    ('T16-01 November, all hubs and brands', SALES.format(f='2026-11-01', t='2026-11-30', extra=''), '575000.00'),
    ('T16-02 filter Hub District 7', SALES.format(f='2026-11-01', t='2026-11-30', extra='AND o.hub_id = 2'), '304000.00'),
    ('T16-03 filter brand Pho Sai Gon', SALES.format(f='2026-11-01', t='2026-11-30', extra='AND m.brand_id = 1'), '310000.00'),
    ('T16-04 archived item still counted',
     SALES.format(f='2026-11-01', t='2026-11-30', extra='AND m.item_id = 6'), '76000.00'),
    ('T16-05 gross sales, not order total (order 1)',
     SALES.format(f='2026-11-20', t='2026-11-20', extra='') +
     "SELECT total_amount FROM orders WHERE order_id = 1;", '165000.00\n163500.00'),
    ('T16-06 one day, end date inclusive', SALES.format(f='2026-11-21', t='2026-11-21', extra=''), '106000.00'),
    ('T16-07 no delivered orders in October -> empty', SALES.format(f='2026-10-01', t='2026-10-31', extra=''), '0.00'),
    ('T16-08 report changes nothing',
     "SELECT COUNT(*), SUM(status = 'Delivered') FROM orders;" + SALES.format(f='2026-11-01', t='2026-11-30', extra='') +
     "SELECT COUNT(*), SUM(status = 'Delivered') FROM orders;",
     '8\t4\n575000.00\n8\t4'),
]

if __name__ == '__main__':
    passed = 0
    for name, sql, expected in CHECKS:
        ok, out = run(sql)
        got = 'ERROR' if not ok else out
        good = got == expected
        passed += good
        print(f"{'PASS' if good else 'FAIL'}  {name}" + ('' if good else f'\n      expected {expected!r}, got {got!r}'))
    print(f'\n{passed}/{len(CHECKS)} checks passed')
