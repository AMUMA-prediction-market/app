/** The one connection every read and send goes through. Public RPC nodes rate-limit, so web3.js retries a 429 itself. */
import { Connection, PublicKey } from "@solana/web3.js";
import { RPC_URL, WS_URL } from "../config";

export const connection = new Connection(RPC_URL, { commitment: "confirmed", wsEndpoint: WS_URL });

/** An account's SOL in lamports, which pays transaction fees and the rent of a position. */
export async function solBalance(owner: string): Promise<bigint> {
  return BigInt(await connection.getBalance(new PublicKey(owner)));
}
