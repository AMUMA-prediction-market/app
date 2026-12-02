import { describe, expect, it } from "vitest";
import { thin } from "./history";

describe("history", () => {
  it("keeps every point when there are few", () => {
    expect(thin([1, 2, 3], 10)).toEqual([1, 2, 3]);
  });

  it("thins to the limit, keeping the first and the last", () => {
    const out = thin(Array.from({ length: 1_000 }, (_, i) => i), 11);
    expect(out).toHaveLength(11);
    expect(out[0]).toBe(0);
    expect(out[10]).toBe(999);
  });
});
