import { createMemoryStore } from "@swistory/shared/storage";
import { patientFiles } from "./patient-files";

const KEY = "books/b/page-1.png";

async function storeThatFails(times: number, error: unknown = new Error("No answer")) {
  const store = createMemoryStore();
  await store.put(KEY, new Uint8Array([1]), "image/png");
  let tries = 0;
  const remove = vi.fn(async (key: string) => {
    if (tries++ < times) throw error;
    await store.remove(key);
  });
  return { store: { ...store, remove }, remove };
}

describe("patientFiles", () => {
  it.each([0, 1, 2])("removes a file whose removal failed %i times", async (times) => {
    const { store, remove } = await storeThatFails(times);
    const { files, left } = patientFiles(store);

    await files.remove(KEY);

    expect(remove).toHaveBeenCalledTimes(times + 1);
    expect(await store.get(KEY)).toBeNull();
    expect(left).toEqual([]);
  });

  it.each<[string, unknown, string]>([
    ["its code", Object.assign(new Error("secret words"), { code: "ECONNREFUSED" }), "ECONNREFUSED"],
    ["its name when there is no code", Object.assign(new Error("secret words"), { name: "AccessDenied" }), "AccessDenied"],
    ["unknown for what is no error", "secret words", "unknown"],
  ])("gives up after three tries, and records the key with %s", async (_, error, reason) => {
    const { store, remove } = await storeThatFails(Infinity, error);
    const { files, left } = patientFiles(store);

    await expect(files.remove(KEY)).rejects.toBe(error);

    expect(remove).toHaveBeenCalledTimes(3);
    expect(left).toEqual([{ key: KEY, reason }]);
  });

  it("leaves the store's other work as it is", async () => {
    const { store } = await storeThatFails(0);

    expect((await patientFiles(store).files.get(KEY))?.mimeType).toBe("image/png");
  });
});
