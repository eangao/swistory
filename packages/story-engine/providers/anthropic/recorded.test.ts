import { readdirSync, readFileSync } from "node:fs";
import { recorded } from "./testing";

const folder = new URL("./recorded/", import.meta.url);
const files = readdirSync(folder);

describe("the recorded answers", () => {
  it("are there", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s says the same in its text block as in its answer", (file) => {
    const reply = recorded(file.replace(/\.json$/, ""));
    if (reply.ending !== "answered") return;
    const blocks = reply.content as { type: string; text?: string }[];
    const text = blocks.find((block) => block.type === "text")?.text;
    expect(JSON.parse(text ?? "null")).toEqual(reply.answer);
  });

  it.each(files)("%s holds no address and no key", (file) => {
    expect(readFileSync(new URL(file, folder), "utf8")).not.toMatch(/https?:|@|sk-/);
  });
});
