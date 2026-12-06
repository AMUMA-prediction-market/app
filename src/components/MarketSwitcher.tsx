import { useEffect, useRef, useState } from "react";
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

/** How many settled questions the list shows after the live ones. */
const RECENT = 6;

/** The market name in the stats bar, opening a list of every live question and the latest settled ones. */
export function MarketSwitcher({ q }: { q: Question }) {
  const questions = useQuestions();
  const now = useNow(30_000);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("click", close);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", close);
      window.removeEventListener("keydown", esc);
    };
  }, []);

  const all = (questions.data ?? []).filter((x) => x.opened);
  const live = all.filter((x) => phaseOf(x, now) === "trading").sort((a, b) => a.closeTime - b.closeTime);
  const past = all.filter((x) => phaseOf(x, now) !== "trading").sort((a, b) => b.closeTime - a.closeTime).slice(0, RECENT);
  const lead = (x: Question) => {
    if (x.winner !== null) return `${x.answers[x.winner]} won`;
    const i = x.prices.reduce((best, p, j) => (p > (x.prices[best] ?? 0n) ? j : best), 0);
    return x.prices.length ? `${x.answers[i]} ${formatPercent(x.prices[i] ?? 0n, 0)}` : "";
  };
  const row = (x: Question) => (
    <a key={x.id} href={`#/q/${x.id}`} className={`switch-row${x.id === q.id ? " on" : ""}`} onClick={() => setOpen(false)}>
      <span className="switch-sym">{marketName(x)}</span>
      <span className="small muted">{lead(x)}</span>
      <span className="small faint num">{phaseOf(x, now) === "trading" ? timeLeft(x.closeTime - now) : x.resolved ? "settled" : "closed"}</span>
    </a>
  );

  return (
    <div className="switch" ref={box}>
      <button className="switch-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="switch-sym">{marketName(q)}</span>
        <span className="switch-caret">▾</span>
      </button>
      <div className="tiny faint">Highest temperature</div>
      {open && (
        <div className="switch-pop">
          <div className="switch-head">Live</div>
          {live.length ? live.map(row) : <div className="small faint switch-none">Nothing trading right now</div>}
          {past.length > 0 && <div className="switch-head">Recent</div>}
          {past.map(row)}
        </div>
      )}
    </div>
  );
}
