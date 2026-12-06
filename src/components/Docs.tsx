import { COLLATERAL, explorerAccount, PROGRAM_ID, WHITEPAPER_URL } from "../config";

/** The whitepaper, and where the program lives on chain. */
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
