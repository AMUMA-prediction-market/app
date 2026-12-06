import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { Docs } from "./components/Docs";
import { Markets } from "./components/Markets";
import { MarketPage } from "./components/MarketPage";
import { useNow, useQuestions } from "./hooks/data";
import { cityBySlug, cityOfTitle, type City } from "./lib/format";
import { phaseOf } from "./chain/aimm";

type Route = { page: "home" } | { page: "docs" } | { page: "markets" } | { page: "city"; city: City } | { page: "market"; id: number };

/** #/q/15 is a question, #/markets the list of them, #/docs the docs, #/new-york or #/london that city's next question, anything else the next
 * question of all. */
function parse(hash: string): Route {
  if (/^#\/docs\b/.test(hash)) return { page: "docs" };
  if (/^#\/markets\b/.test(hash)) return { page: "markets" };
  const m = hash.match(/^#\/q\/(\d+)/);
  if (m) return { page: "market", id: Number(m[1]) };
  const city = cityBySlug(hash.replace(/^#\/?/, "").split(/[/?]/)[0] ?? "");
  return city ? { page: "city", city } : { page: "home" };
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function App() {
  const route = useRoute();
  return (
    <>
      <Header page={route.page === "docs" ? "docs" : route.page === "markets" ? "markets" : "trade"} />
      <main className="page">
        {route.page === "market" ? (
          <MarketPage key={route.id} id={route.id} />
        ) : route.page === "docs" ? (
          <Docs />
        ) : route.page === "markets" ? (
          <Markets />
        ) : (
          <Lobby key={route.page === "city" ? route.city.slug : "all"} city={route.page === "city" ? route.city : null} />
        )}
      </main>
    </>
  );
}

/** The market a visitor lands on, as a trading site opens on its main market: the live question that closes soonest
 * (in `city`, if one is named), else the latest one. The Markets page lists the others. */
function Lobby({ city }: { city: City | null }) {
  const questions = useQuestions();
  const now = useNow(60_000);
  const all = (questions.data ?? []).filter((q) => q.opened && (!city || cityOfTitle(q.title)?.slug === city.slug));
  const live = all.filter((q) => phaseOf(q, now) === "trading").sort((a, b) => a.closeTime - b.closeTime);
  const pick = live[0] ?? [...all].sort((a, b) => b.closeTime - a.closeTime)[0];
  if (questions.isPending) return <div className="card skeleton" style={{ height: 420 }} />;
  if (!pick) return <div className="card empty">{questions.isError ? "Could not reach Solana devnet. It will retry on its own." : "No questions yet."}</div>;
  return <MarketPage key={pick.id} id={pick.id} />;
}
