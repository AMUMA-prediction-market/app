/** Sends transactions through the wallet and reports what happened, read from AIMM's own events in the logs. */
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useToast } from "../components/Toasts";
import { explorerTx } from "../config";
import { aimmEvents, errorText, type AimmEvent, type Tx } from "../chain/aimm";
import { useWallet } from "../chain/wallet";

/** What a wallet threw, as text for a person, or null when the person cancelled it themselves. */
export function walletErrorText(e: unknown): string | null {
  const err = e as { message?: unknown; name?: unknown } | null;
  const text = typeof e === "string" ? e : typeof err?.message === "string" ? err.message : String(e);
  if (err?.name === "WalletSignTransactionError" && /reject|cancel|declin|closed/i.test(text)) return null;
  if (/User rejected|rejected the request|cancelled|canceled/i.test(text)) return null;
  const logs = (e as { logs?: unknown })?.logs;
  return (Array.isArray(logs) ? errorText(logs as string[]) : null) ?? (text || "The wallet did not send the transaction");
}

export function useTransaction() {
  const wallet = useWallet();
  const toast = useToast();
  const client = useQueryClient();
  const [pending, setPending] = useState(false);

  const run = useCallback(
    /** `expect` is the AIMM event that means it worked; `done` is the toast text built from it. */
    async (txs: Tx[], expect: string | null, done: (ev: AimmEvent | undefined) => string): Promise<boolean> => {
      setPending(true);
      try {
        const outcomes = await wallet.send(txs);
        const last = outcomes[outcomes.length - 1];
        if (!last) return false;
        const href = last.signature ? explorerTx(last.signature) : undefined;
        if (last.failed) {
          toast({ kind: "error", text: errorText(last.logs) ?? "The transaction failed; nothing was spent but the fee.", href, linkText: "Details" });
          return false;
        }
        const ev = expect ? aimmEvents(last.logs).find((e) => e.event === expect) : undefined;
        toast({ text: done(ev), href, linkText: "View transaction" });
        return true;
      } catch (e) {
        const text = walletErrorText(e);
        if (text) toast({ kind: "error", text });
        return false;
      } finally {
        setPending(false);
        void client.invalidateQueries();
      }
    },
    [wallet, toast, client],
  );

  return { run, pending };
}
