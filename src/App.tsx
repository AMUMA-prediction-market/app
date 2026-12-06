import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { Docs } from "./components/Docs";
import { Markets } from "./components/Markets";
import { MarketPage } from "./components/MarketPage";
import { cityBySlug } from "./lib/format";

type Route = { page: "home"; city: string | null } | { page: "docs" } | { page: "market"; id: number };

/** #/q/15 is a question's page, #/docs the docs, anything else the markets; #/new-york or #/london the markets of that
 * city. */
function parse(hash: string): Route {
  if (/^#\/docs\b/.test(hash)) return { page: "docs" };
  const m = hash.match(/^#\/q\/(\d+)/);
  if (m) return { page: "market", id: Number(m[1]) };
  const city = cityBySlug(hash.replace(/^#\/?/, "").split(/[/?]/)[0] ?? "");
  return { page: "home", city: city?.slug ?? null };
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
      <Header page={route.page === "docs" ? "docs" : "markets"} />
      <main className="page">
        {route.page === "market" ? (
          <MarketPage key={route.id} id={route.id} />
        ) : route.page === "docs" ? (
          <Docs />
        ) : (
          <Markets key={route.city ?? "all"} city={route.city} />
        )}
      </main>
    </>
  );
}
