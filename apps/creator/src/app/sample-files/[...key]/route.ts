import { createMemoryStore } from "@swistory/shared/storage";
import { withSampleFiles } from "@swistory/story-engine/sample";
import { sampleFileUrl } from "@/server/book-files";

// Open to anyone: the sample's files are in the repo, which is public. They are read through an
// empty store, so a half-set storage group cannot break the public sample.
const sample = withSampleFiles(createMemoryStore(), { urlForSample: sampleFileUrl });

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const file = await sample.get(`sample/${(await params).key.join("/")}`);
  if (!file) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(file.bytes), {
    // A week, not for ever: a file keeps its name when its picture changes.
    headers: { "Content-Type": file.mimeType, "Cache-Control": "public, max-age=604800" },
  });
}
