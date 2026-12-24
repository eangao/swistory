import { getDb } from "./index";
import { PRICE_CODES, seedPlaceholderPrices } from "./prices";

// `npm run db:seed`: the engineer's, against the database in apps/creator/.env.local (the
// script line in the root package.json loads the file). Safe to run again: a row that exists is
// left alone.
async function main() {
  const db = getDb();
  try {
    await seedPlaceholderPrices(db);
    console.log(`Every one of the ${PRICE_CODES.length} price codes has a row.`);
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
