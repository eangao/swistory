import { readFileSync } from "node:fs";
import { readZip } from "./read-zip";

const source = (name: string) => readFileSync(new URL(`../source/${name}`, import.meta.url));

/** A copy of the zip with one byte changed. */
function flipped(zip: Uint8Array, at: number): Uint8Array {
  const copy = new Uint8Array(zip);
  copy[at] = copy[at]! ^ 0xff;
  return copy;
}

describe("readZip", () => {
  const web = source("engwebp_usfm.zip");

  it("opens both committed zips", () => {
    expect(readZip(web).size).toBe(72);
    expect(readZip(source("eng-kjv2006_usfm.zip")).size).toBe(70);
    expect([...readZip(web).keys()]).toContain("copr.htm");
  });

  it("throws when a byte of a file's data has changed", () => {
    // Just past the first local header, so inside the first file's data.
    const header = Buffer.from(web.buffer, web.byteOffset, web.length);
    const data = 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
    expect(() => readZip(flipped(web, data + 20))).toThrow();
  });

  it("throws when a file does not match its CRC-32", () => {
    const directory = Buffer.from(web).indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    expect(() => readZip(flipped(web, directory + 16))).toThrow(/CRC/);
  });

  it("throws on bytes that are not a zip", () => {
    expect(() => readZip(new TextEncoder().encode("a red hen sat on a log".repeat(10)))).toThrow(/not a zip/);
    expect(() => readZip(new Uint8Array(0))).toThrow(/not a zip/);
  });
});
