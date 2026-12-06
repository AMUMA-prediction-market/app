import { useNow, useQuestions } from "../hooks/data";
import { cityOfTitle, splitTitle, timeLeft } from "../lib/format";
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

/** The Markets page: every live question, then the latest settled ones, each opening on the Trade page. */
export function Markets() {
  const questions = useQuestions();
  const now = useNow(30_000);
  if (questions.isPending) return <div className="card skeleton" style={{ height: 320 }} />;
  if (questions.isError && !questions.data) return <div className="card empty">Could not reach Solana devnet. It will retry on its own.</div>;
  const all = (questions.data ?? []).filter((x) => x.opened);
  const live = all.filter((x) => phaseOf(x, now) === "trading").sort((a, b) => a.closeTime - b.closeTime);
  const past = all.filter((x) => phaseOf(x, now) !== "trading").sort((a, b) => b.closeTime - a.closeTime).slice(0, RECENT);
  const lead = (x: Question) => {
    if (x.winner !== null) return x.answers[x.winner] ?? "";
    const i = x.prices.reduce((best, p, j) => (p > (x.prices[best] ?? 0n) ? j : best), 0);
    return x.prices.length ? `${x.answers[i]} · ${formatPercent(x.prices[i] ?? 0n, 0)}` : "";
  };
  const table = (rows: Question[], head: string, lastCol: string) => (
    <section className="card markets-card">
      <h2 className="markets-title">{head}</h2>
      {rows.length === 0 ? (
        <div className="small faint">Nothing trading right now.</div>
      ) : (
        <table className="markets">
          <thead>
            <tr>
              <th>Market</th>
              <th>Question</th>
              <th>{head === "Live" ? "Leading" : "Result"}</th>
              <th className="r">{lastCol}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.id} onClick={() => (window.location.hash = `#/q/${x.id}`)}>
                <td>
                  <a href={`#/q/${x.id}`} className="switch-sym small-sym">
                    {marketName(x)}
                  </a>
                </td>
                <td className="muted">{splitTitle(x.title).title}</td>
                <td>{lead(x)}</td>
                <td className="r num">{phaseOf(x, now) === "trading" ? timeLeft(x.closeTime - now) : x.resolved ? "settled" : "awaiting result"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
  return (
    <div className="stack" style={{ gap: 16 }}>
      {table(live, "Live", "Closes in")}
      {past.length > 0 && table(past, "Recent", "Status")}
    </div>
  );
}
