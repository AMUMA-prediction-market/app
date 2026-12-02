# AMUMA

Demo at [amuma-cv4.pages.dev](https://amuma-cv4.pages.dev)

The market runs on Solana devnet. Its program, Rust engine and whitepaper are in
[AMUMA-prediction-market/aimm](https://github.com/AMUMA-prediction-market/aimm).

## Run it

Requires Node 22.13 or a later 22, Node 24, or Node 26 and later: the versions Vite, ESLint and Vitest all support.

```bash
npm ci
```

```bash
npm run dev
```

Open http://localhost:5173 and connect any Solana wallet set to devnet (Phantom, Solflare, Backpack and others are
found automatically). Trading pays small fees in devnet SOL, and a first trade on a question pays the rent of your
position, which comes back when it is redeemed. With a faucet configured (`VITE_FAUCET_URL`), the account menu and the
trade form send 1,000 tUSD, the test dollar, and a little devnet SOL if the wallet has almost none; without one, use
[faucet.solana.com](https://faucet.solana.com).

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

`npm run build` writes a static site to `dist/` that any static host can serve, from any path.

## Configuration

Every setting has a devnet default in `src/config.ts`, and each can be changed at build time through a `VITE_`
variable. See `.env.example`. `VITE_COLLATERAL` names the token the demo's questions are paid in, and `VITE_RESOLVERS`
the accounts trusted to report their results; the site lists only the questions that use them. Prices and quotes are
read by simulating the program's read-only instructions, so the site and the chain can never disagree. A question's
price history is read from its own transactions, whose events carry every price after each trade; a transaction never
changes, so what it said is kept in the browser.

## Layout

| Path | What it is |
|---|---|
| `src/chain/` | The program's accounts, reads and instructions in plain Borsh, events, the tUSD token, the wallet |
| `src/lib/` | Fixed-point units, the curve estimate, payouts, price history, Polymarket, formatting, each with tests |
| `src/hooks/` | React Query hooks for every read, and the transaction and faucet hooks |
| `src/components/` | The pages and their parts |

Amounts stay as bigint from the chain to the screen, so nothing is rounded before it is shown.

## Questions

The app lists the daily-high questions for the cities in `src/lib/format.ts` that are paid in the configured collateral
and resolved by the configured resolvers, as both resolver and fallback resolver. Anyone can open a question with the
program, with any token and any resolver, and a question with any other token or resolver is never listed. Any question can still be opened
at `#/q/<id>`: one that is not the demo's is shown read-only, with a notice naming its token, operator and resolver.
In the demo, the operator opens each day's questions at the matching Polymarket market's prices.

## Built with

| | |
|---|---|
| Interface | [React](https://react.dev) 19, [TanStack Query](https://tanstack.com/query) 5 |
| Wallet and Solana | [Solana Wallet Adapter](https://github.com/anza-xyz/wallet-adapter), `@solana/web3.js` 1, `@solana/spl-token`, `buffer` |
| Build and checks | [Vite](https://vite.dev) 8, TypeScript 6, Vitest 5, ESLint 10 |
| AI-assisted code | Written with [Claude Code](https://claude.com/claude-code) (Anthropic) under the team's direction; commits it worked on carry its co-author line |

## Licence

MIT. See [`LICENSE`](LICENSE).
