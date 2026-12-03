/** A question's price history, read from the chain itself: every trade's event carries the prices and prediction
 * ranges after it, so the question's own transactions are its history. No indexer and no server, so every point can be
 * checked by anyone with its transaction. */
import { PublicKey, type ConfirmedSignatureInfo } from "@solana/web3.js";
import { aimmEvents, type Question } from "../chain/aimm";
import { connection } from "../chain/rpc";
import { HISTORY_URL } from "../config";

export interface HistoryPoint {
  /** milliseconds */
  time: number;
  /** The slot the trade landed in. */
  height: number;
  prices: bigint[];
  intervals: [bigint, bigint][];
}

/** The most signatures listed for one chart, newest first; older ones are left off. */
const MAX_TXS = 5_000;
/** The trades read for one chart, spread evenly over the question's life, the opening and the latest among them. */
const SAMPLES = 48;
/** Reads at once, and the pause between rounds: the public devnet node limits each method to a few calls a second. */
const AT_ONCE = 4;
const PAUSE_MS = 1_100;

type Kept = { slot: number; points: { time: number; prices: string[]; lower: string[]; upper: string[] }[] };

/** A confirmed transaction never changes, so what it said is kept in the browser and never read twice. */
const key = (sig: string) => `aimm:tx:${sig}`;
function cached(sig: string): Kept | undefined {
  try {
    const v = localStorage.getItem(key(sig));
    return v === null ? undefined : (JSON.parse(v) as Kept);
  } catch {
    return undefined;
  }
}
function keep(sig: string, k: Kept) {
  try {
    localStorage.setItem(key(sig), JSON.stringify(k));
  } catch {
    // storage full or blocked: read again next time
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function signatures(address: PublicKey, signal?: AbortSignal): Promise<ConfirmedSignatureInfo[]> {
  const out: ConfirmedSignatureInfo[] = [];
  let before: string | undefined;
  while (out.length < MAX_TXS) {
    signal?.throwIfAborted();
    const page = await connection.getSignaturesForAddress(address, { before, limit: 1_000 });
    out.push(...page.filter((s) => s.err === null));
    if (page.length < 1_000) break;
    before = page[page.length - 1]!.signature;
  }
  return out.reverse(); // oldest first
}

/** About `n` of `points` (oldest first), keeping the first and the last. The others sit on a grid of every 2^k-th
 * point, so as new points arrive the ones already chosen stay chosen and come from the cache, until the grid doubles. */
export function thin<T>(points: T[], n: number): T[] {
  if (points.length <= n) return points;
  let step = 1;
  while (points.length / step > n - 1) step *= 2;
  const out = points.filter((_, i) => i % step === 0);
  if ((points.length - 1) % step !== 0) out.push(points[points.length - 1]!);
  return out;
}

/** What one transaction said: the prices after each trade in it. Null if the node would not give it now. */
async function read(sig: string): Promise<Kept | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const tx = await connection.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
      if (!tx) return null;
      const points = aimmEvents(tx.meta?.logMessages ?? [])
        .filter((e) => e.event === "open" || e.event === "buy" || e.event === "sell")
        .map((e) => {
          const d = e.data as { time: bigint; prices: bigint[]; lower: bigint[]; upper: bigint[] };
          return { time: Number(d.time / 1_000_000n), prices: d.prices.map(String), lower: d.lower.map(String), upper: d.upper.map(String) };
        });
      return { slot: tx.slot, points };
    } catch {
      await sleep(PAUSE_MS * (attempt + 1));
    }
  }
  return null;
}

type Served = { time: number; slot: number; prices: string[]; lower: string[]; upper: string[] };

export async function loadHistory(q: Question, signal?: AbortSignal): Promise<HistoryPoint[]> {
  if (HISTORY_URL) {
    const res = await fetch(`${HISTORY_URL}?q=${encodeURIComponent(q.address)}`, { signal });
    if (!res.ok) throw new Error(`the history service answered ${res.status}`);
    const { points } = (await res.json()) as { points: Served[] };
    return points.map((p) => ({
      time: p.time,
      height: p.slot,
      prices: p.prices.map(BigInt),
      intervals: p.lower.map((lo, i) => [BigInt(lo), BigInt(p.upper[i]!)] as [bigint, bigint]),
    }));
  }
  return loadFromNode(q, signal);
}

async function loadFromNode(q: Question, signal?: AbortSignal): Promise<HistoryPoint[]> {
  const sigs = thin(await signatures(new PublicKey(q.address), signal), SAMPLES).map((s) => s.signature);
  const found = new Map<string, Kept>();
  const missing = sigs.filter((s) => {
    const hit = cached(s);
    if (hit) found.set(s, hit);
    return !hit;
  });
  for (let i = 0; i < missing.length; i += AT_ONCE) {
    signal?.throwIfAborted();
    if (i > 0) await sleep(PAUSE_MS);
    const chunk = missing.slice(i, i + AT_ONCE);
    const got = await Promise.all(chunk.map(read));
    got.forEach((k, j) => {
      if (!k) return;
      found.set(chunk[j]!, k);
      keep(chunk[j]!, k);
    });
  }
  return [...found.values()]
    .flatMap((k) =>
      k.points.map((p) => ({
        time: p.time,
        height: k.slot,
        prices: p.prices.map(BigInt),
        intervals: p.lower.map((lo, i) => [BigInt(lo), BigInt(p.upper[i]!)] as [bigint, bigint]),
      })),
    )
    .sort((a, b) => a.time - b.time || a.height - b.height);
}
