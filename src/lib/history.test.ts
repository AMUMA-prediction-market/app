import { describe, expect, it } from "vitest";
import { thin } from "./history";

describe("history", () => {
  it("keeps every point when there are few", () => {
    expect(thin([1, 2, 3], 10)).toEqual([1, 2, 3]);
  });

  it("thins to about the limit, keeping the first and the last", () => {
    const out = thin(Array.from({ length: 1_000 }, (_, i) => i), 48);
    expect(out.length).toBeLessThanOrEqual(48);
    expect(out.length).toBeGreaterThan(24);
    expect(out[0]).toBe(0);
    expect(out[out.length - 1]).toBe(999);
  });

  it("keeps the points it chose as new ones arrive", () => {
    const before = thin(Array.from({ length: 1_000 }, (_, i) => i), 48);
    const after = thin(Array.from({ length: 1_010 }, (_, i) => i), 48);
    const kept = before.slice(0, -1).filter((x) => after.includes(x));
    expect(kept).toHaveLength(before.length - 1);
  });
});
