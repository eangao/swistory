import type { ProviderEnv } from "@swistory/shared/env";

/** Whether every provider is a mock. `mock:fail`, `mock:refuse`, and `mock:slow` are mocks too. */
export const isSampleMode = (env: ProviderEnv) =>
  Object.values(env).every((value) => !value || value.split(":")[0] === "mock");
