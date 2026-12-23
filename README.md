# Forme — MERN e-commerce store

A responsive full-stack e-commerce storefront built with MongoDB, Express.js, React.js (Vite), and Node.js based on the project documentation.

## Features

- Home page, shop with search, category tabs, price filter, and sorting
- Product detail page with live stock, interactive accordions, and favourites
- JWT authentication (register, login, persistent session, profile & saved address)
- Shopping cart synced to MongoDB when signed in (with guest bag merge on login)
- Cash-on-delivery checkout with server-side stock checks and price calculation
- Order history and status tracking
- Admin dashboard to add, edit, archive products and update order statuses

## Requirements

- Node.js 20 or newer
- MongoDB local or MongoDB Atlas

## Run locally

1. Install dependencies:
   - `npm --prefix client install`
   - `npm --prefix server install`
2. Copy `server/.env.example` to `server/.env`, then set `MONGODB_URI` and a long random `JWT_SECRET`.
3. Optionally copy `client/.env.example` to `client/.env` (by default, Vite proxies `/api` to `http://127.0.0.1:5000`).
4. Start both the API and storefront together: `npm run dev`
5. Open `http://localhost:5173`. The API listens on port `5000`.

The backend automatically seeds the initial 4 categories and 8 products when the database is empty. You can also run `npm --prefix server run seed` anytime (idempotent).

Create an admin account by registering a normal account and setting its `role` to `admin` directly in MongoDB.

## API

All endpoints are prefixed with `/api`. Protected routes use `Authorization: Bearer <token>`.

| Method | Endpoint | Access |
| --- | --- | --- |
| GET | `/health` | Public |
| POST | `/auth/register`, `/auth/login` | Public |
| GET, PUT | `/auth/me` | Signed in |
| GET | `/products?q=&category=&minPrice=&maxPrice=&sort=` | Public |
| GET | `/products/:id`, `/categories` | Public |
| POST, PUT, DELETE | `/products[/:id]` | Admin |
| GET | `/cart` | Signed in |
| POST | `/cart/items` | Signed in |
| PATCH, DELETE | `/cart/items/:productId` | Signed in |
| POST | `/orders` | Signed in |
| GET | `/orders/my`, `/orders/:id` | Owner (or admin) |
| GET | `/admin/orders` | Admin |
| PATCH | `/admin/orders/:id/status` | Admin |

## Project layout

```text
client/       React + Vite storefront (with @vitejs/plugin-react & /api proxy)
server/       Express API, Mongoose models, auth, seed script and routes
scripts/      Root development launcher
```
