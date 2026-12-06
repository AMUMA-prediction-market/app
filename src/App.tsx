import { useEffect, useState } from "react";
import { Header } from "./components/Header";
import { CityPage } from "./components/CityPage";
import { Docs } from "./components/Docs";
import { Home } from "./components/Home";
import { MarketPage } from "./components/MarketPage";
import { cityBySlug, type City } from "./lib/format";

type Route = { page: "home" } | { page: "docs" } | { page: "city"; city: City } | { page: "market"; id: number };

/** #/q/15 is a question, #/docs the docs, #/new-york or #/london a city, anything else the city picker. */
function parse(hash: string): Route {
  if (/^#\/docs\b/.test(hash)) return { page: "docs" };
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
      <Header page={route.page === "docs" ? "docs" : "markets"} />
      <main className="page">
        {route.page === "market" ? (
          <MarketPage key={route.id} id={route.id} />
        ) : route.page === "city" ? (
          <CityPage key={route.city.slug} city={route.city} />
        ) : route.page === "docs" ? (
          <Docs />
        ) : (
          <Home />
        )}
      </main>
    </>
  );
}
