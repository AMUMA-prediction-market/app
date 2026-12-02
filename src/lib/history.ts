/** A question's price history, read from the chain itself: every trade's event carries the prices and prediction
 * ranges after it, so the question's own transactions are its history. No indexer and no server, so every point can be
 * checked by anyone with its transaction. */
import { PublicKey, type ConfirmedSignatureInfo } from "@solana/web3.js";
import { aimmEvents, type Question } from "../chain/aimm";
import { connection } from "../chain/rpc";

export interface HistoryPoint {
  /** milliseconds */
  time: number;
  /** The slot the trade landed in. */
  height: number;
  prices: bigint[];
  intervals: [bigint, bigint][];
}

/** The most transactions read for one chart, newest first; older ones are left off. */
const MAX_TXS = 2_000;
/** Transactions read per request. */
const BATCH = 50;
/** The most points drawn: more only crowd the line. */
const MAX_POINTS = 240;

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
  return out.slice(0, MAX_TXS);
}

/** Thins `points` to at most `n`, keeping the first and the last. */
export function thin<T>(points: T[], n: number): T[] {
  if (points.length <= n) return points;
  const step = (points.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => points[Math.round(i * step)]!);
}

export async function loadHistory(q: Question, signal?: AbortSignal): Promise<HistoryPoint[]> {
  const sigs = await signatures(new PublicKey(q.address), signal);
  const found = new Map<string, Kept>();
  const missing = sigs.filter((s) => {
    const hit = cached(s.signature);
    if (hit) found.set(s.signature, hit);
    return !hit;
  });
  for (let i = 0; i < missing.length; i += BATCH) {
    signal?.throwIfAborted();
    const chunk = missing.slice(i, i + BATCH);
    const txs = await connection.getTransactions(
      chunk.map((s) => s.signature),
      { commitment: "confirmed", maxSupportedTransactionVersion: 0 },
    );
    txs.forEach((tx, j) => {
      if (!tx) return;
      const points = aimmEvents(tx.meta?.logMessages ?? [])
        .filter((e) => e.event === "open" || e.event === "buy" || e.event === "sell")
        .map((e) => {
          const d = e.data as { time: bigint; prices: bigint[]; lower: bigint[]; upper: bigint[] };
          return { time: Number(d.time / 1_000_000n), prices: d.prices.map(String), lower: d.lower.map(String), upper: d.upper.map(String) };
        });
      const k = { slot: tx.slot, points };
      found.set(chunk[j]!.signature, k);
      keep(chunk[j]!.signature, k);
    });
  }
  const points = [...found.values()]
    .flatMap((k) =>
      k.points.map((p) => ({
        time: p.time,
        height: k.slot,
        prices: p.prices.map(BigInt),
        intervals: p.lower.map((lo, i) => [BigInt(lo), BigInt(p.upper[i]!)] as [bigint, bigint]),
      })),
    )
    .sort((a, b) => a.time - b.time || a.height - b.height);
  return thin(points, MAX_POINTS);
}
