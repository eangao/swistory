import { createMemoryStore } from "@swistory/shared/storage";
import { withSampleFiles } from "@swistory/story-engine/sample";
import { sampleFileUrl } from "@/server/book-files";

// Open to anyone: the sample's files are in the repo, which is public. They are read through an
// empty store, so a half-set storage group cannot break the public sample.
const sample = withSampleFiles(createMemoryStore(), { urlForSample: sampleFileUrl });

/** The first and last byte asked for, "past" when the file has none of them, or null for the whole file. */
function askedPart(request: Request, size: number): { first: number; last: number } | "past" | null {
  // If-Range asks for a part of one version, and these files carry none to compare.
  if (request.headers.has("if-range")) return null;
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "") ?? [];
  if (!from && !to) return null;

  const first = from ? Number(from) : Math.max(0, size - Number(to));
  const last = from && to ? Math.min(Number(to), size - 1) : size - 1;
  if (first >= size) return "past";
  return first <= last ? { first, last } : null;
}

export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const file = await sample.get(`sample/${(await params).key.join("/")}`);
  if (!file) return new Response("Not found", { status: 404 });

  const bytes = new Uint8Array(file.bytes);
  // Safari plays a sound only from an address that serves parts of the file.
  const part = askedPart(request, bytes.length);
  if (part === "past") {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${bytes.length}` } });
  }

  // A week, not for ever: a file keeps its name when its picture changes.
  const headers = {
    "Content-Type": file.mimeType,
    "Cache-Control": "public, max-age=604800",
    "Accept-Ranges": "bytes",
  };
  if (!part) return new Response(bytes, { headers });
  return new Response(bytes.slice(part.first, part.last + 1), {
    status: 206,
    headers: { ...headers, "Content-Range": `bytes ${part.first}-${part.last}/${bytes.length}` },
  });
}
