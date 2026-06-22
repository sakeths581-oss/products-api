# Products API

A production-ready REST API built with **Node.js**, **Express**, **PostgreSQL**, and **Prisma ORM** that serves 200,000 products with fast, stable cursor-based pagination.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20+ |
| Framework | Express 4 |
| ORM | Prisma 5 |
| Database | PostgreSQL 15+ |
| Fake data | Faker.js |
| Security | Helmet, CORS, express-rate-limit |

---

## Project Structure

```
products-api/
├── prisma/
│   └── schema.prisma          # Data model + indexes
├── src/
│   ├── controllers/
│   │   └── productController.js  # Pagination logic
│   ├── db/
│   │   └── client.js             # Prisma singleton
│   ├── middleware/
│   │   ├── errorHandler.js       # Global error handler
│   │   └── validate.js           # Query param validation
│   ├── routes/
│   │   └── productRoutes.js      # Express router
│   ├── seed/
│   │   └── seed.js               # 200 k row seeder
│   └── index.js                  # App entry point
├── frontend/
│   └── index.html                # Standalone React UI
├── .env.example
└── package.json
```

---

## Quick Start

### 1. Prerequisites

- Node.js 20+
- PostgreSQL 15+ running locally (or a connection URL)

### 2. Install dependencies

```bash
cd products-api
npm install
```

### 3. Configure environment

```bash
cp .env.example .env
# Edit .env and set your DATABASE_URL
```

```
DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/productsdb?schema=public"
PORT=3000
NODE_ENV=development
```

### 4. Generate Prisma client & run migrations

```bash
npm run db:generate   # generates @prisma/client
npm run db:migrate    # creates tables + indexes in PostgreSQL
```

### 5. Seed 200,000 products

```bash
npm run seed
```

Expected output:
```
🌱  Seeding 200,000 products…
    Batch size : 5,000 rows
    Batches    : 40

    Progress: 200,000 / 200,000 (100.0%)  18.3s elapsed

✅  Done! Inserted 200,000 rows in 18.30s
```

### 6. Start the server

```bash
npm run dev   # development (nodemon)
npm start     # production
```

### 7. Open the frontend

Open `frontend/index.html` in your browser directly (no build step needed).

---

## API Reference

### `GET /api/products`

Returns a paginated list of products, newest first.

#### Query Parameters

| Param | Type | Default | Description |
|---|---|---|---|
| `limit` | number | `20` | Results per page (max 100) |
| `category` | string | – | Filter by category |
| `cursor` | string | – | Opaque pagination token from previous response |

#### Example Requests

```bash
# First page
curl "http://localhost:3000/api/products"

# With filters
curl "http://localhost:3000/api/products?category=Electronics&limit=30"

# Next page using cursor from previous response
curl "http://localhost:3000/api/products?cursor=<next_cursor_value>"
```

#### Response

```json
{
  "success": true,
  "data": [
    {
      "id": "018d3e2a-...",
      "name": "Ergonomic Steel Chair",
      "category": "Office Supplies",
      "price": 249.99,
      "created_at": "2024-11-15T08:32:11.000Z",
      "updated_at": "2024-11-15T08:32:11.000Z"
    }
  ],
  "pagination": {
    "count": 20,
    "limit": 20,
    "has_next_page": true,
    "next_cursor": "eyJjcmVhdGVkX2F0IjoiMjAyNC0xMC0wMVQxMjo..."
  }
}
```

### `GET /health`

```json
{ "status": "ok", "timestamp": "2024-11-20T10:00:00.000Z" }
```

---

## Design Decisions

### Why Cursor Pagination (not OFFSET)?

#### The problem with OFFSET

```sql
-- Page 1
SELECT * FROM products ORDER BY created_at DESC LIMIT 20 OFFSET 0;

-- Page 3
SELECT * FROM products ORDER BY created_at DESC LIMIT 20 OFFSET 40;
```

**OFFSET has two fatal flaws for a live dataset:**

1. **Duplicates / skipped rows**: If a new product is inserted while a user is on page 1, all subsequent pages shift by one row. Page 2 will repeat the last item from page 1, or skip an item entirely.

2. **Slow at scale**: PostgreSQL must scan and discard `OFFSET` rows before returning results. `OFFSET 190000` on 200 k rows means reading ~190 k rows and throwing them away — even with an index.

#### How cursor pagination solves both

Instead of *skipping N rows*, we remember *where we left off* using a cursor (the `created_at` + `id` of the last row on the current page).

```sql
-- Next page after cursor {created_at: '2024-10-01', id: 'abc...'}
SELECT * FROM products
WHERE (created_at < '2024-10-01')
   OR (created_at = '2024-10-01' AND id < 'abc...')
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

**No duplicates**: The WHERE clause is an absolute position anchor — it always starts from the same row regardless of new inserts before that point.

**No skips**: New products inserted at the top of the sort order only affect page 1. Users already past page 1 never see them mid-browse (which is the correct UX).

**Fast**: The composite index `(created_at DESC, id DESC)` means the query jumps directly to the cursor position in O(log n) time, then scans forward 20 rows. Performance is O(log n + page_size) regardless of dataset size.

#### Why two fields (created_at + id)?

`created_at` alone is not unique — multiple products can share the same timestamp. Adding `id` as a tiebreaker makes every cursor position unique, preventing edge-case duplicates at timestamp boundaries.

---

## Database Indexes

```sql
-- Used by: all pagination queries (no category filter)
CREATE INDEX products_created_at_id_idx
  ON products (created_at DESC, id DESC);

-- Used by: category-filtered pagination queries
CREATE INDEX products_category_created_at_id_idx
  ON products (category, created_at DESC, id DESC);
```

These are defined in `prisma/schema.prisma` and created automatically by `prisma migrate`.

---

## Performance

| Scenario | Strategy | Typical latency |
|---|---|---|
| First page | `findMany` with index scan | ~5–15 ms |
| Nth page (any N) | Raw SQL keyset + index seek | ~5–15 ms |
| Seed 200 k rows | Batched raw `INSERT` (5 k/batch) | ~15–25 s |
| Category filter | Composite index covers both WHERE + ORDER | ~5–20 ms |

Query times are nearly constant regardless of page number — the index seek cost is O(log n), not O(n).

---

## Available Categories

`Electronics`, `Clothing`, `Books`, `Home & Garden`, `Sports`, `Toys`, `Beauty`, `Automotive`, `Food & Grocery`, `Office Supplies`
