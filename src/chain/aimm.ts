/** The AIMM program's accounts, views and instructions, typed. Every amount stays a bigint, so no number is ever
 * rounded before it is shown. Prices, payouts and prediction ranges are in WAD (1e18 = 1). */
import { Buffer } from "buffer";
import { createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import {
  ComputeBudgetProgram,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  type AccountMeta,
} from "@solana/web3.js";
import { COLLATERAL, PROGRAM_ID, RESOLVERS } from "../config";
import { discriminator, Reader, Writer } from "./borsh";
import { connection } from "./rpc";

export const programId = new PublicKey(PROGRAM_ID);
const MARKET = discriminator("account", "Market");
const POSITION = discriminator("account", "Position");
const CONFIG = discriminator("account", "Config");

const pda = (...seeds: Uint8Array[]) => PublicKey.findProgramAddressSync(seeds, programId)[0];
const le64 = (n: number) => new Writer().u64(BigInt(n)).done();
export const configAddress = () => pda(new TextEncoder().encode("config"));
export const questionAddress = (id: number) => pda(new TextEncoder().encode("question"), le64(id));
export const positionAddress = (question: PublicKey, holder: PublicKey) =>
  pda(new TextEncoder().encode("position"), question.toBytes(), holder.toBytes());

export interface Question {
  id: number;
  /** The question's account. */
  address: string;
  title: string;
  answers: string[];
  /** The collateral's mint. */
  collateral: string;
  /** The token program that owns the mint: Token or Token-2022. */
  tokenProgram: string;
  vault: string;
  operator: string;
  resolver: string;
  /** Reports the result if the resolver has not by `fallbackAfter`. */
  fallbackResolver: string;
  /** milliseconds, for Date */
  closeTime: number;
  resolveAfter: number;
  feeRate: bigint;
  opened: boolean;
  halted: boolean;
  resolved: boolean;
  winner: number | null;
  /** The curve's depth b, in the collateral's smallest unit. */
  depth: bigint;
  /** L: what an AMM would have to put up to price as deep as this. */
  virtualLiquidity: bigint;
  /** ℓ: the money the operator actually put up. */
  fund: bigint;
  /** Everything that can pay winners: the fund plus what buyers paid, less what sellers and winners took. */
  pot: bigint;
  /** WAD, one per answer; empty until it opens and once resolved. */
  prices: bigint[];
  /** WAD [lower, upper], one per answer: the prediction range. */
  intervals: [bigint, bigint][];
  /** WAD, what a winning token on each answer would be paid if it won now; after the result, the payout. */
  payouts: bigint[];
  yesSupply: bigint[];
  noSupply: bigint[];
}

export type Phase = "unopened" | "trading" | "halted" | "closed" | "resolved";

export function phaseOf(q: Question, now = Date.now()): Phase {
  if (q.resolved) return "resolved";
  if (!q.opened) return "unopened";
  if (q.halted) return "halted";
  return now >= q.closeTime ? "closed" : "trading";
}

/** Whether the question is one of the demo's: paid in the configured collateral, with both the resolver and the
 * fallback resolver among the trusted ones. Anyone can open a question with any token and any resolver, and such a
 * question's money and result are only as good as those accounts. */
export function isTrusted(
  q: Pick<Question, "collateral" | "resolver" | "fallbackResolver">,
  collateral: string = COLLATERAL,
  resolvers: readonly string[] = RESOLVERS,
): boolean {
  return q.collateral === collateral && resolvers.includes(q.resolver) && resolvers.includes(q.fallbackResolver);
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The arithmetic's own state, `aimm_core::Question` in Borsh, as the program keeps it in the question's account. */
interface CoreState {
  feeRate: bigint;
  closeTime: bigint;
  resolveAfter: bigint;
  halted: boolean;
  resolved: boolean;
  winner: number;
  depth: bigint | null;
  fund: bigint;
  pot: bigint;
  yes: bigint[];
  no: bigint[];
}

function readCore(bytes: Uint8Array): CoreState {
  const r = new Reader(bytes);
  r.u8(); // number of answers
  const feeRate = r.u128();
  const closeTime = r.u64();
  const resolveAfter = r.u64();
  r.u64(); // fallback_after
  const halted = r.bool();
  const resolved = r.bool();
  const winner = r.u8();
  let depth: bigint | null = null;
  if (r.u8() === 1) {
    depth = r.i128();
    r.vec((x) => x.i128());
    r.vec((x) => x.i128());
  }
  const fund = r.u128();
  const pot = r.u128();
  r.u128(); // fees paid
  r.u128(); // fees owed
  const yes = r.vec((x) => x.u128());
  const no = r.vec((x) => x.u128());
  return { feeRate, closeTime, resolveAfter, halted, resolved, winner, depth, fund, pot, yes, no };
}

interface MarketAccount {
  id: number;
  collateral: PublicKey;
  vault: PublicKey;
  operator: PublicKey;
  resolver: PublicKey;
  fallbackResolver: PublicKey;
  title: string;
  answers: string[];
  core: CoreState;
}

function readMarket(data: Uint8Array): MarketAccount {
  if (!sameBytes(data.subarray(0, 8), MARKET)) throw new Error("not a question account");
  const r = new Reader(data).skip(8);
  const id = Number(r.u64());
  r.u8(); // bump
  const collateral = r.pubkey();
  const vault = r.pubkey();
  const operator = r.pubkey();
  const resolver = r.pubkey();
  const fallbackResolver = r.pubkey();
  const title = r.string();
  const answers = r.vec((x) => x.string());
  const state = r.vec((x) => x.u8());
  return { id, collateral, vault, operator, resolver, fallbackResolver, title, answers, core: readCore(Uint8Array.from(state)) };
}

/** Runs a read-only instruction by simulation and returns what it returned. The question's operator pays the fee of a
 * transaction that is never sent, since a simulation needs an existing fee payer. */
async function simulate(ix: TransactionInstruction, payer: PublicKey): Promise<Reader> {
  // the node puts in a fresh blockhash itself (replaceRecentBlockhash), so none needs reading first
  const msg = new TransactionMessage({
    payerKey: payer,
    recentBlockhash: PublicKey.default.toBase58(),
    instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ix],
  }).compileToV0Message();
  const sim = await connection.simulateTransaction(new VersionedTransaction(msg), { sigVerify: false, replaceRecentBlockhash: true });
  if (sim.value.err) throw new Error(errorText(sim.value.logs ?? []) ?? `The read failed: ${JSON.stringify(sim.value.err)}`);
  const data = sim.value.returnData?.data?.[0];
  if (!data) throw new Error("The program returned nothing");
  return new Reader(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
}

/** The program's readable reason in a failed transaction's logs, or null. People see the site's name, AMUMA. */
export function errorText(logs: readonly string[]): string | null {
  for (const l of logs) {
    const m = l.match(/Error Code: (\w+)\. Error Number: \d+\. Error Message: (.+?)\.?$/);
    if (m) return `AMUMA: ${m[2] === m[1] ? m[1] : m[2]}`;
  }
  for (const l of logs) if (/insufficient funds|insufficient lamports/i.test(l)) return "Not enough in your account for this";
  return null;
}

const view = (name: string, market: PublicKey, args: Uint8Array = new Uint8Array()) =>
  new TransactionInstruction({ programId, keys: [{ pubkey: market, isSigner: false, isWritable: false }], data: Buffer.from(new Writer().bytes(discriminator("global", name)).bytes(args).done()) });

interface Snapshot {
  prices: bigint[];
  lower: bigint[];
  upper: bigint[];
  payouts: bigint[];
  virtualLiquidity: bigint;
}

async function snapshot(market: PublicKey, payer: PublicKey): Promise<Snapshot> {
  const r = await simulate(view("snapshot", market), payer);
  const u64s = () => r.vec((x) => x.u64());
  return { prices: u64s(), lower: u64s(), upper: u64s(), payouts: u64s(), virtualLiquidity: r.u64() };
}

const owners = new Map<string, Promise<string>>();
/** The token program behind a mint, read once. */
function tokenProgramOf(mint: PublicKey): Promise<string> {
  const key = mint.toBase58();
  if (!owners.has(key)) {
    owners.set(
      key,
      connection.getAccountInfo(mint).then((a) => {
        if (!a) throw new Error(`The token ${key} does not exist`);
        return a.owner.toBase58();
      }),
    );
  }
  return owners.get(key)!;
}

/** What a question shows before its prices are read: nothing to price, every winner paid in full. */
const unpriced = (n: number): Snapshot => ({ prices: [], lower: [], upper: [], payouts: Array<bigint>(n).fill(WAD_N), virtualLiquidity: 0n });
const WAD_N = 10n ** 18n;

/** A question from its account. Its prices are read too (one simulation) unless `price` is false: a list of many
 * questions reads them only for the ones still trading, since a public node limits how often it is asked. */
async function toQuestion(address: PublicKey, m: MarketAccount, price = true): Promise<Question> {
  const c = m.core;
  const live = c.depth !== null && !c.resolved;
  const [snap, tokenProgram] = await Promise.all([price && c.depth !== null ? snapshot(address, m.operator) : Promise.resolve(unpriced(m.answers.length)), tokenProgramOf(m.collateral)]);
  const ms = (ns: bigint) => Number(ns / 1_000_000n);
  return {
    id: m.id,
    address: address.toBase58(),
    title: m.title,
    answers: m.answers,
    collateral: m.collateral.toBase58(),
    tokenProgram,
    vault: m.vault.toBase58(),
    operator: m.operator.toBase58(),
    resolver: m.resolver.toBase58(),
    fallbackResolver: m.fallbackResolver.toBase58(),
    closeTime: ms(c.closeTime),
    resolveAfter: ms(c.resolveAfter),
    feeRate: c.feeRate,
    opened: c.depth !== null,
    halted: c.halted,
    resolved: c.resolved,
    winner: c.resolved ? c.winner : null,
    depth: c.depth ?? 0n,
    virtualLiquidity: snap.virtualLiquidity,
    fund: c.fund,
    pot: c.pot,
    prices: live ? snap.prices : [],
    intervals: live ? snap.lower.map((lo, i) => [lo, snap.upper[i]!] as [bigint, bigint]) : [],
    payouts: snap.payouts,
    yesSupply: c.yes,
    noSupply: c.no,
  };
}

export async function getQuestion(id: number): Promise<Question> {
  const address = questionAddress(id);
  const info = await connection.getAccountInfo(address);
  if (!info) throw new Error(`There is no question ${id}`);
  return toQuestion(address, readMarket(info.data));
}

/** Every question the program holds, in one read, then each one's prices. Questions their operator has closed are gone
 * from the chain and so from the list. */
export async function allQuestions(): Promise<Question[]> {
  const accounts = await connection.getProgramAccounts(programId, {
    filters: [{ memcmp: { offset: 0, bytes: Buffer.from(MARKET).toString("base64"), encoding: "base64" } }],
  });
  const markets = accounts.flatMap(({ pubkey, account }) => {
    try {
      return [{ pubkey, m: readMarket(account.data) }];
    } catch {
      return [];
    }
  });
  const now = BigInt(Date.now()) * 1_000_000n;
  const trading = (m: MarketAccount) => m.core.depth !== null && !m.core.resolved && !m.core.halted && now < m.core.closeTime;
  const read = await Promise.allSettled(markets.map(({ pubkey, m }) => toQuestion(pubkey, m, trading(m))));
  const ok = read.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = read.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (ok.length === 0 && failed) throw failed.reason;
  return ok.sort((a, b) => a.id - b.id);
}

export async function questionCount(): Promise<number> {
  const info = await connection.getAccountInfo(configAddress());
  if (!info || !sameBytes(info.data.subarray(0, 8), CONFIG)) return 0;
  return Number(new Reader(info.data).skip(8).u64());
}

export interface Quote {
  /** The curve's cost of a buy, or the capped refund of a sale. */
  amount: bigint;
  fee: bigint;
  /** What a buyer pays in all, or what a seller receives. */
  total: bigint;
  pricesAfter: bigint[];
}

async function quote(q: Question, range: number, yes: boolean, tokens: bigint, buy: boolean): Promise<Quote> {
  const args = new Writer().u8(range).bool(yes).u64(tokens).bool(buy).done();
  const r = await simulate(view("quote", new PublicKey(q.address), args), new PublicKey(q.operator));
  return { amount: r.u64(), fee: r.u64(), total: r.u64(), pricesAfter: r.vec((x) => x.u64()) };
}

export const quoteBuy = (q: Question, range: number, yes: boolean, tokens: bigint) => quote(q, range, yes, tokens, true);
export const quoteSell = (q: Question, range: number, yes: boolean, tokens: bigint) => quote(q, range, yes, tokens, false);

export interface Holdings {
  yes: bigint[];
  no: bigint[];
}

export async function holdings(q: Question, holder: string): Promise<Holdings> {
  const n = q.answers.length;
  const info = await connection.getAccountInfo(positionAddress(new PublicKey(q.address), new PublicKey(holder)));
  if (!info || !sameBytes(info.data.subarray(0, 8), POSITION)) return { yes: Array(n).fill(0n), no: Array(n).fill(0n) };
  const b = new Reader(info.data).skip(8 + 32 + 32 + 1).vec((x) => x.u128());
  return { yes: b.slice(0, n), no: b.slice(n, 2 * n) };
}

/** What a NO on `range` is paid if it wins: the lowest payout among the other answers, since any of them can win. */
export function noPayout(q: Question, range: number): bigint {
  const others = q.payouts.filter((_, j) => j !== range);
  return others.reduce((a, b) => (b < a ? b : a), others[0] ?? 0n);
}

/** What `h` is paid at settlement once `q` is resolved: YES on the winner, NO on every other answer. */
export function settlementValue(q: Question, h: Holdings): bigint {
  if (!q.resolved || q.winner === null) return 0n;
  const payout = q.payouts[q.winner] ?? 0n;
  const winning = h.yes[q.winner]! + h.no.reduce((s, x, j) => (j === q.winner ? s : s + x), 0n);
  return (winning * payout) / 10n ** 18n;
}

// ------------------------------------------------------------------------------------------------ transactions

/** One transaction's instructions, built for whichever wallet signs it. */
export interface Tx {
  build(owner: PublicKey): TransactionInstruction[];
}

const meta = (pubkey: PublicKey | string, isWritable = false, isSigner = false): AccountMeta => ({
  pubkey: typeof pubkey === "string" ? new PublicKey(pubkey) : pubkey,
  isSigner,
  isWritable,
});

function ix(name: string, keys: AccountMeta[], args: Uint8Array): TransactionInstruction {
  return new TransactionInstruction({ programId, keys, data: Buffer.from(new Writer().bytes(discriminator("global", name)).bytes(args).done()) });
}

/** The owner's token account for the question's collateral, made first if it does not exist yet. */
function tokenAccount(q: Question, owner: PublicKey): { address: PublicKey; make: TransactionInstruction } {
  const mint = new PublicKey(q.collateral);
  const program = new PublicKey(q.tokenProgram);
  const address = getAssociatedTokenAddressSync(mint, owner, true, program);
  return { address, make: createAssociatedTokenAccountIdempotentInstruction(owner, address, owner, mint, program) };
}

/** Buys `tokens` YES (or NO) on `range`, paying at most `maxCost` in all. */
export function buyTx(q: Question, range: number, yes: boolean, tokens: bigint, maxCost: bigint): Tx {
  return {
    build(owner) {
      const t = tokenAccount(q, owner);
      const market = new PublicKey(q.address);
      return [
        t.make,
        ix(
          "buy",
          [
            meta(market, true),
            meta(q.vault, true),
            meta(q.collateral),
            meta(owner, true, true),
            meta(t.address, true),
            meta(positionAddress(market, owner), true),
            meta(q.tokenProgram),
            meta(SystemProgram.programId),
          ],
          new Writer().u8(range).bool(yes).u64(tokens).u64(maxCost).done(),
        ),
      ];
    },
  };
}

export function sellTx(q: Question, range: number, yes: boolean, tokens: bigint, minProceeds: bigint): Tx {
  return {
    build(owner) {
      const t = tokenAccount(q, owner);
      const market = new PublicKey(q.address);
      return [
        t.make,
        ix(
          "sell",
          [
            meta(market, true),
            meta(q.vault, true),
            meta(q.collateral),
            meta(owner, false, true),
            meta(t.address, true),
            meta(positionAddress(market, owner), true),
            meta(q.tokenProgram),
          ],
          new Writer().u8(range).bool(yes).u64(tokens).u64(minProceeds).done(),
        ),
      ];
    },
  };
}

/** Settles the owner's position: pays their winning tokens and gives back the position's rent. */
export function redeemTx(q: Question): Tx {
  return {
    build(owner) {
      const t = tokenAccount(q, owner);
      const market = new PublicKey(q.address);
      return [
        t.make,
        ix(
          "redeem",
          [meta(market, true), meta(q.vault, true), meta(q.collateral), meta(owner, true), meta(t.address, true), meta(positionAddress(market, owner), true), meta(q.tokenProgram)],
          new Uint8Array(),
        ),
      ];
    },
  };
}

// ------------------------------------------------------------------------------------------------ events

export interface AimmEvent {
  event: string;
  data: Record<string, unknown>;
}

const EVENTS: [string, Uint8Array, (r: Reader) => AimmEvent][] = [
  [
    "Traded",
    discriminator("event", "Traded"),
    (r) => {
      const id = r.u64();
      const trader = r.pubkey().toBase58();
      const buy = r.bool();
      const range = r.u8();
      const yes = r.bool();
      const tickets = r.u64();
      const amount = r.u64();
      const fee = r.u64();
      const u64s = () => r.vec((x) => x.u64());
      const prices = u64s();
      const lower = u64s();
      const upper = u64s();
      const time = r.u64();
      const data = { id, trader, range, yes, tickets, fee, prices, lower, upper, time };
      return buy ? { event: "buy", data: { ...data, cost: amount } } : { event: "sell", data: { ...data, refund: amount } };
    },
  ],
  [
    "Opened",
    discriminator("event", "Opened"),
    (r) => {
      const id = r.u64();
      const depth = r.u64();
      const fund = r.u64();
      const u64s = () => r.vec((x) => x.u64());
      return { event: "open", data: { id, depth, fund, prices: u64s(), lower: u64s(), upper: u64s(), time: r.u64() } };
    },
  ],
  [
    "Redeemed",
    discriminator("event", "Redeemed"),
    (r) => ({ event: "redeem", data: { id: r.u64(), holder: r.pubkey().toBase58(), tickets: r.u64(), amount: r.u64() } }),
  ],
];

/** The events the AIMM program logged in a transaction. Only the program's own "Program data:" lines count, read while
 * the program is the one running, so another program's look-alike log is never taken for one. */
export function aimmEvents(logs: readonly string[]): AimmEvent[] {
  const out: AimmEvent[] = [];
  const stack: string[] = [];
  const me = programId.toBase58();
  for (const l of logs) {
    const invoke = l.match(/^Program (\w+) invoke/);
    if (invoke) {
      stack.push(invoke[1]!);
      continue;
    }
    if (/^Program \w+ (success|failed)/.test(l)) {
      stack.pop();
      continue;
    }
    if (stack[stack.length - 1] !== me || !l.startsWith("Program data: ")) continue;
    const bytes = Uint8Array.from(atob(l.slice("Program data: ".length)), (c) => c.charCodeAt(0));
    for (const [, disc, read] of EVENTS) {
      if (!sameBytes(bytes.subarray(0, 8), disc)) continue;
      try {
        out.push(read(new Reader(bytes).skip(8)));
      } catch {
        // a log that only looks like an event is not one
      }
    }
  }
  return out;
}
