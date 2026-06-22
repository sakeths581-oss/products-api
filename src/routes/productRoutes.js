// src/routes/productRoutes.js

const { Router } = require("express");
const { getProducts } = require("../controllers/productController");
const { validateProductsQuery } = require("../middleware/validate");

const router = Router();

/**
 * GET /products
 *
 * Query params:
 *   limit    {number}  1-100 (default 20)
 *   category {string}  optional — one of the 10 seeded categories
 *   cursor   {string}  opaque base64url pagination token
 *
 * Example requests:
 *   GET /products
 *   GET /products?limit=50
 *   GET /products?category=Electronics
 *   GET /products?category=Electronics&limit=30&cursor=<token>
 */
router.get("/", validateProductsQuery, getProducts);

module.exports = router;
