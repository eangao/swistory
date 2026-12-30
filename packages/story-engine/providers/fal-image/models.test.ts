import { FLUX_3_USD_PER_PICTURE, isFalModel } from "./models";

it("knows the two models by name, and no other", () => {
  expect(["flux-3", "nano-banana-3"].filter(isFalModel)).toEqual(["flux-3", "nano-banana-3"]);
  expect(["", "flux", "nano-banana", "toString", "__proto__"].filter(isFalModel)).toEqual([]);
});

it("has a list price for flux-3 that is above nothing, or the marked blank", () => {
  if (FLUX_3_USD_PER_PICTURE !== null) expect(FLUX_3_USD_PER_PICTURE).toBeGreaterThan(0);
});
