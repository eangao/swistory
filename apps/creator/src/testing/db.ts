import { createTestDb, type TestDb } from "@swistory/shared/db/testing";

// Points the app's getDb at a test database:
// vi.mock("@swistory/shared/db", () => import("@/testing/db"));

let current: TestDb | undefined;

/** The database `openTestDb` made for this test file. */
export function testDb(): TestDb {
  if (!current) throw new Error("Call openTestDb() at the top of the test file");
  return current;
}

export const getDb = () => testDb().db;

/** Opens one empty database for the test file and closes it after the last test. */
export function openTestDb() {
  beforeAll(async () => {
    current = await createTestDb();
  });
  afterAll(async () => {
    await current?.close();
    current = undefined;
  });
}
