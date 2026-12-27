import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { books } from "@swistory/shared/db/schema";
import { getFileStore } from "@swistory/shared/storage";
import { drawCoverTitle } from "@swistory/story-engine/export";
import { getOpenParts } from "@swistory/story-engine/stages";
import {
  approveCover,
  deleteBook,
  getBook,
  setCoverArt,
  setCoverArtState,
  setCoverTitle,
  setTitle,
} from "@swistory/story-engine/store";
import { addJob, newAccount, setState, wholeBook } from "@/testing/books";
import { openTestDb, testDb } from "@/testing/db";
import { bookFiles } from "./book-files";
import { drawTitle, type Place } from "./cover-title";

vi.mock("@swistory/shared/db", () => import("@/testing/db"));
vi.mock("@swistory/story-engine/export", async (original) => {
  const real = await original<typeof import("@swistory/story-engine/export")>();
  return { ...real, drawCoverTitle: vi.fn(real.drawCoverTitle) };
});
vi.mock("@swistory/story-engine/stages", async (original) => {
  const real = await original<typeof import("@swistory/story-engine/stages")>();
  return { ...real, getOpenParts: vi.fn(real.getOpenParts) };
});

openTestDb();

let accountId: string;

beforeAll(async () => {
  accountId = await newAccount();
});

beforeEach(() => {
  vi.mocked(drawCoverTitle).mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

const read = async (bookId: string) => (await getBook(testDb().db, bookId))!;
const cover = async (bookId: string) => (await read(bookId)).cover;
const stored = async (key: string) => (await bookFiles().get(key))?.bytes;
const newArt = (bookId: string) => ({ key: `books/${bookId}/new-art.png`, mimeType: "image/png", width: 64, height: 48 });
const coverJob = async (bookId: string) =>
  addJob(await read(bookId), {
    kind: "cover",
    state: "running",
    progress: { parts: [{ kind: "cover", number: null, state: "making", code: null }] },
  });

/** Runs `during` after the next title has been drawn and before it is saved. */
async function meanwhile(during: () => Promise<unknown>) {
  const real = await vi.importActual<typeof import("@swistory/story-engine/export")>("@swistory/story-engine/export");
  vi.mocked(drawCoverTitle).mockImplementationOnce(async (asked) => {
    const drawn = await real.drawCoverTitle(asked);
    await during();
    return drawn;
  });
}

/** The keys put into the file store from here on. */
function filesPut() {
  const put = vi.spyOn(getFileStore(), "put");
  return () => put.mock.calls.map(([key]) => key);
}

describe("drawTitle", () => {
  it("draws a missing title into a file named by the book, and saves it", async () => {
    const { id } = await wholeBook(accountId);

    expect(await drawTitle(accountId, id)).toEqual({ status: "drawn" });

    const { titled, titlePosition, showReference } = await cover(id);
    expect(titled).toMatchObject({ mimeType: "image/png", width: 1024, height: 768 });
    expect(titled!.key).toMatch(new RegExp(`^books/${id}/cover-titled-[0-9a-f-]+\\.png$`));
    expect(await stored(titled!.key)).toBeDefined();
    expect({ titlePosition, showReference }).toEqual({ titlePosition: "top", showReference: true });
  });

  it("draws anew for each place, and removes the picture it replaces", async () => {
    const { id } = await wholeBook(accountId);
    const places: (Place | undefined)[] = [
      undefined,
      { titlePosition: "bottom", showReference: true },
      { titlePosition: "bottom", showReference: false },
      { titlePosition: "top", showReference: false },
    ];
    const keys: string[] = [];
    const pictures: string[] = [];

    for (const place of places) {
      expect(await drawTitle(accountId, id, place)).toEqual({ status: "drawn" });
      const now = await cover(id);
      if (place) expect(now).toMatchObject(place);
      keys.push(now.titled!.key);
      pictures.push(Buffer.from((await stored(now.titled!.key))!).toString("base64"));
    }

    expect(new Set(pictures).size).toBe(4);
    for (const key of keys.slice(0, -1)) expect(await stored(key)).toBeUndefined();
  });

  it.each([
    ["no place", undefined],
    ["the place it has", { titlePosition: "top", showReference: true } as const],
  ])("draws nothing over a title that is there, asked with %s, and keeps its approval", async (_, place) => {
    const { id } = await wholeBook(accountId);
    await drawTitle(accountId, id);
    await approveCover(testDb().db, id, await read(id));
    const before = await cover(id);
    vi.mocked(drawCoverTitle).mockClear();

    expect(await drawTitle(accountId, id, place)).toEqual({ status: "drawn" });

    expect(drawCoverTitle).not.toHaveBeenCalled();
    expect(await cover(id)).toEqual(before);
  });

  it("writes the reference on a Bible story's cover only", async () => {
    const bible = await wholeBook(accountId);
    await drawTitle(accountId, bible.id);
    expect(vi.mocked(drawCoverTitle).mock.lastCall![0]).toMatchObject({
      title: bible.title,
      reference: bible.scriptureRef,
    });

    const other = await wholeBook(accountId);
    await testDb()
      .db.update(books)
      .set({ kind: "character", scriptureRef: null, faithfulness: null, value: "Kindness", closingVerseRef: "Ephesians 4:32" })
      .where(eq(books.id, other.id));
    await drawTitle(accountId, other.id);
    expect(vi.mocked(drawCoverTitle).mock.lastCall![0]).toMatchObject({ reference: null });
  });
});

describe("drawTitle, when the cover moves while the title is drawn", () => {
  const moves: [string, (bookId: string) => Promise<unknown>][] = [
    ["new cover art", (id) => setCoverArt(testDb().db, id, newArt(id))],
    ["another title", (id) => setTitle(testDb().db, id, "Another title")],
    [
      "another place",
      (id) => setCoverTitle(testDb().db, id, { titled: null, titlePosition: "bottom", showReference: true }),
    ],
    ["a book that is no longer to be checked", (id) => setState(id, "failed")],
  ];

  it.each(moves)("drops the drawn file: %s", async (_, move) => {
    const { id } = await wholeBook(accountId);
    const put = filesPut();
    await meanwhile(() => move(id));

    expect(await drawTitle(accountId, id)).toEqual({ status: "changed" });

    expect(put()).toHaveLength(1);
    expect(await stored(put()[0]!)).toBeUndefined();
    const [row] = await testDb().db.select().from(books).where(eq(books.id, id));
    expect(row!.coverTitledKey).toBeNull();
  });

  it("drops it, and answers busy, when a cover job has started", async () => {
    const { id } = await wholeBook(accountId);
    const put = filesPut();
    await meanwhile(() => coverJob(id));

    expect(await drawTitle(accountId, id)).toEqual({ status: "busy" });

    expect(await stored(put()[0]!)).toBeUndefined();
    expect((await cover(id)).titled).toBeNull();
  });

  it("drops it, and answers gone, when the book was deleted", async () => {
    const { id } = await wholeBook(accountId);
    const put = filesPut();
    await meanwhile(() => deleteBook(testDb().db, bookFiles(), id));

    expect(await drawTitle(accountId, id)).toEqual({ status: "gone" });
    expect(await stored(put()[0]!)).toBeUndefined();
  });

  it("keeps the title somebody else drew meanwhile, and its approval", async () => {
    const { id } = await wholeBook(accountId);
    const put = filesPut();
    await meanwhile(async () => {
      await drawTitle(accountId, id);
      await approveCover(testDb().db, id, await read(id));
    });

    expect(await drawTitle(accountId, id)).toEqual({ status: "drawn" });

    const now = await cover(id);
    // Theirs was put while the first call was still drawing.
    const [theirs, mine] = put();
    expect(now).toMatchObject({ approved: true, titled: { key: theirs! } });
    expect(await stored(mine!)).toBeUndefined();
  });
});

describe("drawTitle without ready art", () => {
  it("saves nothing when no place is asked", async () => {
    const { id } = await wholeBook(accountId);
    await setCoverArtState(testDb().db, id, "failed");
    const before = await read(id);

    expect(await drawTitle(accountId, id)).toEqual({ status: "no_art" });

    expect(await read(id)).toEqual(before);
    expect(drawCoverTitle).not.toHaveBeenCalled();
  });

  it("saves the place, for the title to be drawn when the art comes", async () => {
    const { id } = await wholeBook(accountId);
    await drawTitle(accountId, id);
    const old = (await cover(id)).titled!.key;
    await setCoverArtState(testDb().db, id, "failed");

    const place: Place = { titlePosition: "bottom", showReference: false };
    expect(await drawTitle(accountId, id, place)).toEqual({ status: "no_art" });

    expect(await cover(id)).toMatchObject({ ...place, titled: null });
    expect(await stored(old)).toBeUndefined();
  });

  it("saves no place while a cover job is open", async () => {
    const { id } = await wholeBook(accountId);
    await setCoverArtState(testDb().db, id, "making");
    await coverJob(id);

    expect(await drawTitle(accountId, id, { titlePosition: "bottom", showReference: true })).toEqual({ status: "busy" });
    expect((await cover(id)).titlePosition).toBe("top");
  });
});

describe("drawTitle that cannot", () => {
  it("answers busy while a cover job is open", async () => {
    const { id } = await wholeBook(accountId);
    await coverJob(id);

    expect(await drawTitle(accountId, id)).toEqual({ status: "busy" });
    expect((await cover(id)).titled).toBeNull();
  });

  it("answers gone for another account's book, or an id that names nothing", async () => {
    const { id } = await wholeBook(accountId);

    expect(await drawTitle(await newAccount(), id)).toEqual({ status: "gone" });
    expect(await drawTitle(accountId, randomUUID())).toEqual({ status: "gone" });
    expect(drawCoverTitle).not.toHaveBeenCalled();
    expect((await cover(id)).titled).toBeNull();
  });

  it("answers an error when the art is not in the file store", async () => {
    const { id } = await wholeBook(accountId);
    await setCoverArt(testDb().db, id, newArt(id));
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await drawTitle(accountId, id)).toEqual({ status: "error" });
    expect(logged.mock.calls).toEqual([["Drawing a cover title failed:", "unknown"]]);
  });

  it("keeps the file when the save threw, since it may have been saved", async () => {
    const { id } = await wholeBook(accountId);
    const put = filesPut();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getOpenParts).mockRejectedValueOnce(new Error("no connection"));

    expect(await drawTitle(accountId, id)).toEqual({ status: "error" });
    expect(await stored(put()[0]!)).toBeDefined();
  });

  it("still answers drawn when the old picture cannot be removed", async () => {
    const { id } = await wholeBook(accountId);
    await drawTitle(accountId, id);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(getFileStore(), "remove").mockRejectedValueOnce(new Error("the key of the file"));

    expect(await drawTitle(accountId, id, { titlePosition: "bottom", showReference: true })).toEqual({ status: "drawn" });
    expect(logged.mock.calls).toEqual([["Removing a cover title failed:", "unknown"]]);
  });
});
