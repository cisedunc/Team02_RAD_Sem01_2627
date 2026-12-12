# Customer Ordering – UC-03 and UC-04

Demo project using HTML/CSS/JavaScript, Node.js + Express, and MySQL.

## Features

### UC-03 – Place an Order
- Customer registration and login (JWT).
- View active products and available stock.
- Select products and quantities.
- Enter delivery address and optional voucher.
- Select cash, card (demo), or bank transfer (demo).
- Server-side price calculation: subtotal, delivery fee, discount and card surcharge.
- Create order, save order items/payment record, and reduce stock in a MySQL transaction.
- Reject invalid products, quantities, unavailable stock and invalid vouchers.

### UC-04 – Track an Order
- View the logged-in customer's order history.
- View an order's details and progress timeline.
- API enforces order ownership; another customer's order returns 404.

## Requirements
- Node.js 18+
- MySQL 8+
- npm

## Setup

1. Create the database and sample data:
   ```bash
   mysql -u root -p < database/schema.sql
   ```

2. Install packages:
   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and update your MySQL credentials and JWT secret.

4. Start the app:
   ```bash
   npm start
   ```
   For development:
   ```bash
   npm run dev
   ```

5. Open http://localhost:3000, register a customer, then place an order and track it.

## API endpoints

All order endpoints require `Authorization: Bearer <JWT>`.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register |
| POST | `/api/auth/login` | Login |
| GET | `/api/products` | List active products |
| POST | `/api/orders/quote` | Calculate/validate order total (UC-03) |
| POST | `/api/orders` | Create order (UC-03) |
| GET | `/api/orders` | List current customer's orders (UC-04) |
| GET | `/api/orders/:id` | Get owned order details and timeline (UC-04) |
| GET | `/api/health` | Check API/database |

### Example: create an order

```http
POST /api/orders
Authorization: Bearer YOUR_JWT
Content-Type: application/json
```

```json
{
  "items": [
    { "productId": 1, "quantity": 2 },
    { "productId": 3, "quantity": 1 }
  ],
  "deliveryAddress": "12 Nguyen Trai, District 1, Ho Chi Minh City",
  "voucherCode": "WELCOME10",
  "paymentMethod": "cash"
}
```

### Example: track an order

```http
GET /api/orders/1
Authorization: Bearer YOUR_JWT
```

## Business rules used in this demo

- Delivery fee: 15,000 VND when subtotal is below 200,000 VND; otherwise free.
- Voucher `WELCOME10`: 10% off, minimum subtotal 100,000 VND, maximum discount 30,000 VND.
- Voucher `LESS20000`: 20,000 VND off, minimum subtotal 80,000 VND.
- Card surcharge: 2% of (subtotal + delivery fee - discount).
- Card and bank transfer are demo payment methods only. No real payment gateway is connected; their payment status remains `pending`.
- New orders start with `pending`. Order status changes are intentionally not exposed to customer endpoints. In a real system, staff/admin endpoints should update order status after each fulfillment step.

## Notes before production
- Use HTTPS, a strong secret manager, rate limiting, request validation, and stricter CORS.
- Integrate a real payment provider before accepting card/bank payments.
- Add staff/admin authorization for status changes and cancellation/refund workflows.
- Consider a dedicated order status history table for audit trails.
- Prices, stock, voucher validity and totals are recalculated on the server; do not trust frontend totals.
