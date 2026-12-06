import { COLLATERAL, explorerAccount, PROGRAM_ID, WHITEPAPER_URL } from "../config";

/** What the whitepaper does not say: how this site's markets run and how to trade them. The mechanism itself is the
 * whitepaper's. */
export function Docs() {
  return (
    <article className="docs">
      <div className="eyebrow">Docs</div>
      <h1>
        How <span className="grad-text">AMUMA</span> works
      </h1>
      <p>AMUMA is a prediction market built on AIMM, the Adaptive Information Market Mechanism.</p>

      <a className="card wp-card" href={WHITEPAPER_URL} target="_blank" rel="noreferrer">
        <span className="wp-text">
          <span className="wp-title">Whitepaper</span>
          <span className="small muted">AIMM: Adaptive Information Market Mechanism. The mechanism, its rules and proofs.</span>
        </span>
        <span className="btn primary">Read on GitHub ↗</span>
      </a>

      <section className="card">
        <h2>These markets</h2>
        <p>
          Each day's highest temperature in New York and London, mirroring Polymarket's markets. Each question opens at
          Polymarket's prices with a $100 fund priced like $500, and after the close its result is reported from
          Polymarket's. Every holder is then paid automatically.
        </p>
      </section>

      <section className="card">
        <h2>Trading on devnet</h2>
        <p>
          Connect <strong>Phantom</strong> or <strong>Solflare</strong>, set to Solana devnet. The faucet in your account
          menu sends 1,000 test dollars, and a little devnet SOL for fees if your wallet has almost none. Your first trade
          on a question pays the small rent of your position, which comes back when it is paid out.
        </p>
      </section>

      <section className="card">
        <h2>On chain</h2>
        <p>
          Program{" "}
          <a href={explorerAccount(PROGRAM_ID)} target="_blank" rel="noreferrer">
            <code>{PROGRAM_ID}</code>
          </a>
          <br />
          Test dollar{" "}
          <a href={explorerAccount(COLLATERAL)} target="_blank" rel="noreferrer">
            <code>{COLLATERAL}</code>
          </a>
        </p>
      </section>
    </article>
  );
}
