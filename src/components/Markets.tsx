import { useState } from "react";
import { useNow, useQuestions } from "../hooks/data";
import { CITIES, cityOfTitle, splitTitle, timeLeft } from "../lib/format";
import { formatPercent } from "../lib/units";
import { phaseOf, type Question } from "../chain/aimm";

/** A question's short name, as a market symbol: "NYC · Dec 7". */
export function marketName(q: Pick<Question, "title">): string {
  const city = cityOfTitle(q.title);
  const date = splitTitle(q.title).date;
  const short = date?.replace(/^([A-Z][a-z]{2})[a-z]* /, "$1 ");
  return city && short ? `${city.inTitle} · ${short}` : q.title;
}

/** The market's name where the trade page's stats bar starts, as a trading site shows its symbol. */
export function MarketName({ q }: { q: Question }) {
  return (
    <div className="switch">
      <div className="switch-sym">{marketName(q)}</div>
      <div className="tiny faint">Highest temperature</div>
    </div>
  );
}

/** How many settled questions the Markets page shows after the live ones. */
const RECENT = 12;

type Filter = "all" | (typeof CITIES)[number]["slug"];

/** The home page, as on Polymarket: a card for every live question, then the latest settled ones. A card opens the
 * question's own page, where it is traded. */
export function Markets({ city }: { city: string | null }) {
  const questions = useQuestions();
  const now = useNow(30_000);
  const [filter, setFilter] = useState<Filter>((city as Filter | null) ?? "all");
  const all = (questions.data ?? []).filter((x) => x.opened && (filter === "all" || cityOfTitle(x.title)?.slug === filter));
  const live = all.filter((x) => phaseOf(x, now) === "trading").sort((a, b) => a.closeTime - b.closeTime);
  const past = all.filter((x) => phaseOf(x, now) !== "trading").sort((a, b) => b.closeTime - a.closeTime).slice(0, RECENT);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div className="filters">
        {(["all", ...CITIES.map((c) => c.slug)] as Filter[]).map((f) => (
          <button key={f} className={`chip-btn${filter === f ? " on" : ""}`} onClick={() => setFilter(f)}>
            {f === "all" ? "All" : CITIES.find((c) => c.slug === f)!.name}
          </button>
        ))}
      </div>
      {questions.isPending ? (
        <div className="market-grid">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card skeleton" style={{ height: 190 }} />
          ))}
        </div>
      ) : questions.isError && !questions.data ? (
        <div className="card empty">Could not reach Solana devnet. It will retry on its own.</div>
      ) : (
        <>
          <h2 className="section-title" style={{ margin: 0 }}>
            Live
          </h2>
          {live.length === 0 ? <div className="card empty">Nothing trading right now.</div> : <div className="market-grid">{live.map((q) => <Card key={q.id} q={q} now={now} />)}</div>}
          {past.length > 0 && (
            <>
              <h2 className="section-title" style={{ margin: "12px 0 0" }}>
                Recent
              </h2>
              <div className="market-grid">{past.map((q) => <Card key={q.id} q={q} now={now} />)}</div>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** One question as a card: its name, the three likeliest answers with their prices, and when it closes; or, once
 * settled, the answer that won. */
function Card({ q, now }: { q: Question; now: number }) {
  const phase = phaseOf(q, now);
  const top = q.prices
    .map((p, i) => ({ p, i }))
    .sort((a, b) => (b.p > a.p ? 1 : b.p < a.p ? -1 : 0))
    .slice(0, 3);
  return (
    <a className="card mcard" href={`#/q/${q.id}`}>
      <div className="mcard-head">
        <span className="mcard-sym">{marketName(q)}</span>
        {phase === "trading" ? (
          <span className="pill live">{timeLeft(q.closeTime - now)}</span>
        ) : q.resolved ? (
          <span className="pill">Settled</span>
        ) : (
          <span className="pill warn">Awaiting result</span>
        )}
      </div>
      <div className="mcard-q">{splitTitle(q.title).title}</div>
      {q.resolved && q.winner !== null ? (
        <div className="mcard-won">
          <span className="small muted">Result</span>
          <strong>{q.answers[q.winner]}</strong>
        </div>
      ) : top.length ? (
        <div className="mcard-rows">
          {top.map(({ p, i }) => (
            <div key={i} className="mini-row">
              <span className="mcard-answer">{q.answers[i]}</span>
              <span className="mini-bar">
                <span style={{ width: `${Math.max(2, Number((p * 100n) / 10n ** 18n))}%` }} />
              </span>
              <span className="num" style={{ fontWeight: 600, textAlign: "right" }}>{formatPercent(p, 0)}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="small faint">Waiting for the result</div>
      )}
    </a>
  );
}
