import { expect, it } from "vitest";
import { contrast, parseColor, readableColor, type Rgb } from "../../src/color";

it.each<[string, Rgb]>([
  ["#0000ff", [24, 24, 27]],
  ["rgb(0, 0, 0)", [24, 24, 27]],
  ["#ffff00", [255, 255, 255]],
  ["rgb(189, 255, 40)", [255, 255, 255]],
])("makes %s readable on %s", (color, background) => {
  expect(contrast(parseColor(readableColor(color, background))!, background)).toBeGreaterThanOrEqual(4.5);
});

it("leaves a readable colour as it was and ignores nonsense", () => {
  expect(readableColor("rgb(189, 255, 40)", [24, 24, 27])).toBe("rgb(189, 255, 40)");
  expect(readableColor("", [0, 0, 0])).toBe("");
});
