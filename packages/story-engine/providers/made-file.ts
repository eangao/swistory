import { MOCK_FILE, type MadeFile } from "../contract";
import { readSampleFile } from "../sample/sample-files";
import { ProviderError } from "./errors";

/**
 * The bytes of what a provider made. The caller puts them in the file store under the book's own
 * key; the made file's address is short-lived and is never saved.
 */
export async function readMadeFile(
  file: Pick<MadeFile, "url">,
  { signal }: { signal?: AbortSignal } = {},
): Promise<Uint8Array> {
  if (file.url.startsWith(MOCK_FILE)) return (await readSampleFile(file.url.slice(MOCK_FILE.length))).bytes;

  let response: Response;
  try {
    response = await fetch(file.url, { signal });
    if (response.ok) return new Uint8Array(await response.arrayBuffer());
  } catch {
    if (signal?.aborted) throw new ProviderError("job_ended", "The job ended while a made file was being read");
    // Nothing of what was thrown goes on: its message and its cause can hold the signed address.
    throw new ProviderError("provider_unavailable", "A made file could not be read");
  }
  // The status only: the address may carry a signature.
  const outage = response.status >= 500 || response.status === 429;
  throw new ProviderError(
    outage ? "provider_unavailable" : "provider_error",
    `A made file could not be read (${response.status})`,
  );
}
