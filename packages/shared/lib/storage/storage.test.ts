import { createMemoryStore } from "./memory";
import { createR2Store } from "./r2";
import type { FileStore } from "./file-store";

const env = {
  R2_ACCOUNT_ID: "account",
  R2_ACCESS_KEY_ID: "key-id",
  R2_SECRET_ACCESS_KEY: "very-secret",
  R2_BUCKET_NAME: "swistory-dev",
};

const bytes = new Uint8Array([1, 2, 3]);

type Request = { method: string; path: string; headers: Record<string, string>; body?: Uint8Array };

/** R2 as the S3 client sees it: a bucket over HTTP, kept in a map. */
function bucket(failWith?: number) {
  const files = new Map<string, { body: Uint8Array; type: string }>();
  const stream = (body: Uint8Array | string) =>
    new Response(body as BodyInit).body as unknown;
  return {
    files,
    async handle(request: Request) {
      const answer = (statusCode: number, body: Uint8Array | string = "", headers: Record<string, string> = {}) => ({
        response: { statusCode, headers, body: stream(body) },
      });
      if (failWith) return answer(failWith, "<Error><Code>InternalError</Code></Error>");
      if (request.method === "PUT") {
        files.set(request.path, { body: request.body!, type: request.headers["content-type"]! });
        return answer(200);
      }
      if (request.method === "DELETE") {
        files.delete(request.path);
        return answer(204);
      }
      const file = files.get(request.path);
      return file
        ? answer(200, file.body, { "content-type": file.type })
        : answer(404, "<Error><Code>NoSuchKey</Code><Message>No.</Message></Error>", {
            "content-type": "application/xml",
          });
    },
  };
}

describe.each<[string, () => FileStore]>([
  ["the memory store", () => createMemoryStore()],
  ["the R2 store", () => createR2Store(env, { requestHandler: bucket() })],
])("%s", (_name, make) => {
  it("gives back the bytes and the type that were put", async () => {
    const store = make();
    await store.put("books/1/page.png", bytes, "image/png");

    const file = await store.get("books/1/page.png");
    expect(file?.mimeType).toBe("image/png");
    expect([...file!.bytes]).toEqual([1, 2, 3]);
  });

  it("a file that is not there is null", async () => {
    expect(await make().get("books/1/none.png")).toBeNull();
  });

  it("a removed file is gone, and removing it again is fine", async () => {
    const store = make();
    await store.put("books/1/page.png", bytes, "image/png");
    await store.remove("books/1/page.png");
    await store.remove("books/1/page.png");

    expect(await store.get("books/1/page.png")).toBeNull();
  });
});

describe("the memory store", () => {
  it("keeps its own copy, so a caller reusing its buffer changes nothing", async () => {
    const store = createMemoryStore();
    const mine = new Uint8Array([1, 2, 3]);
    await store.put("a", mine, "image/png");
    mine[0] = 9;
    (await store.get("a"))!.bytes[1] = 9;

    expect([...(await store.get("a"))!.bytes]).toEqual([1, 2, 3]);
  });
});

describe("the R2 store", () => {
  it("writes to its own bucket on the account's address", async () => {
    const r2 = bucket();
    await createR2Store(env, { requestHandler: r2 }).put("books/1/page.png", bytes, "image/png");

    expect([...r2.files.keys()]).toEqual(["/swistory-dev/books/1/page.png"]);
  });

  it("signs an address that ends when asked, and never carries the secret", async () => {
    const url = new URL(
      await createR2Store(env).urlFor("books/1/page.png", { expiresInSeconds: 600 }),
    );

    expect(url.origin).toBe("https://account.r2.cloudflarestorage.com");
    expect(url.pathname).toBe("/swistory-dev/books/1/page.png");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(url.href).not.toContain("very-secret");
  });

  it("an outage is an error, never a missing file", async () => {
    const store = createR2Store(env, { requestHandler: bucket(500), maxAttempts: 1 });
    await expect(store.get("books/1/page.png")).rejects.toThrow();
  });
});

describe("getFileStore", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function load(values: Record<string, string>) {
    for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
    vi.resetModules();
    return (await import("./index")).getFileStore;
  }

  it("is the memory store with no values, and the same one each time", async () => {
    const getFileStore = await load(Object.fromEntries(Object.keys(env).map((name) => [name, ""])));
    await getFileStore().put("a", bytes, "image/png");

    expect(await getFileStore().get("a")).not.toBeNull();
    expect(await getFileStore().urlFor("a", { expiresInSeconds: 1 })).toBe("memory:a");
  });

  it("is R2 when the values are set", async () => {
    const getFileStore = await load(env);
    expect(await getFileStore().urlFor("a", { expiresInSeconds: 1 })).toContain("r2.cloudflarestorage.com");
  });
});
