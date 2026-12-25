import config from "../../trigger.config";
import { ping, pingTask } from "./ping";

describe("ping", () => {
  it("answers with the time it ran", () => {
    expect(ping(new Date("2026-12-24T00:00:00Z"))).toEqual({ ok: true, at: "2026-12-24T00:00:00.000Z" });
  });

  it("is the task the worker knows as ping", () => {
    expect(pingTask.id).toBe("ping");
  });
});

describe("trigger.config", () => {
  async function load() {
    vi.resetModules();
    return (await import("../../trigger.config")).default;
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("finds tasks in src/trigger", () => {
    expect(config.dirs).toEqual(["./src/trigger"]);
  });

  it("retries a failed run three times, in dev too", () => {
    expect(config.retries?.enabledInDev).toBe(true);
    expect(config.retries?.default?.maxAttempts).toBe(3);
  });

  it("takes the project from TRIGGER_PROJECT_REF", async () => {
    vi.stubEnv("TRIGGER_PROJECT_REF", "proj_abc123");

    expect((await load()).project).toBe("proj_abc123");
  });

  it("uses a placeholder project until the engineer makes one", async () => {
    vi.stubEnv("TRIGGER_PROJECT_REF", "");

    expect((await load()).project).toBe("proj_placeholder");
  });

  it("puts ffmpeg on the worker", () => {
    expect(config.build?.extensions?.map((extension) => extension.name)).toContain("ffmpeg");
  });

  it("carries the sample book's files to the worker, for the mocks", () => {
    expect(config.build?.extensions?.map((extension) => extension.name)).toContain("additionalFiles");
  });

  it("works from the build folder in dev, as a deployment does, so the files are found the same way", () => {
    expect(config.legacyDevProcessCwdBehaviour).toBe(false);
  });

  it("keeps the process between runs", () => {
    expect(config.processKeepAlive).toBe(true);
  });
});
