/** Just enough Borsh to talk to the AIMM program: the layout Anchor uses for instruction arguments, accounts, events and
 * return values. Little-endian integers, u32-length-prefixed vectors and strings, a one-byte tag for options. */
import { sha256 } from "@noble/hashes/sha2";
import { PublicKey } from "@solana/web3.js";

/** Anchor's 8-byte discriminator: the start of sha256("<namespace>:<name>"). */
export function discriminator(namespace: "global" | "account" | "event", name: string): Uint8Array {
  return sha256(new TextEncoder().encode(`${namespace}:${name}`)).slice(0, 8);
}

export class Writer {
  private parts: Uint8Array[] = [];

  bytes(b: Uint8Array): this {
    this.parts.push(b);
    return this;
  }

  private int(v: bigint, size: number): this {
    const b = new Uint8Array(size);
    let x = BigInt.asUintN(size * 8, v);
    for (let i = 0; i < size; i++) {
      b[i] = Number(x & 0xffn);
      x >>= 8n;
    }
    return this.bytes(b);
  }

  u8(v: number): this {
    return this.int(BigInt(v), 1);
  }

  bool(v: boolean): this {
    return this.u8(v ? 1 : 0);
  }

  u32(v: number): this {
    return this.int(BigInt(v), 4);
  }

  u64(v: bigint): this {
    if (v < 0n || v >= 1n << 64n) throw new Error(`${v} does not fit in 64 bits`);
    return this.int(v, 8);
  }

  string(s: string): this {
    const b = new TextEncoder().encode(s);
    return this.u32(b.length).bytes(b);
  }

  pubkey(k: PublicKey): this {
    return this.bytes(k.toBytes());
  }

  vec<T>(items: readonly T[], each: (w: this, x: T) => void): this {
    this.u32(items.length);
    for (const x of items) each(this, x);
    return this;
  }

  done(): Uint8Array {
    const out = new Uint8Array(this.parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of this.parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }
}

export class Reader {
  at = 0;
  constructor(private b: Uint8Array) {}

  private take(n: number): Uint8Array {
    if (this.at + n > this.b.length) throw new Error("account data ended early");
    const s = this.b.subarray(this.at, this.at + n);
    this.at += n;
    return s;
  }

  private uint(size: number): bigint {
    const s = this.take(size);
    let x = 0n;
    for (let i = size - 1; i >= 0; i--) x = (x << 8n) | BigInt(s[i]!);
    return x;
  }

  skip(n: number): this {
    this.take(n);
    return this;
  }

  u8(): number {
    return Number(this.uint(1));
  }

  bool(): boolean {
    return this.u8() !== 0;
  }

  u32(): number {
    return Number(this.uint(4));
  }

  u64(): bigint {
    return this.uint(8);
  }

  u128(): bigint {
    return this.uint(16);
  }

  i128(): bigint {
    return BigInt.asIntN(128, this.uint(16));
  }

  string(): string {
    return new TextDecoder().decode(this.take(this.u32()));
  }

  pubkey(): PublicKey {
    return new PublicKey(this.take(32));
  }

  vec<T>(each: (r: this) => T): T[] {
    const n = this.u32();
    return Array.from({ length: n }, () => each(this));
  }
}
