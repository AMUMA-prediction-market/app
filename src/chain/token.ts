/** The collateral, an SPL token. On devnet it is a test dollar the site's faucet hands out. */
import { getAssociatedTokenAddressSync, unpackAccount, unpackMint } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { COLLATERAL } from "../config";
import { connection } from "./rpc";

export interface TokenMeta {
  symbol: string;
  decimals: number;
}

/** Short names for mints the site knows. A mint carries no symbol of its own unless it has metadata, so any other
 * token shows its address's start. */
const SYMBOLS: Record<string, string> = { [COLLATERAL]: import.meta.env.VITE_COLLATERAL_SYMBOL ?? "tUSD" };

export async function tokenMeta(mint: string): Promise<TokenMeta> {
  const key = new PublicKey(mint);
  const info = await connection.getAccountInfo(key);
  if (!info) throw new Error(`The token ${mint} does not exist`);
  const m = unpackMint(key, info, info.owner);
  return { symbol: SYMBOLS[mint] ?? mint.slice(0, 4), decimals: m.decimals };
}

/** What `owner` holds of `mint` in their associated token account; 0 when it does not exist yet. */
export async function tokenBalance(mint: string, owner: string): Promise<bigint> {
  const key = new PublicKey(mint);
  const info = await connection.getAccountInfo(key);
  if (!info) return 0n;
  const address = getAssociatedTokenAddressSync(key, new PublicKey(owner), true, info.owner);
  const acct = await connection.getAccountInfo(address);
  return acct ? unpackAccount(address, acct, info.owner).amount : 0n;
}
