// src/seed/seed.js
// Inserts 200,000 products using batched raw SQL for maximum speed.

require("dotenv").config();
const { PrismaClient } = require("@prisma/client");
const { faker } = require("@faker-js/faker");

const prisma = new PrismaClient();

const TOTAL_RECORDS = 200_000;
const BATCH_SIZE = 5_000; // rows per INSERT statement

const CATEGORIES = [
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
];

/**
 * Build one batch of product rows as a flat value array and a parameterised
 * SQL VALUES clause, then execute a single INSERT for the whole batch.
 *
 * Using raw SQL INSERT instead of prisma.product.createMany keeps memory
 * low and removes the ORM serialisation overhead on 200 k rows.
 */
async function insertBatch(batchIndex, size) {
  // Each product needs 4 params: name, category, price, created_at
  // id          → gen_random_uuid() called inside SQL
  // updated_at  → same timestamp as created_at (seed data)
  const values = [];
  const params = [];

  for (let i = 0; i < size; i++) {
    const paramBase = i * 4 + 1; // 1-indexed $N params
    values.push(
      `(gen_random_uuid(), $${paramBase}, $${paramBase + 1}, $${paramBase + 2}, $${paramBase + 3}, $${paramBase + 3})`
    );

    // Spread created_at across ~2 years so pagination ordering is realistic
    const createdAt = faker.date.between({
      from: new Date("2023-01-01"),
      to: new Date(),
    });

    params.push(
      faker.commerce.productName(),                              // $N   → name
      CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)], // $N+1 → category
      parseFloat(faker.commerce.price({ min: 1, max: 10000 })), // $N+2 → price
      createdAt                                                  // $N+3 → created_at & updated_at
    );
  }

  const sql = `
    INSERT INTO products (id, name, category, price, created_at, updated_at)
    VALUES ${values.join(", ")}
  `;

  await prisma.$executeRawUnsafe(sql, ...params);
}

async function main() {
  console.log(`🌱  Seeding ${TOTAL_RECORDS.toLocaleString()} products…`);
  console.log(`    Batch size : ${BATCH_SIZE.toLocaleString()} rows`);
  console.log(`    Batches    : ${Math.ceil(TOTAL_RECORDS / BATCH_SIZE)}\n`);

  const start = Date.now();
  let inserted = 0;

  for (let batch = 0; inserted < TOTAL_RECORDS; batch++) {
    const remaining = TOTAL_RECORDS - inserted;
    const size = Math.min(BATCH_SIZE, remaining);

    await insertBatch(batch, size);
    inserted += size;

    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    const pct = ((inserted / TOTAL_RECORDS) * 100).toFixed(1);
    process.stdout.write(
      `\r    Progress: ${inserted.toLocaleString()} / ${TOTAL_RECORDS.toLocaleString()} (${pct}%)  ${elapsed}s elapsed`
    );
  }

  const total = ((Date.now() - start) / 1000).toFixed(2);
  console.log(`\n\n✅  Done! Inserted ${inserted.toLocaleString()} rows in ${total}s`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
