import { GET } from "./route";

const get = (...key: string[]) =>
  GET(new Request(`http://localhost/sample-files/${key.join("/")}`), { params: Promise.resolve({ key }) });

describe("the sample file route", () => {
  it.each([
    ["cover.png", "image/png"],
    ["page-1.mp3", "audio/mpeg"],
  ])("serves %s with its type and a long cache time", async (name, type) => {
    const response = await get(name);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(type);
    expect(response.headers.get("cache-control")).toBe("public, max-age=604800");
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });

  it.each([[["nothing.png"]], [["..", "package.json"]], [["../package.json"]], [[""]], [[]]])(
    "answers 404 for %j",
    async (key) => {
      expect((await get(...key)).status).toBe(404);
    },
  );
});

// Safari plays a sound only from an address that can serve a part of the file.
describe("a part of a sample file", () => {
  const part = (range: string, more: Record<string, string> = {}) =>
    GET(new Request("http://localhost/sample-files/page-1.mp3", { headers: { range, ...more } }), {
      params: Promise.resolve({ key: ["page-1.mp3"] }),
    });
  const bytes = async (response: Response) => new Uint8Array(await response.arrayBuffer());
  let whole: Uint8Array;

  beforeAll(async () => {
    whole = await bytes(await get("page-1.mp3"));
  });

  it("says that it can", async () => {
    expect((await get("page-1.mp3")).headers.get("accept-ranges")).toBe("bytes");
  });

  it.each([
    ["bytes=0-1", (size: number) => [0, 1, size]],
    ["bytes=100-", (size: number) => [100, size - 1, size]],
    ["bytes=-50", (size: number) => [size - 50, size - 1, size]],
    ["bytes=10-999999999", (size: number) => [10, size - 1, size]],
    ["bytes=-999999999", (size: number) => [0, size - 1, size]],
  ])("serves %s", async (range, expected) => {
    const [first, last, size] = expected(whole.length) as [number, number, number];
    const response = await part(range);

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe(`bytes ${first}-${last}/${size}`);
    expect(response.headers.get("content-type")).toBe("audio/mpeg");
    expect(await bytes(response)).toEqual(whole.slice(first, last + 1));
  });

  it.each(["bytes=999999999-", "bytes=-0"])("refuses %s, which is past the file", async (range) => {
    const response = await part(range);

    expect(response.status).toBe(416);
    expect(response.headers.get("content-range")).toBe(`bytes */${whole.length}`);
  });

  it.each(["bytes=5-2", "bytes=-", "bytes=0-1,4-5", "pages=1-2", "nonsense"])(
    "serves the whole file for %s",
    async (range) => {
      const response = await part(range);

      expect(response.status).toBe(200);
      expect(await bytes(response)).toEqual(whole);
    },
  );

  it("serves the whole file when the part depends on a version, since files here carry none", async () => {
    expect((await part("bytes=0-1", { "if-range": '"old"' })).status).toBe(200);
  });
});
