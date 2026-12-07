import { COLLATERAL, explorerAccount, PROGRAM_ID, WHITEPAPER_URL } from "../config";

/** The whitepaper, and where the program lives on chain. */
export function Docs() {
  return (
    <article className="docs">
      <div className="eyebrow">Docs</div>
      <h1>How AMUMA works</h1>
      <p>AMUMA is a prediction market built on AIMM, the Adaptive Information Market Mechanism.</p>

      <div className="card wp-card">
        <span className="wp-text">
          <span className="wp-title">Whitepaper</span>
          <span className="small muted">AIMM: Adaptive Information Market Mechanism. The mechanism, its rules and proofs.</span>
        </span>
        <a className="btn primary" href={WHITEPAPER_URL} target="_blank" rel="noreferrer">
          Read on GitHub ↗
        </a>
      </div>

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
