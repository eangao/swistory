import { addAuthUser, createTestDb, type TestDb } from "@swistory/shared/db/testing";
import type { BookChoices } from "../contract";
import { createBook, ensureAccount, listBookCards, listBooks } from ".";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
});

afterAll(async () => {
  await test.close();
});

async function newOwner() {
  const id = await addAuthUser(test.client);
  await ensureAccount(test.db, { id, email: "parent@example.com" });
  return id;
}

const choices: BookChoices = {
  kind: "bible",
  idea: "the lost sheep story, make it gentle",
  storyPlan: "A plan.",
  scriptureRef: "Luke 15:3-7",
  value: null,
  ageBand: "3-5",
  pageCount: 6,
  styleId: "soft-watercolor",
  translation: "web",
};

describe("listBookCards", () => {
  it("is My books with each book's own age band and idea, for that owner only", async () => {
    const owner = await newOwner();
    const young = await createBook(test.db, owner, choices);
    const older = await createBook(test.db, owner, { ...choices, ageBand: "9-12", idea: "Daniel and the lions" });
    await createBook(test.db, await newOwner(), { ...choices, ageBand: "6-8" });

    const [first, second] = await listBooks(test.db, owner);
    expect([first!.id, second!.id]).toEqual([older.id, young.id]);
    expect(await listBookCards(test.db, owner)).toEqual([
      { ...first, ageBand: "9-12", idea: "Daniel and the lions" },
      { ...second, ageBand: "3-5", idea: choices.idea },
    ]);
  });

  it("is empty for an owner with no books", async () => {
    expect(await listBookCards(test.db, await newOwner())).toEqual([]);
  });
});
