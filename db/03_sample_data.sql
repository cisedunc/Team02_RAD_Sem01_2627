-- =====================================================================
-- SaigonBite OFDH - Team 02
-- 03_sample_data.sql  (report section 4.3.4 iii)
-- Fictional test data only (A-09: no real customer data).
-- Hubs, brands, staff, shippers, customers and vouchers are reference data that
-- use cases outside our six would create (A-11), so this script loads them.
-- Author: 522K0041 (Vương Đức Anh). AI-assisted draft (Claude, 2026-11-28),
-- reviewed and adapted by 522K0041; logged in the AI Usage Log.
-- =====================================================================

USE saigonbite;

-- ---------------------------------------------------------------- hubs, brands, menus (UC-14 data)
INSERT INTO hub (hub_id, name, address, district, kitchen_capacity, max_delivery_km, status) VALUES
 (1, 'Hub District 1', '45 Le Thanh Ton Street', 'District 1', 30, 5.0, 'Active'),
 (2, 'Hub District 7', '120 Nguyen Thi Thap Street', 'District 7', 20, 6.0, 'Active'),
 (3, 'Hub Thu Duc',    '9 Vo Van Ngan Street', 'Thu Duc', 15, 7.0, 'Inactive');   -- not open yet

INSERT INTO brand (brand_id, name, cuisine_type, status) VALUES
 (1, 'Pho Sai Gon',    'Vietnamese noodles', 'Active'),
 (2, 'Banh Mi Box',    'Vietnamese sandwiches', 'Active'),
 (3, 'Green Bowl',     'Salads', 'Active'),
 (4, 'Com Tam Corner', 'Broken rice', 'Archived');   -- archived brand: its items keep their own state

INSERT INTO hub_brand (hub_id, brand_id) VALUES
 (1, 1), (1, 2), (1, 4),
 (2, 1), (2, 3),
 (3, 3);

INSERT INTO menu_item (item_id, brand_id, name, description, price, status) VALUES
 (1, 1, 'Pho bo tai',       'Rare beef pho', 65000, 'Active'),     -- price raised from 60,000 on 26 Nov
 (2, 1, 'Pho ga',           'Chicken pho', 60000, 'Active'),
 (3, 1, 'Pho dac biet',     'Special pho with brisket and beef balls', 85000, 'Draft'),   -- not published yet
 (4, 2, 'Banh mi thit',     'Pork banh mi with pate', 35000, 'Active'),
 (5, 2, 'Banh mi chay',     'Vegetarian banh mi', 30000, 'Active'),
 (6, 2, 'Banh mi xiu mai',  'Meatball banh mi', 38000, 'Archived'),  -- archived after being ordered
 (7, 3, 'Spring roll bowl', 'Rice noodle salad with fresh spring rolls', 55000, 'Active'),
 (8, 3, 'Mango quinoa salad', 'Quinoa, mango, herbs and lime dressing', 69000, 'Active'),
 (9, 4, 'Com tam suon',     'Broken rice with grilled pork chop', 55000, 'Active');     -- hidden by its archived brand

-- Rows created when each item was published (one per active hub of the brand).
INSERT INTO hub_item_availability (hub_id, item_id, is_available, updated_at) VALUES
 (1, 1, TRUE,  '2026-11-01 08:00:00'), (2, 1, TRUE,  '2026-11-01 08:00:00'),
 (1, 2, TRUE,  '2026-11-01 08:00:00'), (2, 2, FALSE, '2026-11-28 11:15:00'),   -- sold out at Hub District 7 only
 (1, 4, TRUE,  '2026-11-01 08:00:00'),
 (1, 5, TRUE,  '2026-11-01 08:00:00'),
 (1, 6, TRUE,  '2026-11-01 08:00:00'),   -- kept after archiving (A-07)
 (2, 7, TRUE,  '2026-11-01 08:00:00'),
 (2, 8, TRUE,  '2026-11-01 08:00:00'),
 (1, 9, TRUE,  '2026-11-01 08:00:00');

-- ---------------------------------------------------------------- staff and shippers (reference data, A-11)
INSERT INTO kitchen_staff (staff_id, hub_id, full_name, phone) VALUES
 (1, 1, 'Nguyen Van An',  '0901000001'),
 (2, 1, 'Tran Thi Binh',  '0901000002'),
 (3, 2, 'Le Van Cuong',   '0901000003'),
 (4, 2, 'Pham Thi Dung',  '0901000004'),
 (5, 3, 'Hoang Van Em',   '0901000005');

INSERT INTO shipper (shipper_id, full_name, phone, vehicle_plate, status) VALUES
 (1, 'Do Minh Khoa',  '0902000001', '59X1-00001', 'Available'),
 (2, 'Vo Thanh Long', '0902000002', '59X1-00002', 'OnDelivery'),
 (3, 'Bui Van Nam',   '0902000003', '59X1-00003', 'Offline');

-- ---------------------------------------------------------------- customers (reference data, A-11)
INSERT INTO customer (customer_id, customer_type, full_name, registered_at, account_status) VALUES
 (1, 'Local',   'Ngo Thi Hoa',   '2026-11-02 09:12:00', 'Active'),
 (2, 'Local',   'Dang Quoc Huy', '2026-11-05 20:40:00', 'Active'),
 (3, 'Tourist', 'Emma Schmidt',  '2026-11-21 18:05:00', 'Active');

INSERT INTO local_customer (customer_id, mobile_phone) VALUES
 (1, '0911000001'),
 (2, '0911000002');

INSERT INTO foreign_tourist (customer_id, passport_number, nationality, email) VALUES
 (3, 'X0000001', 'German', 'emma.schmidt@example.com');

INSERT INTO delivery_address (address_id, customer_id, label, address_line, district, hotel_name, latitude, longitude) VALUES
 (1, 1, 'Home',   '23 Nguyen Trai Street',          'District 1', NULL, 10.768900, 106.692100),
 (2, 1, 'Office', '80 Ham Nghi Street',             'District 1', NULL, 10.771200, 106.703000),
 (3, 2, 'Home',   '15 Nguyen Luong Bang Street',    'District 7', NULL, 10.729500, 106.721800),
 (4, 3, 'Hotel',  '76 Le Lai Street',               'District 1', 'Lotus Garden Hotel', 10.770400, 106.694800);

INSERT INTO voucher (voucher_id, code, discount_type, discount_value, min_order_value, valid_from, valid_to, status) VALUES
 (1, 'WELCOME10', 'Percent', 10,    100000, '2026-11-01', '2026-12-31', 'Active'),
 (2, 'QUIET15K',  'Fixed',   15000,  80000, '2026-11-01', '2026-12-31', 'Active'),   -- quiet-hub incentive (A-05)
 (3, 'OCT20',     'Percent', 20,         0, '2026-10-01', '2026-10-31', 'Expired');

-- ---------------------------------------------------------------- orders in every important state
-- total_amount and line_total are generated, so they are not inserted.
INSERT INTO orders (order_id, customer_id, hub_id, address_id, voucher_id, placed_at, status,
                    subtotal, delivery_fee, discount_amount, cancel_reason) VALUES
 (1, 1, 1, 1, 1,    '2026-11-20 11:45:00', 'Delivered', 165000, 15000, 16500, NULL),
 (2, 3, 1, 4, NULL, '2026-11-21 18:30:00', 'Delivered', 106000, 12000,     0, NULL),
 (3, 2, 2, 3, 2,    '2026-11-22 12:10:00', 'Delivered', 124000, 18000, 15000, NULL),
 (4, 1, 1, 2, NULL, '2026-11-27 11:30:00', 'Cancelled',  60000, 15000,     0, 'Customer cancelled before confirmation'),
 (5, 2, 2, 3, NULL, '2026-11-28 12:00:00', 'Failed',     65000, 18000,     0, NULL),
 (6, 3, 1, 4, NULL, '2026-11-28 18:40:00', 'Preparing', 135000, 12000,     0, NULL),
 (7, 1, 1, 1, NULL, '2026-11-28 18:55:00', 'Placed',    120000, 15000,     0, NULL),
 (8, 2, 2, 3, NULL, '2026-11-25 19:10:00', 'Delivered', 180000, 18000,     0, NULL);

INSERT INTO order_line (order_id, item_id, quantity, unit_price, note) VALUES
 (1, 1, 2, 65000, 'Less onion'),
 (1, 4, 1, 35000, NULL),
 (2, 6, 2, 38000, NULL),          -- item archived later; the order still shows it
 (2, 5, 1, 30000, 'No chili'),
 (3, 7, 1, 55000, NULL),
 (3, 8, 1, 69000, NULL),
 (4, 2, 1, 60000, NULL),
 (5, 1, 1, 65000, NULL),
 (6, 1, 1, 65000, NULL),
 (6, 4, 2, 35000, NULL),
 (7, 2, 2, 60000, NULL),
 (8, 1, 3, 60000, NULL);          -- price frozen at 60,000 although the menu price is now 65,000

-- ---------------------------------------------------------------- payments
INSERT INTO payment (payment_id, order_id, payment_type, amount, status, created_at) VALUES
 (1, 1, 'Online', 163500, 'Paid',      '2026-11-20 11:45:30'),
 (2, 2, 'Online', 118000, 'Paid',      '2026-11-21 18:31:00'),
 (3, 3, 'Cash',   127000, 'Paid',      '2026-11-22 12:10:30'),
 (4, 4, 'Cash',    75000, 'Cancelled', '2026-11-27 11:30:30'),
 (5, 5, 'Cash',    83000, 'Cancelled', '2026-11-28 12:00:30'),   -- delivery failed, nothing collected
 (6, 6, 'Online', 147000, 'Failed',    '2026-11-28 18:40:30'),   -- card declined
 (7, 6, 'Online', 147000, 'Paid',      '2026-11-28 18:42:00'),   -- second attempt succeeded
 (8, 7, 'Cash',   135000, 'Pending',   '2026-11-28 18:55:30'),
 (9, 8, 'Online', 198000, 'Paid',      '2026-11-25 19:10:40');

INSERT INTO online_payment (payment_id, provider, method, transaction_ref, paid_at) VALUES
 (1, 'VNPay',  'Domestic ATM card',    'VNP-20261120-0001', '2026-11-20 11:46:10'),
 (2, 'Stripe', 'Visa card',            'STR-20261121-0001', '2026-11-21 18:31:40'),
 (6, 'Stripe', 'Mastercard',           'STR-20261128-0001', NULL),   -- declined, so no paid_at
 (7, 'Stripe', 'Visa card',            'STR-20261128-0002', '2026-11-28 18:42:30'),
 (9, 'MoMo',   'MoMo e-wallet',        'MOMO-20261125-0001', '2026-11-25 19:11:05');

INSERT INTO cash_payment (payment_id, shipper_id, collected_at) VALUES
 (3, 1,    '2026-11-22 12:58:00'),
 (4, NULL, NULL),
 (5, NULL, NULL),
 (8, NULL, NULL);

-- ---------------------------------------------------------------- deliveries
INSERT INTO delivery (delivery_id, order_id, shipper_id, distance_km, assigned_at, picked_up_at, delivered_at, status, failure_reason) VALUES
 (1, 1, 1, 2.10, '2026-11-20 12:05:00', '2026-11-20 12:15:00', '2026-11-20 12:30:00', 'Delivered', NULL),
 (2, 2, 2, 1.20, '2026-11-21 18:50:00', '2026-11-21 19:00:00', '2026-11-21 19:12:00', 'Delivered', NULL),
 (3, 3, 1, 3.40, '2026-11-22 12:30:00', '2026-11-22 12:40:00', '2026-11-22 12:58:00', 'Delivered', NULL),
 (4, 5, 2, 3.40, '2026-11-28 12:20:00', '2026-11-28 12:30:00', NULL,                  'Failed', 'Customer did not answer the phone'),
 (5, 8, 1, 3.40, '2026-11-25 19:25:00', '2026-11-25 19:35:00', '2026-11-25 19:55:00', 'Delivered', NULL);
