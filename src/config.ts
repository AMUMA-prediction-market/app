/** Where the app points. Each value can be overridden at build time with a VITE_ variable (see .env.example). */
const env = import.meta.env;

export const CLUSTER = (env.VITE_CLUSTER ?? "devnet") as "devnet" | "mainnet-beta";
/** The AIMM program: every question is an account it owns. */
export const PROGRAM_ID = env.VITE_PROGRAM_ID ?? "DtckWQEzNAPLX89LvunJDZv3qiqyG6CtPT2VxKXMpfjp";
/** The token the demo's questions are paid in, a test dollar on devnet. Anyone can open a question with any token and
 * any resolver, so the site lists only the questions paid in this token and resolved by one of `RESOLVERS`. */
export const COLLATERAL = env.VITE_COLLATERAL ?? "11111111111111111111111111111111";
/** The accounts trusted to report a result, as resolver and as fallback resolver. */
export const RESOLVERS: readonly string[] = (env.VITE_RESOLVERS ?? "22SVaGYVuUwvEEzwqgsD9jzcR8LkX7vgwxEkatRfTsEZ")
  .split(",")
  .map((s: string) => s.trim())
  .filter(Boolean);
/** Where the site reads the chain and sends transactions: the bot's endpoint, set at build time, so visitors are not
 * held to the public node's limits; the public node otherwise. */
export const RPC_URL = env.VITE_RPC_URL ?? "https://api.devnet.solana.com";
/** Confirmations arrive over a websocket, which the bot's endpoint does not carry: the public node's. */
export const WS_URL = env.VITE_WS_URL ?? "wss://api.devnet.solana.com";
/** Sends a new account a little SOL for fees and 1,000 test dollars, set at build time. Without one the site points a
 * new account at the public devnet faucet. */
export const FAUCET_URL = env.VITE_FAUCET_URL ?? "";
/** Serves a question's price history from a node without the public one's tight limits, set at build time. Without it
 * the site reads the history from the public node itself, slowly. */
export const HISTORY_URL = env.VITE_HISTORY_URL ?? "";
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
export const explorerAccount = (a: string) => `https://explorer.solana.com/address/${a}${CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
/** Polymarket's public market data, shown beside AIMM's prices for the questions this app mirrors. */
export const POLYMARKET_API = env.VITE_POLYMARKET_API ?? "https://gamma-api.polymarket.com";
/** Polymarket's order-book API, for its price history. */
export const POLYMARKET_CLOB = env.VITE_POLYMARKET_CLOB ?? "https://clob.polymarket.com";

/** The whitepaper, on GitHub. */
export const WHITEPAPER_URL = env.VITE_WHITEPAPER_URL ?? "https://github.com/AMUMA-prediction-market/aimm/blob/main/whitepaper/aimm.pdf";

/** How long a quote, a price or a balance is shown before it is read again. */
export const REFRESH_MS = 8_000;
