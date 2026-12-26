import { cp } from "node:fs/promises";
import { join } from "node:path";
import type { BuildExtension } from "@trigger.dev/build";
import { ffmpeg } from "@trigger.dev/build/extensions/core";
import { defineConfig } from "@trigger.dev/sdk";

const SAMPLE_FILES = "packages/story-engine/sample/files";

/**
 * Puts the sample book's files in the build folder. Trigger.dev's own `additionalFiles` puts them
 * outside it on Windows, where it does not take the leading `..` off a path.
 */
const sampleFiles: BuildExtension = {
  name: "sample-files",
  async onBuildComplete({ workingDir }, { outputPath }) {
    await cp(join(workingDir, "../..", SAMPLE_FILES), join(outputPath, SAMPLE_FILES), { recursive: true });
  },
};

export default defineConfig({
  // From the Trigger.dev dashboard (Project settings). Not a secret. The placeholder stands in
  // until the engineer creates swiStories' own project; `trigger dev` needs the real one.
  project: process.env.TRIGGER_PROJECT_REF || "proj_placeholder",
  dirs: ["./src/trigger"],
  maxDuration: 3600,
  // In dev too, a run works from the build folder, where the files below are.
  legacyDevProcessCwdBehaviour: false,
  // The next run starts faster. Our code keeps only what any run may share: the database
  // connection, the file store, the env values, and where the sample's files are.
  processKeepAlive: true,
  build: {
    // Sets FFMPEG_PATH and FFPROBE_PATH on the worker, for the voice and the story video.
    // The mocks read the sample book's files.
    extensions: [ffmpeg(), sampleFiles],
  },
  retries: {
    enabledInDev: true,
    default: {
      maxAttempts: 3,
      factor: 2,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      randomize: true,
    },
  },
});
