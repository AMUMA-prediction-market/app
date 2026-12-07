import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useToast } from "../components/Toasts";
import { explorerTx, FAUCET_URL } from "../config";

/** What an account needs in SOL to trade: the fees and the rent of a position, which comes back at redemption. */
export const SOL_NEEDED = 10_000_000n; // 0.01 SOL

/** Asks the site's faucet for 1,000 test dollars, and a little SOL for fees if the account has almost none. */
export function useFaucet(accountId: string | null) {
  const toast = useToast();
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const run = async () => {
    if (!accountId || !FAUCET_URL) return;
    setPending(true);
    try {
      const res = await fetch(FAUCET_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: accountId }) });
      const body = (await res.json()) as { tx?: string; error?: string; text?: string };
      if (!res.ok || !body.tx) toast({ kind: "error", text: body.error ?? "The faucet did not answer" });
      else toast({ text: body.text ?? "1,000 test dollars are on their way.", href: explorerTx(body.tx), linkText: "View transaction" });
    } catch {
      toast({ kind: "error", text: "The faucet could not be reached" });
    } finally {
      setPending(false);
      void client.invalidateQueries();
    }
  };
  return { available: !!FAUCET_URL, ready: !!accountId && !!FAUCET_URL && !pending, run, pending };
}
