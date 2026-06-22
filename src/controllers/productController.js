// src/controllers/productController.js

const prisma = require("../db/client");

/**
 * Encodes a cursor object → opaque base64url string sent to the client.
 */
function encodeCursor(product) {
  const payload = JSON.stringify({
    created_at: product.created_at.toISOString(),
    id: product.id,
  });
  return Buffer.from(payload).toString("base64url");
}

/**
 * GET /products
 *
 * Query params (already validated & coerced by middleware):
 *   req.parsedQuery.limit    – number of results (1-100, default 20)
 *   req.parsedQuery.category – optional category filter
 *   req.parsedQuery.cursor   – { created_at: Date, id: string } | null
 *
 * Cursor pagination strategy
 * ──────────────────────────
 * We sort by (created_at DESC, id DESC).  A cursor encodes the last row of
 * the previous page.  The next page is every row that comes *after* that
 * cursor in the sort order, i.e.:
 *
 *   (created_at < cursor.created_at)
 *   OR
 *   (created_at = cursor.created_at AND id < cursor.id)
 *
 * This two-field condition is the standard "keyset / seek" predicate and is
 * what makes the approach duplicate-free and stable even when new rows are
 * inserted between page fetches.
 */
async function getProducts(req, res, next) {
  try {
    const { limit, category, cursor } = req.parsedQuery;

    // ── Build WHERE clause ────────────────────────────────────────────────
    const where = {};

    if (category) {
      where.category = category;
    }

    if (cursor) {
      /*
       * Prisma does not (yet) support multi-column keyset conditions natively,
       * so we drop to a raw SQL fragment via prisma.$queryRaw.
       *
       * We use $queryRaw for the cursor path and findMany for the first page
       * so that the ORM handles mapping on simple requests.
       */
    }

    // ── First page (no cursor) — fast findMany path ───────────────────────
    if (!cursor) {
      const products = await prisma.product.findMany({
        where,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take: limit + 1, // fetch one extra to know if there's a next page
      });

      const hasNextPage = products.length > limit;
      const page = hasNextPage ? products.slice(0, limit) : products;

      return res.json(buildResponse(page, hasNextPage, limit));
    }

    // ── Subsequent pages (cursor present) — raw SQL keyset predicate ──────
    //
    // Raw query keeps the same composite index hit as the ORM path.
    // We parameterise everything; no string interpolation of user data.
    const categoryFilter = category ? "AND category = $3" : "";
    const queryLimit = limit + 1;

    const sql = `
      SELECT id, name, category, price::float, created_at, updated_at
      FROM products
      WHERE (
        created_at < $1
        OR (created_at = $1 AND id < $2)
      )
      ${categoryFilter}
      ORDER BY created_at DESC, id DESC
      LIMIT ${queryLimit}
    `;

    const params = category
      ? [cursor.created_at, cursor.id, category]
      : [cursor.created_at, cursor.id];

    const products = await prisma.$queryRawUnsafe(sql, ...params);

    // $queryRaw returns plain objects; normalise dates (they come as Date from pg)
    const normalised = products.map((p) => ({
      ...p,
      price: parseFloat(p.price),
      created_at: new Date(p.created_at),
      updated_at: new Date(p.updated_at),
    }));

    const hasNextPage = normalised.length > limit;
    const page = hasNextPage ? normalised.slice(0, limit) : normalised;

    return res.json(buildResponse(page, hasNextPage, limit));
  } catch (err) {
    next(err);
  }
}

/**
 * Shapes the final JSON response.
 */
function buildResponse(products, hasNextPage, limit) {
  const nextCursor =
    hasNextPage && products.length > 0
      ? encodeCursor(products[products.length - 1])
      : null;

  return {
    success: true,
    data: products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price: typeof p.price === "object" ? parseFloat(p.price) : p.price,
      created_at: p.created_at,
      updated_at: p.updated_at,
    })),
    pagination: {
      count: products.length,
      limit,
      has_next_page: hasNextPage,
      next_cursor: nextCursor,
    },
  };
}

module.exports = { getProducts };
