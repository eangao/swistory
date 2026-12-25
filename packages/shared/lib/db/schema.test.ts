import { eq, is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { addAuthUser, createTestDb, type TestDb } from "./testing";
import * as values from "./values";

const tables = Object.values(schema as Record<string, unknown>).filter((entry) => is(entry, PgTable)) as PgTable[];

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
});

afterAll(async () => {
  await test.close();
});

async function account(): Promise<string> {
  const id = await addAuthUser(test.client);
  await test.db.insert(schema.accounts).values({ id, email: "parent@example.com" });
  return id;
}

const bibleBook = (ownerId: string): typeof schema.books.$inferInsert => ({
  ownerId,
  kind: "bible",
  scriptureRef: "Luke 15:3-7",
  translation: "web",
  ageBand: "3-5",
  pageCount: 6,
  styleId: "soft-watercolor",
  idea: "the lost sheep",
  storyPlan: "A plan.",
});

async function book(ownerId: string, over: Partial<typeof schema.books.$inferInsert> = {}): Promise<string> {
  const [row] = await test.db.insert(schema.books).values({ ...bibleBook(ownerId), ...over }).returning();
  return row!.id;
}

const page = (bookId: string, pageNumber = 1): typeof schema.pages.$inferInsert => ({
  bookId,
  pageNumber,
  text: "One day.",
  illustrationPrompt: "A hill.",
  tapLabel: "the hill",
  tapObject: "a hill",
});

/** The name of the constraint that refused a write. */
async function refusedBy(write: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await write;
  } catch (error) {
    const cause = (error as { cause?: { constraint?: string; column?: string } }).cause;
    return cause?.constraint ?? cause?.column;
  }
  return undefined;
}

describe("the migration", () => {
  it("applies to an empty database and makes the fourteen tables", async () => {
    const { rows } = await test.client.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by 1",
    );
    expect(rows.map((row) => row.tablename)).toEqual([
      "accounts",
      "books",
      "characters",
      "consent_events",
      "device_links",
      "job_stages",
      "jobs",
      "ledger_entries",
      "narrations",
      "orders",
      "pages",
      "prices",
      "private_links",
      "provider_calls",
    ]);
    expect(tables).toHaveLength(14);
  });

  it("has row level security on for every table, with no policy", async () => {
    for (const table of tables) {
      const config = getTableConfig(table);
      expect(config.enableRLS, config.name).toBe(true);
    }
    const open = await test.client.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
    );
    expect(open.rows).toEqual([]);
    expect((await test.client.query("select * from pg_policies")).rows).toEqual([]);
  });

  it("gives every table an id and times that keep their zone", () => {
    for (const table of tables) {
      const { name, columns } = getTableConfig(table);
      expect(columns.map((column) => column.name), name).toEqual(
        expect.arrayContaining(["id", "createdAt", "updatedAt"]),
      );
      for (const column of columns.filter((each) => each.getSQLType().startsWith("timestamp"))) {
        expect(column.getSQLType(), `${name}.${column.name}`).toBe("timestamp with time zone");
      }
    }
  });

  it("stores nothing about a child", async () => {
    const { rows } = await test.client.query<{ column: string }>(
      `select table_name || '.' || column_name as column from information_schema.columns
       where table_schema = 'public' and column_name ~ '(child|kid|birth|gender|school|(^|_)age(_|$))'`,
    );
    expect(rows.map((row) => row.column)).toEqual(["books.age_band"]);
  });
});

describe("no drift between the fixed values and the checks", () => {
  it.each([
    ["books", "kind", values.storyKind],
    ["books", "translation", values.translation],
    ["books", "age_band", values.ageBand],
    ["books", "style_id", values.pictureStyle],
    ["books", "language", values.language],
    ["books", "visibility", values.visibility],
    ["books", "state", values.bookState],
    ["books", "cover_art_state", values.pictureState],
    ["books", "cover_title_position", values.titlePosition],
    ["characters", "reference_state", values.pictureState],
    ["pages", "picture_state", values.pictureState],
    ["jobs", "kind", values.jobKind],
    ["jobs", "state", values.jobState],
    ["job_stages", "kind", values.stageKind],
    ["job_stages", "status", values.stageStatus],
    ["provider_calls", "capability", values.capability],
    ["provider_calls", "status", values.providerCallStatus],
    ["ledger_entries", "credit_kind", values.creditKind],
    ["ledger_entries", "kind", values.ledgerKind],
    ["prices", "kind", values.priceKind],
    ["prices", "credit_kind", values.creditKind],
    ["orders", "status", values.orderStatus],
    ["orders", "credit_kind", values.creditKind],
    ["consent_events", "document", values.consentDocument],
  ])("%s.%s", async (table, column, list) => {
    const { rows } = await test.client.query<{ def: string }>(
      "select pg_get_constraintdef(oid) as def from pg_constraint where conname = $1",
      [`${table}_${column}_check`],
    );
    expect(rows).toHaveLength(1);
    expect([...rows[0]!.def.matchAll(/'([^']+)'/g)].map((match) => match[1])).toEqual(list.options);
  });

  it("books.page_count", async () => {
    const { rows } = await test.client.query<{ def: string }>(
      "select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'books_page_count_check'",
    );
    expect([...rows[0]!.def.matchAll(/\d+/g)].map(Number)).toEqual([...values.PAGE_COUNTS]);
  });
});

describe("what the tables refuse", () => {
  it("a Bible story with a value, or with no reference", async () => {
    const owner = await account();
    expect(await refusedBy(book(owner, { value: "honesty" }))).toBe("books_kind_fits_check");
    expect(await refusedBy(book(owner, { scriptureRef: null }))).toBe("books_kind_fits_check");
  });

  it("a character-building story with a reference, or with no value", async () => {
    const owner = await account();
    expect(await refusedBy(book(owner, { kind: "character", value: "honesty" }))).toBe("books_kind_fits_check");
    expect(await refusedBy(book(owner, { kind: "character", scriptureRef: null }))).toBe("books_kind_fits_check");
    expect(await refusedBy(book(owner, { kind: "character", scriptureRef: null, value: "honesty" }))).toBeUndefined();
  });

  it("half a file, a ready picture with no file, and an approval with no ready picture", async () => {
    const id = await book(await account());
    const write = (over: Partial<typeof schema.pages.$inferInsert>) =>
      test.db.insert(schema.pages).values({ ...page(id), ...over });
    expect(await refusedBy(write({ pictureKey: "books/a.png" }))).toBe("pages_picture_file_check");
    expect(await refusedBy(write({ pictureWidth: 4, pictureHeight: 3 }))).toBe("pages_picture_file_check");
    expect(await refusedBy(write({ pictureState: "ready" }))).toBe("pages_picture_ready_check");
    expect(await refusedBy(write({ approvedAt: new Date() }))).toBe("pages_approved_check");
  });

  it("a spot that is half set or outside the picture", async () => {
    const id = await book(await account());
    const write = (tapX: number | null, tapY: number | null, tapRadius: number | null) =>
      test.db.insert(schema.pages).values({ ...page(id), tapX, tapY, tapRadius });
    expect(await refusedBy(write(0.5, null, null))).toBe("pages_tap_spot_check");
    expect(await refusedBy(write(1.5, 0.5, 0.1))).toBe("pages_tap_spot_check");
    expect(await refusedBy(write(0.5, 0.5, 0.1))).toBeUndefined();
  });

  it("two pages with one number, and two narrations of a page in one voice", async () => {
    const id = await book(await account());
    const [first] = await test.db.insert(schema.pages).values(page(id)).returning();
    expect(await refusedBy(test.db.insert(schema.pages).values(page(id)))).toBe("pages_book_id_page_number_unique");
    const narration = {
      pageId: first!.id,
      voiceId: "sample",
      audioKey: "books/a.mp3",
      audioMimeType: "audio/mpeg",
      durationMs: 1000,
      words: [],
      textHash: "x",
    };
    await test.db.insert(schema.narrations).values(narration);
    expect(await refusedBy(test.db.insert(schema.narrations).values(narration))).toBe(
      "narrations_page_id_voice_id_unique",
    );
  });

  it("credits below nothing", async () => {
    const id = await account();
    const write = test.db.update(schema.accounts).set({ pictureCredits: -1 }).where(eq(schema.accounts.id, id));
    expect(await refusedBy(write)).toBe("accounts_picture_credits_check");
  });

  it("a ledger row whose sign does not fit its kind", async () => {
    const accountId = await account();
    const write = (kind: values.LedgerKind, delta: number) =>
      refusedBy(
        test.db.insert(schema.ledgerEntries).values({ accountId, creditKind: "picture", kind, delta, balanceAfter: 5 }),
      );
    expect(await write("debit", 3)).toBe("ledger_entries_delta_check");
    expect(await write("purchase", -3)).toBe("ledger_entries_delta_check");
    expect(await write("refund", -3)).toBe("ledger_entries_delta_check");
    expect(await write("free", -3)).toBe("ledger_entries_delta_check");
    expect(await write("adjustment", 0)).toBe("ledger_entries_delta_check");
    expect(await write("adjustment", -3)).toBeUndefined();
    expect(await write("debit", -3)).toBeUndefined();
  });

  it("a second debit or refund for a job, and a second purchase for an order", async () => {
    const accountId = await account();
    const bookId = await book(accountId);
    const [job] = await test.db.insert(schema.jobs).values({ accountId, bookId, kind: "book" }).returning();
    const [order] = await test.db
      .insert(schema.orders)
      .values({ accountId, priceCode: "pack:picture:small", amountCentavos: 1, provider: "mock" })
      .returning();
    const write = (entry: { kind: values.LedgerKind; delta: number; jobId?: string; orderId?: string }) =>
      refusedBy(
        test.db.insert(schema.ledgerEntries).values({ accountId, creditKind: "picture", balanceAfter: 5, ...entry }),
      );
    expect(await write({ kind: "debit", delta: -1, jobId: job!.id })).toBeUndefined();
    expect(await write({ kind: "debit", delta: -1, jobId: job!.id })).toBe("ledger_entries_one_debit_per_job");
    expect(await write({ kind: "refund", delta: 1, jobId: job!.id })).toBeUndefined();
    expect(await write({ kind: "refund", delta: 1, jobId: job!.id })).toBe("ledger_entries_one_refund_per_job");
    expect(await write({ kind: "purchase", delta: 1, orderId: order!.id })).toBeUndefined();
    expect(await write({ kind: "purchase", delta: 1, orderId: order!.id })).toBe(
      "ledger_entries_one_purchase_per_order",
    );
  });

  it("a second private link for a book, and a second try with the same number", async () => {
    const accountId = await account();
    const bookId = await book(accountId);
    await test.db.insert(schema.privateLinks).values({ bookId, tokenHash: "a" });
    expect(await refusedBy(test.db.insert(schema.privateLinks).values({ bookId, tokenHash: "b" }))).toBe(
      "private_links_book_id_unique",
    );
    const [job] = await test.db.insert(schema.jobs).values({ accountId, bookId, kind: "book" }).returning();
    const stage = { jobId: job!.id, kind: "story" as const, attempt: 1 };
    await test.db.insert(schema.jobStages).values(stage);
    expect(await refusedBy(test.db.insert(schema.jobStages).values(stage))).toBe("job_stages_job_id_kind_attempt_unique");
  });
});

describe("when an account goes", () => {
  // Its own database, since the test counts whole tables. Started in a hook: starting one can take
  // seconds on a busy computer, which is not the test's time.
  let own: TestDb;

  beforeAll(async () => {
    own = await createTestDb();
  });

  afterAll(async () => {
    await own.close();
  });

  it("what is the person's goes, and the money history stays with no name on it", async () => {
    const { db, client } = own;
    const accountId = await addAuthUser(client);
    await db.insert(schema.accounts).values({ id: accountId, email: "parent@example.com" });
    await db.insert(schema.consentEvents).values({ accountId, document: "terms", version: "1" });
    const [bookRow] = await db.insert(schema.books).values(bibleBook(accountId)).returning();
    const bookId = bookRow!.id;
    const [pageRow] = await db.insert(schema.pages).values(page(bookId)).returning();
    await db.insert(schema.characters).values({ bookId, position: 1, name: "The shepherd", description: "Kind." });
    await db.insert(schema.narrations).values({
      pageId: pageRow!.id,
      voiceId: "sample",
      audioKey: "books/a.mp3",
      audioMimeType: "audio/mpeg",
      durationMs: 1,
      words: [],
      textHash: "x",
    });
    const [job] = await db.insert(schema.jobs).values({ accountId, bookId, pageId: pageRow!.id, kind: "book" }).returning();
    const [stage] = await db.insert(schema.jobStages).values({ jobId: job!.id, kind: "story" }).returning();
    const [order] = await db
      .insert(schema.orders)
      .values({ accountId, priceCode: "pack:picture:small", amountCentavos: 1, provider: "mock" })
      .returning();
    await db.insert(schema.ledgerEntries).values({
      accountId,
      creditKind: "picture",
      kind: "debit",
      delta: -1,
      balanceAfter: 0,
      jobId: job!.id,
      orderId: order!.id,
      bookId,
    });
    await db.insert(schema.providerCalls).values({
      accountId,
      jobId: job!.id,
      stageId: stage!.id,
      bookId,
      capability: "story",
      provider: "mock",
      model: "sample",
      inputHash: "x",
    });
    await db.insert(schema.deviceLinks).values({ accountId, label: "The tablet" });
    await db.insert(schema.privateLinks).values({ bookId, tokenHash: "a" });

    await client.query("delete from auth.users where id = $1", [accountId]);

    for (const table of [
      schema.accounts,
      schema.consentEvents,
      schema.books,
      schema.pages,
      schema.characters,
      schema.narrations,
      schema.jobs,
      schema.jobStages,
      schema.deviceLinks,
      schema.privateLinks,
    ]) {
      expect(await db.$count(table), getTableConfig(table).name).toBe(0);
    }
    expect(await db.select().from(schema.orders)).toMatchObject([{ accountId: null }]);
    expect(await db.select().from(schema.ledgerEntries)).toMatchObject([
      { accountId: null, jobId: null, bookId: null, delta: -1 },
    ]);
    expect(await db.select().from(schema.providerCalls)).toMatchObject([
      { accountId: null, jobId: null, stageId: null, bookId: null },
    ]);
  });
});
