// src/middleware/validate.js

const VALID_CATEGORIES = new Set([
  "Electronics",
  "Clothing",
  "Books",
  "Home & Garden",
  "Sports",
  "Toys",
  "Beauty",
  "Automotive",
  "Food & Grocery",
  "Office Supplies",
]);

/**
 * Validates & coerces query params for GET /products.
 * Attaches a clean `req.query` object so the controller can trust the values.
 */
function validateProductsQuery(req, res, next) {
  const errors = [];

  // --- limit ---
  let limit = parseInt(req.query.limit, 10);
  if (isNaN(limit) || limit < 1) limit = 20;
  if (limit > 100) limit = 100; // cap to prevent huge pages

  // --- category ---
  const { category } = req.query;
  if (category !== undefined && !VALID_CATEGORIES.has(category)) {
    errors.push(
      `Invalid category "${category}". Valid values: ${[...VALID_CATEGORIES].join(", ")}`
    );
  }

  // --- cursor ---
  // Cursor format (base64-encoded JSON): { created_at: ISO string, id: UUID }
  let cursor = null;
  if (req.query.cursor) {
    try {
      const decoded = Buffer.from(req.query.cursor, "base64url").toString("utf8");
      const parsed = JSON.parse(decoded);
      if (!parsed.created_at || !parsed.id) throw new Error("missing fields");
      cursor = {
        created_at: new Date(parsed.created_at),
        id: parsed.id,
      };
      if (isNaN(cursor.created_at.getTime())) throw new Error("bad date");
    } catch {
      errors.push("Invalid cursor value.");
    }
  }

  if (errors.length) {
    return res.status(400).json({ success: false, errors });
  }

  // Overwrite with coerced values
  req.parsedQuery = { limit, category: category || null, cursor };
  next();
}

module.exports = { validateProductsQuery, VALID_CATEGORIES };
