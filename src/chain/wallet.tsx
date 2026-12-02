/** The wallet: any Solana wallet the browser has (Phantom, Solflare, Backpack and the rest find the page themselves
 * through the Wallet Standard). Every transaction is signed in the wallet; the page keeps no key. */
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider as AdapterProvider, useConnection, useWallet as useAdapter } from "@solana/wallet-adapter-react";
import { WalletModalProvider, useWalletModal } from "@solana/wallet-adapter-react-ui";
import "@solana/wallet-adapter-react-ui/styles.css";
import { ComputeBudgetProgram, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CLUSTER, RPC_URL } from "../config";
import type { Tx } from "./aimm";

/** What a sent transaction did: its signature and its logs, or why it failed. */
export interface Outcome {
  signature: string;
  logs: string[];
  failed: boolean;
}

interface WalletState {
  ready: boolean;
  failed: boolean;
  /** A request sent through `send` is still open in the wallet. */
  busy: boolean;
  /** The connected wallet's address, base58. */
  accountId: string | null;
  signIn(): void;
  signOut(): Promise<void>;
  /** Signs and sends the transactions in order, each confirmed before the next. Refuses while another request is open. */
  send(txs: Tx[]): Promise<Outcome[]>;
}

const WalletContext = createContext<WalletState | null>(null);

function Inner({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const adapter = useAdapter();
  const modal = useWalletModal();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const accountId = adapter.publicKey?.toBase58() ?? null;

  const signIn = useCallback(() => modal.setVisible(true), [modal]);
  const signOut = useCallback(() => adapter.disconnect(), [adapter]);

  const send = useCallback(
    async (txs: Tx[]) => {
      const owner = adapter.publicKey;
      if (!owner || !adapter.signTransaction) throw new Error("Connect a wallet first");
      if (busyRef.current) throw new Error("Another wallet request is still open");
      busyRef.current = true;
      setBusy(true);
      try {
        const out: Outcome[] = [];
        for (const tx of txs) {
          const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
          const msg = new TransactionMessage({
            payerKey: owner,
            recentBlockhash: blockhash,
            // the curve's exp and ln over many answers take more than the default compute budget
            instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }), ...tx.build(owner)],
          }).compileToV0Message();
          const signed = await adapter.signTransaction(new VersionedTransaction(msg));
          // a simulation first, so a refused trade shows the program's reason and costs no fee
          const sim = await connection.simulateTransaction(signed, { sigVerify: false });
          if (sim.value.err) {
            out.push({ signature: "", logs: sim.value.logs ?? [], failed: true });
            break;
          }
          const signature = await connection.sendRawTransaction(signed.serialize(), { skipPreflight: true });
          const conf = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
          const got = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
          const failed = !!conf.value.err || !!got?.meta?.err;
          out.push({ signature, logs: got?.meta?.logMessages ?? [], failed });
          if (failed) break;
        }
        return out;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [adapter, connection],
  );

  const value = useMemo(
    () => ({ ready: true, failed: false, busy, accountId, signIn, signOut, send }),
    [busy, accountId, signIn, signOut, send],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const network = CLUSTER === "devnet" ? WalletAdapterNetwork.Devnet : WalletAdapterNetwork.Mainnet;
  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      {/* no adapters listed: wallets announce themselves through the Wallet Standard */}
      <AdapterProvider wallets={[]} autoConnect localStorageKey={`amuma-wallet-${network}`}>
        <WalletModalProvider>
          <Inner>{children}</Inner>
        </WalletModalProvider>
      </AdapterProvider>
    </ConnectionProvider>
  );
}

export function useWallet(): WalletState {
  const w = useContext(WalletContext);
  if (!w) throw new Error("useWallet outside WalletProvider");
  return w;
}
