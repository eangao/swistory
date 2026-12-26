import type { Book, InputFile } from "../contract";
import { ProviderError, resolveProvider } from "../providers";
import { getBook } from "../store";
import { readJob } from "./job";
import { makePart } from "./make-part";
import { newPart, type Part, type Progress } from "./progress";
import { openWorld, startedRun, wholeBook, writtenBook } from "./testing";
import type { Overrides } from "./testing-fakes";

const world = openWorld();
const mocks = { picture: resolveProvider("picture", {}), check: resolveProvider("picture_check", {}) };
const read = async (book: Book) => (await getBook(world.db, book.id))!;
const verdict = (safe: boolean) => ({ output: { safe, reasons: [] }, costUsd: 0, providerRequestId: null });
const fails = (code: ConstructorParameters<typeof ProviderError>[0]) => async () => {
  throw new ProviderError(code, "The shepherd at https://example.com/?sig=1");
};

afterEach(() => vi.unstubAllGlobals());

/** Makes one picture of a book and answers how it went, with every key that was put in the store. */
async function make(book: Book, part: Part, overrides: Overrides = {}, progress: Partial<Progress> = {}) {
  const ctx = await startedRun(world, book, { kind: "book", progress: { parts: [part], ...progress } });
  const puts: string[] = [];
  const files: Overrides["files"] = {
    put: async (key, bytes, mimeType) => {
      puts.push(key);
      await world.files.put(key, bytes, mimeType);
    },
    ...overrides.files,
  };
  const deps = world.runDeps({ ...overrides, files });
  const result = await makePart({ ...ctx, deps }, part);
  return { result, puts, progress: (await readJob(world.db, ctx.run.jobId))!.progress };
}

const page = newPart("page", 2);

describe("each kind of picture", () => {
  it("a character's is stored and saved, and the pictures have started", async () => {
    const book = await writtenBook(world);
    const { result, puts, progress } = await make(book, newPart("character", 2));
    expect(result).toBe("done");
    expect(progress).toMatchObject({ picturesStarted: true, parts: [{ state: "done", code: null }] });
    const [first, second] = (await read(book)).characters;
    expect(second).toMatchObject({ referenceState: "ready", reference: { key: puts[0], width: 1024, height: 768 } });
    expect(puts[0]).toMatch(new RegExp(`^books/${book.id}/character-2-`));
    expect((await world.files.get(puts[0]!))!.bytes.length).toBeGreaterThan(100);
    expect(first!.referenceState).toBe("waiting");
  });

  it("a page and the cover get every character's picture, signed for 15 minutes for each drawing", async () => {
    const book = await wholeBook(world);
    const signed: number[] = [];
    const sent: InputFile[][] = [];
    const files: Overrides["files"] = {
      urlFor: async (key, { expiresInSeconds }) => `memory:${key}?${signed.push(expiresInSeconds)}`,
    };
    const picture: Partial<typeof mocks.picture> = {
      pagePicture: (input, context) => {
        sent.push(input.references);
        return sent.length === 1 ? fails("provider_unavailable")() : mocks.picture.pagePicture(input, context);
      },
      coverArt: (input, context) => {
        sent.push(input.references);
        return mocks.picture.coverArt(input, context);
      },
    };
    expect((await make(book, page, { files, adapters: { picture } })).result).toBe("done");
    expect((await make(book, newPart("cover"), { files, adapters: { picture } })).result).toBe("done");

    expect(signed).toEqual(Array(6).fill(900));
    const keys = book.characters.map((character) => character.reference!.key);
    expect(sent.map((list) => list.map(({ url }) => url.split("?")[0]))).toEqual(
      Array(3).fill(keys.map((key) => `memory:${key}`)),
    );
    expect(new Set(sent.flat().map(({ url }) => url)).size).toBe(6);
  });

  it("removes the old file once the new one is saved", async () => {
    const book = await wholeBook(world, { state: "approved" });
    for (const part of [page, newPart("cover"), newPart("character", 1)]) {
      expect((await make(book, part)).result).toBe("done");
    }
    for (const old of [book.pages[1]!.picture!, book.cover.art!, book.characters[0]!.reference!]) {
      expect(await world.files.get(old.key)).toBeNull();
    }
    const now = await read(book);
    expect(now.state).toBe("in_review");
    expect(await world.files.get(now.pages[1]!.picture!.key)).not.toBeNull();
  });

  it("a file that cannot be removed does not fail the part", async () => {
    const book = await wholeBook(world);
    const remove = async () => {
      throw new Error("No way to https://example.com");
    };
    expect((await make(book, page, { files: { remove } })).result).toBe("done");
    expect(world.logs).toEqual([
      { event: "remove_failed", jobId: expect.any(String), key: book.pages[1]!.picture!.key, code: "Error" },
    ]);
  });
});

describe("a character's new look", () => {
  const change = { position: 1, name: "The farmer", description: "A tall man in a green coat." };

  it("is what is drawn, and is saved with its picture", async () => {
    const book = await wholeBook(world);
    const characterReference = vi.fn(mocks.picture.characterReference);
    const adapters = { picture: { characterReference } };
    const { result } = await make(book, newPart("character", 1), { adapters }, { changes: [change] });
    expect(result).toBe("done");
    const { name, description } = change;
    expect(characterReference.mock.calls[0]![0]).toEqual({ character: { name, description }, styleId: book.styleId });
    const [character] = (await read(book)).characters;
    expect(character).toMatchObject({ name, description });
    expect(character!.reference).not.toEqual(book.characters[0]!.reference);
  });

  it("is not saved when the picture cannot be made", async () => {
    const book = await wholeBook(world);
    const adapters = { picture: { characterReference: fails("provider_refused") } };
    const { result, progress } = await make(book, newPart("character", 1), { adapters }, { changes: [change] });
    expect(result).toBe("failed");
    expect(progress.changes).toEqual([change]);
    expect((await read(book)).characters).toEqual(book.characters);
  });
});

describe("the safety check", () => {
  const drawing = (check: () => Promise<ReturnType<typeof verdict>>) => {
    const pagePicture = vi.fn(mocks.picture.pagePicture);
    return { pagePicture, adapters: { picture: { pagePicture }, picture_check: { check: vi.fn(check) } } };
  };

  it("draws an unsafe picture once more", async () => {
    let asked = 0;
    const { pagePicture, adapters } = drawing(async () => verdict(++asked === 2));
    const { result, puts } = await make(await writtenBook(world), page, { adapters });
    expect(result).toBe("done");
    expect(pagePicture).toHaveBeenCalledTimes(2);
    expect(puts).toHaveLength(1);
  });

  it("blocks the part when the second is unsafe too, and stores neither", async () => {
    const book = await writtenBook(world);
    const { pagePicture, adapters } = drawing(async () => verdict(false));
    const { result, puts, progress } = await make(book, page, { adapters });
    expect(result).toBe("blocked");
    expect(pagePicture).toHaveBeenCalledTimes(2);
    expect(puts).toEqual([]);
    expect(progress.parts).toEqual([{ ...page, state: "blocked", code: "picture_blocked" }]);
    expect((await read(book)).pages[1]).toMatchObject({ pictureState: "blocked", picture: null });
  });

  it.each([["provider_unavailable", "provider_down", 3], ["provider_error", "provider_problem", 1]] as const)(
    "a check that fails (%s) is a failed picture, never a pass",
    async (thrown, code, times) => {
      const book = await writtenBook(world);
      const { pagePicture, adapters } = drawing(fails(thrown));
      const { result, puts, progress } = await make(book, page, { adapters });
      expect(result).toBe("failed");
      expect(adapters.picture_check.check).toHaveBeenCalledTimes(times);
      expect(pagePicture).toHaveBeenCalledTimes(1);
      expect(puts).toEqual([]);
      expect(progress.parts[0]).toMatchObject({ state: "failed", code });
      expect((await read(book)).pages[1]!.pictureState).toBe("failed");
    },
  );
});

describe("the made file", () => {
  const madeAs = (url: string, mimeType: string) => async () => ({
    output: { url, mimeType, width: 8, height: 6 },
    costUsd: 0,
    providerRequestId: null,
  });

  it("is read again in an outage without drawing again", async () => {
    const answers = [new Response(null, { status: 503 }), new Response(new Uint8Array([1, 2, 3]))];
    vi.stubGlobal("fetch", async () => answers.shift());
    const pagePicture = vi.fn(madeAs("https://example.com/made.png", "image/png"));
    const { result, puts } = await make(await writtenBook(world), page, { adapters: { picture: { pagePicture } } });
    expect(result).toBe("done");
    expect(pagePicture).toHaveBeenCalledTimes(1);
    expect(world.waits).toEqual([2000]);
    expect((await world.files.get(puts[0]!))!.bytes).toEqual(new Uint8Array([1, 2, 3]));
  });

  it.each(["image/tiff", "audio/mpeg"])("of a type a book's picture cannot have (%s) is the provider's problem", async (type) => {
    const adapters = { picture: { pagePicture: madeAs("mock:sample/page-1.png", type) } };
    const { result, puts, progress } = await make(await writtenBook(world), page, { adapters });
    expect(result).toBe("failed");
    expect(progress.parts[0]).toMatchObject({ code: "provider_problem" });
    expect(puts).toEqual([]);
  });
});

describe("the picture that is there", () => {
  it.each([[page], [newPart("cover")], [newPart("character", 1)]])("stays, approved, when a new one fails: %o", async (part) => {
    const book = await wholeBook(world, { state: "approved" });
    const down = fails("provider_unavailable");
    const during: Book[] = [];
    const draw = async () => {
      during.push(await read(book));
      return down();
    };
    const picture = { pagePicture: draw, coverArt: draw, characterReference: draw };
    expect((await make(book, part, { adapters: { picture } })).result).toBe("failed");
    expect(during[0]).toEqual(book);
    expect(await read(book)).toEqual(book);
  });

  it("where there is none, the book says making and then failed", async () => {
    const book = await writtenBook(world);
    const during: string[] = [];
    const draw = async () => {
      const now = await read(book);
      during.push(now.pages[1]!.pictureState, now.cover.artState, now.characters[0]!.referenceState);
      return fails("provider_refused")();
    };
    const adapters = { picture: { pagePicture: draw, coverArt: draw, characterReference: draw } };
    for (const part of [page, newPart("cover"), newPart("character", 1)]) await make(book, part, { adapters });
    expect(during).toEqual(["making", "waiting", "waiting", "failed", "making", "waiting", "failed", "failed", "making"]);
    expect((await read(book)).characters[0]!.referenceState).toBe("failed");
  });
});
