import { providerCalls, accounts, books, jobs } from "@swistory/shared/db/schema";
import { addAuthUser, createTestDb, type TestDb } from "@swistory/shared/db/testing";
import { eq } from "drizzle-orm";
import { asProviderError, ProviderError, recordedCall, resolveProvider, type Adapter } from ".";

let test: TestDb;
let accountId: string;
let bookId: string;

beforeAll(async () => {
  test = await createTestDb();
  accountId = await addAuthUser(test.client);
  await test.db.insert(accounts).values({ id: accountId, email: "parent@example.com" });
  const [book] = await test.db
    .insert(books)
    .values({
      ownerId: accountId,
      kind: "bible",
      scriptureRef: "Luke 15:3-7",
      translation: "web",
      ageBand: "3-5",
      pageCount: 6,
      styleId: "clay-3d",
      idea: "the lost sheep",
      storyPlan: "A plan.",
    })
    .returning();
  bookId = book!.id;
});

beforeEach(async () => {
  await test.db.delete(providerCalls);
});

afterAll(async () => {
  await test.close();
});

const rows = () => test.db.select().from(providerCalls);
const job = async (state: "queued" | "running" | "cancelled") =>
  (await test.db.insert(jobs).values({ accountId, bookId, kind: "book", state }).returning())[0]!.id;

/** A picture provider that costs money, standing in for the real one item 11 writes. */
const paid = (run: Adapter<"picture">["pagePicture"]): Adapter<"picture"> => ({
  ...resolveProvider("picture", {}),
  provider: "acme",
  model: "v1",
  pagePicture: run,
});

const input = (signature: string, picture = "a") => ({
  scene: "A hill.",
  styleId: "clay-3d" as const,
  ageBand: "3-5" as const,
  references: [{ url: `https://files.example/${picture}.png?signature=${signature}`, mimeType: "image/png" }],
});

const made = { url: "https://made.example/x.png?signature=zzz", mimeType: "image/png", width: 4, height: 3 };

describe("recordedCall", () => {
  it("writes one row for a mock call and closes it with a cost of 0", async () => {
    const adapter = resolveProvider("screen", {});
    const result = await recordedCall(test.db, { adapter, method: "check", input: { text: "sheep" }, accountId, bookId });

    expect(result.output).toEqual({ allowed: true, reason: null });
    expect(await rows()).toEqual([
      expect.objectContaining({
        accountId,
        bookId,
        jobId: null,
        capability: "screen",
        provider: "mock",
        model: "sample",
        status: "done",
        costUsd: 0,
        request: { method: "check", input: { text: "sheep" } },
        response: { allowed: true, reason: null },
        errorCode: null,
        finishedAt: expect.any(Date),
      }),
    ]);
  });

  it("the row is there, running, with its estimate, while the provider works", async () => {
    let during: unknown;
    const adapter = paid(async () => {
      during = (await rows()).map(({ status, estimateUsd, costUsd }) => ({ status, estimateUsd, costUsd }));
      return { output: made, costUsd: 0.041234, providerRequestId: "req-1" };
    });
    await recordedCall(test.db, { adapter, method: "pagePicture", input: input("1"), estimateUsd: 0.05 });

    expect(during).toEqual([{ status: "running", estimateUsd: 0.05, costUsd: null }]);
    expect(await rows()).toMatchObject([
      { status: "done", costUsd: 0.041234, providerRequestId: "req-1", provider: "acme", model: "v1" },
    ]);
  });

  it("a failure closes the row with its code and throws a ProviderError", async () => {
    const adapter = paid(async () => {
      throw new ProviderError("provider_refused", "It would not draw https://files.example/a.png?signature=1 for us");
    });
    await expect(
      recordedCall(test.db, { adapter, method: "pagePicture", input: input("1") }),
    ).rejects.toMatchObject({ code: "provider_refused" });

    const [row] = await rows();
    expect(row).toMatchObject({ status: "failed", errorCode: "provider_refused", finishedAt: expect.any(Date) });
    expect(row!.errorMessage).toBe("It would not draw [address] for us");
  });

  it.each([
    "bucket.example/books/a.png?X-Amz-Date=1&X-Amz-Signature=SECRET",
    "https%3A%2F%2Ffiles.example%2Fa.png%3Fsignature%3DSECRET",
    "/files/a.png?token=SECRET",
    "files.example/a.png?Expires=1&Signature=SECRET",
  ])("a signed address is taken out of an error however it is written: %s", async (address) => {
    const adapter = paid(async () => {
      throw new ProviderError("provider_error", `Could not read (${address}) today`);
    });
    await expect(recordedCall(test.db, { adapter, method: "pagePicture", input: input("1") })).rejects.toThrow();
    const message = (await rows())[0]!.errorMessage;
    expect(message).toMatch(/^Could not read .*\[address\].* today$/);
    expect(message).not.toContain("SECRET");
  });

  it("a book that is gone ends the job's calls", async () => {
    const adapter = resolveProvider("screen", {});
    const gone = "00000000-0000-4000-8000-000000000000";
    await expect(
      recordedCall(test.db, { adapter, method: "check", input: { text: "sheep" }, bookId: gone }),
    ).rejects.toMatchObject({ code: "job_ended" });
    expect(await rows()).toEqual([]);
  });

  it("anything else thrown counts as an outage", async () => {
    const adapter = paid(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(
      recordedCall(test.db, { adapter, method: "pagePicture", input: input("1") }),
    ).rejects.toMatchObject({ code: "provider_unavailable", retryable: true });
    expect(await rows()).toMatchObject([{ status: "failed", errorCode: "provider_unavailable" }]);
  });

  it("no address and no file bytes reach the row", async () => {
    const adapter = paid(async () => ({ output: made, costUsd: 0, providerRequestId: null }));
    const bytes = { ...input("1"), scene: "See data:image/png;base64,AAAA and https://files.example/b.png." };
    await recordedCall(test.db, { adapter, method: "pagePicture", input: bytes });

    const [row] = await rows();
    const kept = JSON.stringify([row!.request, row!.response]);
    expect(kept).not.toMatch(/https?:|data:|signature|base64/);
    expect(row!.request).toMatchObject({ input: { references: [{ mimeType: "image/png" }] } });
    expect(row!.response).toEqual({ mimeType: "image/png", width: 4, height: 3 });
  });

  it("a named picture keeps its name and look in the row, and not its address", async () => {
    const adapter = paid(async () => ({ output: made, costUsd: 0, providerRequestId: null }));
    const { references, ...rest } = input("SECRET");
    const named = references.map((file) => ({ ...file, name: "Eli", description: "A tall man." }));
    await recordedCall(test.db, { adapter, method: "pagePicture", input: { ...rest, references: named } });

    const { request } = (await rows())[0]!;
    expect(request).toMatchObject({
      input: { references: [{ mimeType: "image/png", name: "Eli", description: "A tall man." }] },
    });
    expect(JSON.stringify(request)).not.toMatch(/url|https?:|files\.example|SECRET/);
  });

  it("the hash is the same for the same input, however its addresses were signed", async () => {
    const adapter = paid(async () => ({ output: made, costUsd: 0, providerRequestId: null }));
    const hash = async (value: ReturnType<typeof input>) => {
      await test.db.delete(providerCalls);
      await recordedCall(test.db, { adapter, method: "pagePicture", input: value });
      return (await rows())[0]!.inputHash;
    };
    const first = await hash(input("1"));
    expect(await hash(input("2"))).toBe(first);
    expect(await hash(input("1", "b"))).not.toBe(first);
  });

  it("opens a call on a running job, and on no other", async () => {
    const adapter = resolveProvider("screen", {});
    const call = (jobId: string) => recordedCall(test.db, { adapter, method: "check", input: { text: "sheep" }, jobId });
    const running = await job("running");
    await call(running);
    expect(await test.db.select().from(providerCalls).where(eq(providerCalls.jobId, running))).toHaveLength(1);

    await test.db.delete(providerCalls);
    for (const jobId of [await job("cancelled"), await job("queued"), "00000000-0000-4000-8000-000000000000"]) {
      await expect(call(jobId)).rejects.toMatchObject({ code: "job_ended", retryable: false });
    }
    expect(await rows()).toEqual([]);
  });

  /** What deleting an account does to its rows. */
  const empty = () => test.db.update(providerCalls).set({ request: null, response: null, errorMessage: null });

  it("a row emptied while the provider worked gets the cost and no words", async () => {
    const adapter = paid(async () => {
      await empty();
      return { output: made, costUsd: 0.04, providerRequestId: "req-1" };
    });
    const result = await recordedCall(test.db, { adapter, method: "pagePicture", input: input("1") });

    expect(result.output).toEqual(made);
    expect(await rows()).toMatchObject([
      { status: "done", costUsd: 0.04, providerRequestId: "req-1", request: null, response: null },
    ]);
  });

  it("a row emptied before the provider failed gets the code and no message", async () => {
    const adapter = paid(async () => {
      await empty();
      throw new ProviderError("provider_refused", "No.");
    });
    await expect(recordedCall(test.db, { adapter, method: "pagePicture", input: input("1") })).rejects.toThrow("No.");

    expect(await rows()).toMatchObject([{ status: "failed", errorCode: "provider_refused", errorMessage: null }]);
  });

  describe("a row closed by the end of its job while the provider worked", () => {
    const endedAt = new Date("2026-12-28T00:00:00Z");
    const endJob = () =>
      test.db.update(providerCalls).set({ status: "failed", errorCode: "job_ended", finishedAt: endedAt });

    it("stays as it was closed, and gets the cost of a late answer", async () => {
      const adapter = paid(async () => {
        await endJob();
        return { output: made, costUsd: 0.04, providerRequestId: "req-1" };
      });
      await recordedCall(test.db, { adapter, method: "pagePicture", input: input("1") });

      expect(await rows()).toMatchObject([
        {
          status: "failed",
          errorCode: "job_ended",
          finishedAt: endedAt,
          response: null,
          costUsd: 0.04,
          providerRequestId: "req-1",
        },
      ]);
    });

    it("stays as it was closed after a late failure", async () => {
      const adapter = paid(async () => {
        await endJob();
        throw new ProviderError("provider_timeout", "Too late.");
      });
      await expect(recordedCall(test.db, { adapter, method: "pagePicture", input: input("1") })).rejects.toThrow();

      expect(await rows()).toMatchObject([
        { status: "failed", errorCode: "job_ended", errorMessage: null, finishedAt: endedAt },
      ]);
    });
  });
});

describe("asProviderError", () => {
  it("keeps a ProviderError and turns anything else into an outage", () => {
    const refused = new ProviderError("provider_refused", "No.");
    expect(asProviderError(refused)).toBe(refused);
    expect(asProviderError("odd")).toMatchObject({ code: "provider_unavailable", retryable: true });
    expect(asProviderError(new Error("down")).cause).toBeInstanceOf(Error);
  });

  it("only an outage is worth another try", () => {
    for (const code of ["provider_refused", "provider_error", "provider_timeout", "invalid_output", "job_ended"] as const) {
      expect(new ProviderError(code, "No.").retryable, code).toBe(false);
    }
  });
});
