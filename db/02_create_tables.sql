-- =====================================================================
-- SaigonBite OFDH - Team 02
-- 02_create_tables.sql  (report section 4.3.4 ii)
-- One table per persistent class of the domain model (report 2.1.7).
-- Author: 522K0041 (Vương Đức Anh). AI-assisted draft (Claude, 2026-11-28),
-- reviewed and adapted by 522K0041; logged in the AI Usage Log.
--
-- Mapping rules (report 4.3.1)
--   * Class            -> table; attribute -> column (camelCase -> snake_case)
--   * Generalization   -> one table per class; the subclass table shares the
--                         primary key of the superclass table (Customer, Payment)
--   * Association      -> foreign key on the "many" side
--   * Many-to-many     -> link table (hub_brand)
--   * Association class-> table whose key is the two foreign keys
--                         (order_line, hub_item_availability)
--   * Derived attribute-> generated column, never typed in (/totalAmount, /lineTotal)
--   * Records that orders refer to are archived through status, never deleted
--     (A-07), so those foreign keys are ON DELETE RESTRICT.
-- =====================================================================

USE saigonbite;

-- ---------------------------------------------------------------- hubs and menus
CREATE TABLE hub (
  hub_id            INT           NOT NULL AUTO_INCREMENT,
  name              VARCHAR(100)  NOT NULL,
  address           VARCHAR(255)  NOT NULL,
  district          VARCHAR(50)   NOT NULL,
  kitchen_capacity  INT           NOT NULL,              -- open orders a hub can handle at once (A-05)
  max_delivery_km   DECIMAL(4,1)  NOT NULL,              -- A-04
  status            ENUM('Active','Inactive') NOT NULL DEFAULT 'Active',
  CONSTRAINT pk_hub PRIMARY KEY (hub_id),
  CONSTRAINT uq_hub_name UNIQUE (name),
  CONSTRAINT ck_hub_capacity CHECK (kitchen_capacity > 0),
  CONSTRAINT ck_hub_max_km   CHECK (max_delivery_km > 0)
);

CREATE TABLE brand (
  brand_id      INT           NOT NULL AUTO_INCREMENT,
  name          VARCHAR(100)  NOT NULL,
  cuisine_type  VARCHAR(50)   NOT NULL,
  status        ENUM('Active','Archived') NOT NULL DEFAULT 'Active',
  CONSTRAINT pk_brand PRIMARY KEY (brand_id),
  CONSTRAINT uq_brand_name UNIQUE (name)
);

-- Hub 1..* -- 1..* Brand ("cooks for")
CREATE TABLE hub_brand (
  hub_id    INT NOT NULL,
  brand_id  INT NOT NULL,
  CONSTRAINT pk_hub_brand PRIMARY KEY (hub_id, brand_id),
  CONSTRAINT fk_hub_brand_hub   FOREIGN KEY (hub_id)   REFERENCES hub (hub_id)     ON DELETE RESTRICT,
  CONSTRAINT fk_hub_brand_brand FOREIGN KEY (brand_id) REFERENCES brand (brand_id) ON DELETE RESTRICT
);

-- Brand 1 <>-- 0..* MenuItem (composition; the item never moves to another brand)
CREATE TABLE menu_item (
  item_id      INT            NOT NULL AUTO_INCREMENT,
  brand_id     INT            NOT NULL,
  name         VARCHAR(100)   NOT NULL,
  description  VARCHAR(500)   NOT NULL,
  price        DECIMAL(12,2)  NOT NULL,                  -- VND
  status       ENUM('Draft','Active','Archived') NOT NULL DEFAULT 'Draft',  -- MenuItem state machine
  CONSTRAINT pk_menu_item PRIMARY KEY (item_id),
  CONSTRAINT uq_menu_item_name UNIQUE (brand_id, name),  -- UC-14 exception 3b
  CONSTRAINT fk_menu_item_brand FOREIGN KEY (brand_id) REFERENCES brand (brand_id) ON DELETE RESTRICT,
  CONSTRAINT ck_menu_item_price CHECK (price > 0)        -- UC-14 exception 3a
);

-- Association class HubItemAvailability on Hub -- MenuItem
CREATE TABLE hub_item_availability (
  hub_id        INT       NOT NULL,
  item_id       INT       NOT NULL,
  is_available  BOOLEAN   NOT NULL DEFAULT TRUE,
  updated_at    DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_hub_item_availability PRIMARY KEY (hub_id, item_id),
  CONSTRAINT fk_hia_hub  FOREIGN KEY (hub_id)  REFERENCES hub (hub_id)        ON DELETE RESTRICT,
  CONSTRAINT fk_hia_item FOREIGN KEY (item_id) REFERENCES menu_item (item_id) ON DELETE CASCADE
  -- CASCADE only matters for discarding a Draft item, which has no rows yet
);

-- ---------------------------------------------------------------- staff
-- Hub 1 -- 1..* KitchenStaff
CREATE TABLE kitchen_staff (
  staff_id   INT          NOT NULL AUTO_INCREMENT,
  hub_id     INT          NOT NULL,
  full_name  VARCHAR(100) NOT NULL,
  phone      VARCHAR(15)  NOT NULL,
  CONSTRAINT pk_kitchen_staff PRIMARY KEY (staff_id),
  CONSTRAINT uq_kitchen_staff_phone UNIQUE (phone),
  CONSTRAINT fk_kitchen_staff_hub FOREIGN KEY (hub_id) REFERENCES hub (hub_id) ON DELETE RESTRICT
);

CREATE TABLE shipper (
  shipper_id     INT          NOT NULL AUTO_INCREMENT,
  full_name      VARCHAR(100) NOT NULL,
  phone          VARCHAR(15)  NOT NULL,
  vehicle_plate  VARCHAR(15)  NOT NULL,
  status         ENUM('Available','OnDelivery','Offline') NOT NULL DEFAULT 'Offline',
  CONSTRAINT pk_shipper PRIMARY KEY (shipper_id),
  CONSTRAINT uq_shipper_phone UNIQUE (phone),
  CONSTRAINT uq_shipper_plate UNIQUE (vehicle_plate)
);

-- ---------------------------------------------------------------- customers
-- Customer {abstract}: every row is exactly one LocalCustomer or one ForeignTourist;
-- customer_type says which subclass table holds the rest of the row.
CREATE TABLE customer (
  customer_id     INT           NOT NULL AUTO_INCREMENT,
  customer_type   ENUM('Local','Tourist') NOT NULL,
  full_name       VARCHAR(100)  NOT NULL,
  registered_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  account_status  ENUM('Active','Locked','Closed') NOT NULL DEFAULT 'Active',
  CONSTRAINT pk_customer PRIMARY KEY (customer_id)
);

CREATE TABLE local_customer (
  customer_id   INT          NOT NULL,
  mobile_phone  VARCHAR(10)  NOT NULL,
  CONSTRAINT pk_local_customer PRIMARY KEY (customer_id),
  CONSTRAINT uq_local_customer_phone UNIQUE (mobile_phone),
  CONSTRAINT fk_local_customer FOREIGN KEY (customer_id) REFERENCES customer (customer_id) ON DELETE CASCADE,
  CONSTRAINT ck_local_customer_phone CHECK (mobile_phone REGEXP '^0[0-9]{9}$')   -- Vietnamese mobile number
);

CREATE TABLE foreign_tourist (
  customer_id      INT           NOT NULL,
  passport_number  VARCHAR(20)   NOT NULL,
  nationality      VARCHAR(50)   NOT NULL,
  email            VARCHAR(120)  NOT NULL,
  CONSTRAINT pk_foreign_tourist PRIMARY KEY (customer_id),
  CONSTRAINT uq_foreign_tourist_passport UNIQUE (nationality, passport_number),
  CONSTRAINT uq_foreign_tourist_email UNIQUE (email),
  CONSTRAINT fk_foreign_tourist FOREIGN KEY (customer_id) REFERENCES customer (customer_id) ON DELETE CASCADE
);

-- Customer 1 <>-- 0..* DeliveryAddress (composition)
CREATE TABLE delivery_address (
  address_id    INT            NOT NULL AUTO_INCREMENT,
  customer_id   INT            NOT NULL,
  label         VARCHAR(30)    NOT NULL,                -- Home, Office, Hotel ...
  address_line  VARCHAR(255)   NOT NULL,
  district      VARCHAR(50)    NOT NULL,
  hotel_name    VARCHAR(100)   NULL,                    -- [0..1], tourists
  latitude      DECIMAL(9,6)   NOT NULL,
  longitude     DECIMAL(9,6)   NOT NULL,
  CONSTRAINT pk_delivery_address PRIMARY KEY (address_id),
  CONSTRAINT fk_delivery_address_customer FOREIGN KEY (customer_id) REFERENCES customer (customer_id) ON DELETE CASCADE
);

CREATE TABLE voucher (
  voucher_id       INT            NOT NULL AUTO_INCREMENT,
  code             VARCHAR(20)    NOT NULL,
  discount_type    ENUM('Percent','Fixed') NOT NULL,
  discount_value   DECIMAL(12,2)  NOT NULL,
  min_order_value  DECIMAL(12,2)  NOT NULL DEFAULT 0,
  valid_from       DATE           NOT NULL,
  valid_to         DATE           NOT NULL,
  status           ENUM('Active','Expired','Disabled') NOT NULL DEFAULT 'Active',
  CONSTRAINT pk_voucher PRIMARY KEY (voucher_id),
  CONSTRAINT uq_voucher_code UNIQUE (code),
  CONSTRAINT ck_voucher_value   CHECK (discount_value > 0),
  CONSTRAINT ck_voucher_percent CHECK (discount_type <> 'Percent' OR discount_value <= 100),
  CONSTRAINT ck_voucher_dates   CHECK (valid_to >= valid_from)
);

-- ---------------------------------------------------------------- orders
-- "order" is a reserved word in SQL, so the table is called orders.
CREATE TABLE orders (
  order_id         INT            NOT NULL AUTO_INCREMENT,
  customer_id      INT            NOT NULL,             -- Customer 1 -- 0..* Order
  hub_id           INT            NOT NULL,             -- Hub 1 -- 0..* Order
  address_id       INT            NOT NULL,             -- delivered to 1 DeliveryAddress
  voucher_id       INT            NULL,                 -- 0..1 Voucher per order (A-03)
  placed_at        DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status           ENUM('Placed','Confirmed','Rejected','Preparing','Ready',
                        'PickedUp','Delivered','Cancelled','Failed')
                                  NOT NULL DEFAULT 'Placed',   -- Order state machine (UC-08)
  subtotal         DECIMAL(12,2)  NOT NULL,
  delivery_fee     DECIMAL(12,2)  NOT NULL DEFAULT 0,
  discount_amount  DECIMAL(12,2)  NOT NULL DEFAULT 0,
  total_amount     DECIMAL(12,2)  AS (subtotal + delivery_fee - discount_amount) VIRTUAL,  -- /totalAmount
  cancel_reason    VARCHAR(255)   NULL,                 -- [0..1]
  CONSTRAINT pk_orders PRIMARY KEY (order_id),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customer (customer_id)        ON DELETE RESTRICT,
  CONSTRAINT fk_orders_hub      FOREIGN KEY (hub_id)      REFERENCES hub (hub_id)                  ON DELETE RESTRICT,
  CONSTRAINT fk_orders_address  FOREIGN KEY (address_id)  REFERENCES delivery_address (address_id) ON DELETE RESTRICT,
  CONSTRAINT fk_orders_voucher  FOREIGN KEY (voucher_id)  REFERENCES voucher (voucher_id)          ON DELETE RESTRICT,
  CONSTRAINT ck_orders_amounts  CHECK (subtotal >= 0 AND delivery_fee >= 0
                                       AND discount_amount >= 0 AND discount_amount <= subtotal),
  CONSTRAINT ck_orders_reason   CHECK (status NOT IN ('Cancelled','Rejected') OR cancel_reason IS NOT NULL)
);
CREATE INDEX ix_orders_hub_status ON orders (hub_id, status);   -- kitchen queue (UC-08), hub workload
CREATE INDEX ix_orders_placed_at  ON orders (placed_at);         -- sales report date filter (UC-16)

-- Association class OrderLine on Order -- MenuItem
CREATE TABLE order_line (
  order_id    INT            NOT NULL,
  item_id     INT            NOT NULL,
  quantity    INT            NOT NULL,
  unit_price  DECIMAL(12,2)  NOT NULL,                  -- copied from menu_item.price when the order is placed
  note        VARCHAR(255)   NULL,                      -- [0..1]
  line_total  DECIMAL(12,2)  AS (quantity * unit_price) VIRTUAL,  -- /lineTotal
  CONSTRAINT pk_order_line PRIMARY KEY (order_id, item_id),
  CONSTRAINT fk_order_line_order FOREIGN KEY (order_id) REFERENCES orders (order_id)    ON DELETE CASCADE,
  CONSTRAINT fk_order_line_item  FOREIGN KEY (item_id)  REFERENCES menu_item (item_id) ON DELETE RESTRICT,
  CONSTRAINT ck_order_line_qty   CHECK (quantity > 0),
  CONSTRAINT ck_order_line_price CHECK (unit_price > 0)
);

-- ---------------------------------------------------------------- payments
-- Payment {abstract}: Order 1 -- 0..* Payment (a failed online attempt can be retried)
CREATE TABLE payment (
  payment_id    INT            NOT NULL AUTO_INCREMENT,
  order_id      INT            NOT NULL,
  payment_type  ENUM('Cash','Online') NOT NULL,
  amount        DECIMAL(12,2)  NOT NULL,
  status        ENUM('Pending','Paid','Failed','Cancelled') NOT NULL DEFAULT 'Pending',
  created_at    DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_payment PRIMARY KEY (payment_id),
  CONSTRAINT fk_payment_order FOREIGN KEY (order_id) REFERENCES orders (order_id) ON DELETE RESTRICT,
  CONSTRAINT ck_payment_amount CHECK (amount > 0)
);

-- CashPayment: created as Pending in UC-03, collected by a shipper in UC-10
CREATE TABLE cash_payment (
  payment_id    INT       NOT NULL,
  shipper_id    INT       NULL,                         -- Shipper 0..1 -- 0..* CashPayment
  collected_at  DATETIME  NULL,                         -- [0..1]
  CONSTRAINT pk_cash_payment PRIMARY KEY (payment_id),
  CONSTRAINT fk_cash_payment         FOREIGN KEY (payment_id) REFERENCES payment (payment_id) ON DELETE CASCADE,
  CONSTRAINT fk_cash_payment_shipper FOREIGN KEY (shipper_id) REFERENCES shipper (shipper_id) ON DELETE RESTRICT
);

CREATE TABLE online_payment (
  payment_id       INT          NOT NULL,
  provider         VARCHAR(50)  NOT NULL,               -- A-06
  method           VARCHAR(30)  NOT NULL,               -- local and tourist options differ
  transaction_ref  VARCHAR(64)  NOT NULL,               -- provider reference, also for a declined attempt
  paid_at          DATETIME     NULL,                   -- [0..1], none until paid
  CONSTRAINT pk_online_payment PRIMARY KEY (payment_id),
  CONSTRAINT uq_online_payment_ref UNIQUE (transaction_ref),
  CONSTRAINT fk_online_payment FOREIGN KEY (payment_id) REFERENCES payment (payment_id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------- delivery
-- Order 1 -- 0..1 Delivery (created when a shipper accepts the order); Shipper 1 -- 0..* Delivery
CREATE TABLE delivery (
  delivery_id     INT           NOT NULL AUTO_INCREMENT,
  order_id        INT           NOT NULL,
  shipper_id      INT           NOT NULL,
  distance_km     DECIMAL(5,2)  NOT NULL,               -- fee depends on distance (A-04)
  assigned_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  picked_up_at    DATETIME      NULL,                   -- [0..1]
  delivered_at    DATETIME      NULL,                   -- [0..1]
  status          ENUM('Assigned','PickedUp','Delivered','Failed') NOT NULL DEFAULT 'Assigned',
  failure_reason  VARCHAR(255)  NULL,                   -- [0..1]
  CONSTRAINT pk_delivery PRIMARY KEY (delivery_id),
  CONSTRAINT uq_delivery_order UNIQUE (order_id),       -- at most one delivery per order
  CONSTRAINT fk_delivery_order   FOREIGN KEY (order_id)   REFERENCES orders (order_id)     ON DELETE RESTRICT,
  CONSTRAINT fk_delivery_shipper FOREIGN KEY (shipper_id) REFERENCES shipper (shipper_id) ON DELETE RESTRICT,
  CONSTRAINT ck_delivery_km        CHECK (distance_km >= 0),
  CONSTRAINT ck_delivery_failed    CHECK (status <> 'Failed' OR failure_reason IS NOT NULL),
  CONSTRAINT ck_delivery_delivered CHECK (status <> 'Delivered' OR (picked_up_at IS NOT NULL AND delivered_at IS NOT NULL)),
  CONSTRAINT ck_delivery_times     CHECK (picked_up_at IS NULL OR picked_up_at >= assigned_at)
);

-- ---------------------------------------------------------------- views for business rules that span tables
-- What a customer may order at a hub (UC-03): item Active, brand Active, available at that hub.
CREATE VIEW v_orderable_menu AS
SELECT hia.hub_id, b.brand_id, b.name AS brand_name, m.item_id, m.name AS item_name, m.description, m.price
FROM hub_item_availability hia
JOIN menu_item m ON m.item_id  = hia.item_id
JOIN brand     b ON b.brand_id = m.brand_id
JOIN hub       h ON h.hub_id   = hia.hub_id
WHERE hia.is_available = TRUE
  AND m.status = 'Active'
  AND b.status = 'Active'
  AND h.status = 'Active';

-- Hub workload is derived from open orders, never stored (busy-kitchen rule, A-05).
CREATE VIEW v_hub_workload AS
SELECT h.hub_id, h.name AS hub_name, h.kitchen_capacity,
       COUNT(o.order_id) AS open_orders,
       ROUND(COUNT(o.order_id) / h.kitchen_capacity, 2) AS load_ratio
FROM hub h
LEFT JOIN orders o ON o.hub_id = h.hub_id
                  AND o.status IN ('Placed','Confirmed','Preparing','Ready')
GROUP BY h.hub_id, h.name, h.kitchen_capacity;
