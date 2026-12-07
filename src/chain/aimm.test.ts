import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { aimmEvents, errorText, programId } from "./aimm";
import { discriminator, Reader, Writer } from "./borsh";

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const trader = new PublicKey("22SVaGYVuUwvEEzwqgsD9jzcR8LkX7vgwxEkatRfTsEZ");

function traded(buy: boolean): Uint8Array {
  return new Writer()
    .bytes(discriminator("event", "Traded"))
    .u64(7n)
    .pubkey(trader)
    .bool(buy)
    .u8(2)
    .bool(true)
    .u64(40_000_000n)
    .u64(21_000_000n)
    .u64(0n)
    .vec([5n * 10n ** 17n, 5n * 10n ** 17n], (w, x) => w.u64(x))
    .vec([4n * 10n ** 17n, 4n * 10n ** 17n], (w, x) => w.u64(x))
    .vec([6n * 10n ** 17n, 6n * 10n ** 17n], (w, x) => w.u64(x))
    .u64(1_796_000_000_000_000_000n)
    .done();
}

describe("borsh", () => {
  it("reads back what it writes, at the edges of each size", () => {
    const bytes = new Writer().u8(255).bool(true).u32(4_294_967_295).u64((1n << 64n) - 1n).string("11–12°C").done();
    const r = new Reader(bytes);
    expect([r.u8(), r.bool(), r.u32(), r.u64(), r.string()]).toEqual([255, true, 4_294_967_295, (1n << 64n) - 1n, "11–12°C"]);
  });

  it("reads signed 128-bit numbers", () => {
    const b = new Uint8Array(16).fill(0xff);
    expect(new Reader(b).i128()).toBe(-1n);
  });

  it("refuses a u64 that does not fit", () => {
    expect(() => new Writer().u64(1n << 64n)).toThrow();
  });

  it("uses Anchor's discriminators", () => {
    // sha256("global:initialize")[0..8], as Anchor computes it
    expect(Array.from(discriminator("global", "initialize"))).toEqual([175, 175, 109, 31, 13, 152, 155, 237]);
  });
});

describe("events", () => {
  const me = programId.toBase58();
  it("reads a purchase from the program's own log", () => {
    const logs = [`Program ${me} invoke [1]`, `Program data: ${b64(traded(true))}`, `Program ${me} success`];
    const [ev] = aimmEvents(logs);
    expect(ev?.event).toBe("buy");
    expect(ev?.data.cost).toBe(21_000_000n);
    expect(ev?.data.tickets).toBe(40_000_000n);
    expect(ev?.data.trader).toBe(trader.toBase58());
  });

  it("ignores a look-alike logged by another program", () => {
    const other = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
    const logs = [`Program ${me} invoke [1]`, `Program ${other} invoke [2]`, `Program data: ${b64(traded(false))}`, `Program ${other} success`, `Program ${me} success`];
    expect(aimmEvents(logs)).toEqual([]);
  });

  it("says the program's reason for a refusal", () => {
    const logs = ["Program log: AnchorError occurred. Error Code: CostAboveMax. Error Number: 6023. Error Message: cost above max_cost."];
    expect(errorText(logs)).toBe("AMUMA: cost above max_cost");
    expect(errorText(["Program log: AnchorError occurred. Error Code: TradingClosed. Error Number: 6006. Error Message: TradingClosed."])).toBe("AMUMA: TradingClosed");
  });
});
