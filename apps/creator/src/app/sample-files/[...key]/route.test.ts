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
