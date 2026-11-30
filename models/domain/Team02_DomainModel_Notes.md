# Domain model: design notes (report 2.1.7)

Author: 522K0041 · AI-assisted draft (Claude, 2026-11-14; revised 2026-11-28 after an internal consistency audit), to be reviewed and adapted before submission and logged in the AI Usage Log.

## Scope
The model covers the classes our six main use cases need (UC-03, UC-04, UC-08, UC-10, UC-14, UC-16). Rating, Complaint/Refund and the Administrator/Manager accounts are left out because no use case in our portfolio stores them. Say this in the report (the template allows "the subsystem you build").

## Required elements
| Element | Where | Why |
|---|---|---|
| Generalization | Customer {abstract} → LocalCustomer, ForeignTourist | The case study fixes two customer types with different registration data (Vietnamese mobile vs passport + email). |
| Generalization | Payment {abstract} → CashPayment, OnlinePayment | Cash is collected by a shipper (UC-10); online payment goes through a provider (UC-03). |
| Whole-part (composition) | Customer ◆— DeliveryAddress | An address has no meaning without its customer and is deleted with it. |
| Whole-part (composition) | Brand ◆— MenuItem (1 to 0..*) | Each item belongs to exactly one brand. A new brand starts with no items, so the item end is 0..*. |
| Association class | OrderLine on Order — MenuItem | Quantity and unitPrice belong to the pair; unitPrice is copied at ordering time so later price changes do not alter old orders. |
| Association class | HubItemAvailability on Hub — MenuItem | Availability is per hub: the case says customers see items available at the hub that would cook their order. |

## Multiplicities worth defending
- Order 0..* — 0..1 Voucher: at most one voucher per order (fixed fact; A-03).
- Order 1 — 0..1 Delivery: the Delivery is created when a shipper accepts the order (assignedAt), so none exists before that, or if the order is rejected or cancelled. A failed delivery is final; a retry is a new order.
- Order 1 — 0..* Payment: a failed online attempt can be followed by another attempt or by cash.
- Hub 1..* — 1..* Brand: a hub works with several brands; a brand can be cooked at more than one hub.
- Shipper 0..1 — 0..* CashPayment: only cash payments are collected by a shipper.

## Derived attributes and states
- /totalAmount = subtotal + deliveryFee − discountAmount; /lineTotal = quantity × unitPrice.
- Order.status uses the states of the Order state machine (Tiến, UC-08). Keep the two diagrams identical.
- MenuItem.status is Draft, Active or Archived (see the MenuItem state machine). "Sold out" is per hub (HubItemAvailability.isAvailable), not a MenuItem state. A customer can order an item only if the item is Active, its brand is Active and isAvailable is true at the chosen hub. Archiving or restoring an item leaves its HubItemAvailability rows unchanged.
- Brand.status: Active or Archived (A-07: records referenced by orders are archived, not deleted). Archiving a brand hides all its items without changing their own state.
- Payment: a CashPayment is created in UC-03 when the customer chooses cash (status Pending, collectedAt empty) and completed in UC-10 when the shipper collects it.
- Voucher usage and hub workload are derived from orders; no attribute stores them.
- Optional timestamps: Delivery.pickedUpAt and deliveredAt, OnlinePayment.paidAt and CashPayment.collectedAt are [0..1], because each is empty until that event happens.

## Assumptions used
A-01 (Order.status), A-03 (voucher 0..1), A-04 (Hub.maxDeliveryKm, Delivery.distanceKm), A-05 (Hub.kitchenCapacity), A-06 (OnlinePayment.provider), A-07 (Archived status), A-09 (customer data is private).

## Heads-up for the CRUD check (task T014)
Several persistent classes are created outside our six use cases:
- Customer, LocalCustomer, ForeignTourist, DeliveryAddress: created by Register (UC-01, not ours).
- Hub, KitchenStaff, Shipper: maintained by an administrator use case we do not own.
- Voucher: created by Manage vouchers (UC-15, not ours).

Pick one approach and record it in the Assumption Log: (a) treat them as reference data seeded by SQL script and say so in 2.3, or (b) extend a use case. Orders are never deleted: cancellation and archiving happen through status, so write "D = archived via status" for Order in the CRUD table.

## Likely review questions
1. *Why is OrderLine an association class and not a normal class?* Its attributes describe the link between one order and one menu item, and the price must be frozen at ordering time.
2. *Why is availability not an attribute of MenuItem?* The same item can be sold out at one hub and available at another.
3. *Why abstract Customer?* Every customer is either local or a tourist; there is no plain Customer object.
