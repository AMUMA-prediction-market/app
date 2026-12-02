/** Every read the UI makes, as React Query hooks: cached, deduplicated, and refreshed while the page is open. */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { REFRESH_MS } from "../config";
import { allQuestions, getQuestion, holdings, isTrusted, phaseOf, type Question } from "../chain/aimm";
import { solBalance } from "../chain/rpc";
import { tokenBalance, tokenMeta } from "../chain/token";
import { loadHistory } from "../lib/history";
import { splitTitle } from "../lib/format";
import { polymarketHistory, polymarketPrices, slugFor } from "../lib/polymarket";

/** The demo's questions, newest first: those paid in the configured collateral and resolved by a trusted account
 * (isTrusted). Anyone can open a question with the program, and the others are never listed. A question that cannot be
 * read is left out rather than failing the list; only when none can be read does the list fail. */
export function useQuestions(live = true) {
  return useQuery({
    queryKey: ["questions"],
    queryFn: async () => (await allQuestions()).filter((q) => isTrusted(q)).reverse(),
    refetchInterval: live ? 60_000 : false,
    staleTime: live ? 2_000 : Infinity,
  });
}

export function useQuestion(id: number) {
  return useQuery({ queryKey: ["question", id], queryFn: () => getQuestion(id), refetchInterval: REFRESH_MS });
}

export function useTokenMeta(token: string | undefined) {
  return useQuery({ queryKey: ["meta", token], queryFn: () => tokenMeta(token!), enabled: !!token, staleTime: Infinity });
}

export function useAccount(token: string | undefined, accountId: string | null) {
  return useQuery({
    queryKey: ["account", token, accountId],
    queryFn: async () => {
      const [balance, sol] = await Promise.all([tokenBalance(token!, accountId!), solBalance(accountId!)]);
      return { balance, sol };
    },
    enabled: !!token && !!accountId,
    refetchInterval: REFRESH_MS * 2,
  });
}

export function useHoldings(q: Question | undefined, accountId: string | null) {
  return useQuery({
    queryKey: ["holdings", q?.id, accountId],
    queryFn: () => holdings(q!, accountId!),
    enabled: !!q && !!accountId,
    refetchInterval: REFRESH_MS,
  });
}

export function usePolymarket(q: Question | undefined) {
  const slug = q ? slugFor(q.title, q.closeTime) : null;
  const live = q ? phaseOf(q) === "trading" : false;
  return useQuery({
    queryKey: ["polymarket", slug],
    queryFn: ({ signal }) => polymarketPrices(slug!, q!.answers, signal),
    enabled: !!slug && live,
    refetchInterval: 30_000,
    retry: 1,
  });
}

export function useHistory(q: Question | undefined) {
  const live = q ? phaseOf(q) === "trading" : false;
  return useQuery({
    queryKey: ["history", q?.id],
    // the signal stops the reads when the page is left, so the next market's chart does not wait behind them
    queryFn: ({ signal }) => loadHistory(q!, signal),
    enabled: !!q && q.opened,
    // a settled question's past never changes; a live one gains a point now and then. After a failure both try again
    // on a timer, as the page promises
    staleTime: live ? 120_000 : Infinity,
    refetchInterval: (query) => (live || query.state.status === "error" ? 120_000 : false),
    // a failure is most likely the node's rate limit: try again in a minute rather than at once
    retry: 2,
    retryDelay: 60_000,
  });
}

/** The time now, refreshed every `ms`, for countdowns and the trading phase. */
export function useNow(ms = 1_000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Polymarket's price history for one answer over the chart's time span. Replays ran on chain long after the real
 * trading, so their times do not line up with Polymarket's and they get none. */
export function usePolymarketHistory(q: Question | undefined, answer: number, from: number | undefined, to: number | undefined) {
  const slug = q && !splitTitle(q.title).replay ? slugFor(q.title, q.closeTime) : null;
  const label = q?.answers[answer];
  return useQuery({
    queryKey: ["polymarketHistory", slug, label, from && Math.floor(from / 600_000), to && Math.floor(to / 120_000)],
    queryFn: ({ signal }) => polymarketHistory(slug!, label!, from!, to!, signal),
    enabled: !!slug && !!label && !!from && !!to,
    staleTime: 120_000,
    retry: 1,
  });
}
