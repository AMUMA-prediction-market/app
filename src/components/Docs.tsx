import { COLLATERAL, explorerAccount, PROGRAM_ID, WHITEPAPER_URL } from "../config";

/** How AMUMA works, for a reader who knows markets but not this one; the exact rules are in the whitepaper. */
export function Docs() {
  return (
    <article className="docs">
      <div className="eyebrow">Docs</div>
      <h1>
        How <span className="grad-text">AMUMA</span> works
      </h1>
      <p>
        AMUMA is a prediction market built on AIMM, the Adaptive Information Market Mechanism. A small fund prices a market
        as deep as one many times larger, and next to every price AMUMA publishes a prediction range: how far that price
        can be trusted, given what the pot can pay.
      </p>

      <a className="card wp-card" href={WHITEPAPER_URL} target="_blank" rel="noreferrer">
        <span className="wp-text">
          <span className="wp-title">Whitepaper</span>
          <span className="small muted">AIMM: Adaptive Information Market Mechanism. The exact rules, with proofs.</span>
        </span>
        <span className="btn primary">Read on GitHub ↗</span>
      </a>

      <section className="card">
        <h2>A question</h2>
        <p>
          A question has several answers, exactly one of which happens: for example, the highest temperature in New York
          tomorrow, in two-degree buckets. On every answer you can buy <strong>Yes</strong>, which pays if that answer
          happens, or <strong>No</strong>, which pays if any other answer does. Prices across the answers add up to one.
        </p>
      </section>

      <section className="card">
        <h2>A small fund, deep prices</h2>
        <p>
          The operator opens a question with a fund <strong>ℓ</strong>, say $100, and a depth <strong>b</strong> chosen so
          the curve prices like a market holding <strong>L</strong>, say $500. A trade moves the price as little as it
          would in that larger market. The most the curve can owe beyond what was paid in is fixed when the question opens:
        </p>
        <div className="formula">L = b · ln(1 / lowest opening price)</div>
      </section>

      <section className="card">
        <h2>The pot and the payout</h2>
        <p>
          Everything paid in goes to the pot: the fund, plus every purchase, less every sale. When the result is in, each
          winning token is paid in full while the pot covers the winners, and an equal share of the pot if it ever does
          not:
        </p>
        <div className="formula">payout per winning token = min(1, pot ÷ winning tokens)</div>
        <p>What the result leaves in the pot goes back to the operator.</p>
      </section>

      <section className="card">
        <h2>The prediction range</h2>
        <p>
          A price is only as good as the money behind it. With <strong>p</strong> an answer's price,{" "}
          <strong>r_yes</strong> what a winning Yes would be paid and <strong>r_no</strong> the least a winning No could be
          paid, the range is
        </p>
        <div className="formula">[ max(0, 1 − (1 − p) ÷ r_no),  min(1, p ÷ r_yes) ]</div>
        <p>
          While the pot covers every answer, both payouts are 1 and the range is the price itself: the page says{" "}
          <strong>Fully backed</strong>. When the pot could not pay some answer in full, the range widens. A trader who
          believes the chance is above the range buys Yes; below it, No.
        </p>
      </section>

      <section className="card">
        <h2>Trading on devnet</h2>
        <p>
          Connect <strong>Phantom</strong> or <strong>Solflare</strong>, set to Solana devnet. The faucet in your account
          menu sends 1,000 test dollars, and a little devnet SOL for fees if your wallet has almost none. Your first trade
          on a question pays the small rent of your position, which comes back when it is redeemed.
        </p>
        <p>
          The live questions mirror Polymarket's daily-high markets for New York and London. Each opens at Polymarket's
          prices, and after the close its result is reported from Polymarket's. Every holder is then paid automatically:
          anyone may settle any holder, and the money only ever goes to the holder.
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
