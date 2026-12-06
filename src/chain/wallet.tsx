/** The wallet: Phantom or Solflare, the two Solana wallets the site offers. Both announce themselves to the page through
 * the Wallet Standard; other wallets that do (MetaMask among them) are not offered. Every transaction is signed in the
 * wallet; the page keeps no key. */
import { WalletAdapterNetwork, WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider as AdapterProvider, useConnection, useWallet as useAdapter } from "@solana/wallet-adapter-react";
import { ComputeBudgetProgram, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CLUSTER, RPC_URL, WS_URL } from "../config";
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
  /** The connected wallet's name: Phantom or Solflare. */
  walletName: string | null;
  signIn(): void;
  signOut(): Promise<void>;
  /** Signs and sends the transactions in order, each confirmed before the next. Refuses while another request is open. */
  send(txs: Tx[]): Promise<Outcome[]>;
}

const WalletContext = createContext<WalletState | null>(null);

function Inner({ children }: { children: ReactNode }) {
  const { connection } = useConnection();
  const adapter = useAdapter();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const accountId = adapter.publicKey?.toBase58() ?? null;

  const signIn = useCallback(() => setPicking(true), []);
  const signOut = useCallback(() => adapter.disconnect(), [adapter]);

  // a wallet picked in the list connects at once; a wallet of another kind that was remembered from before is dropped
  const { wallet, connected, connecting, connect, select, disconnect } = adapter;
  useEffect(() => {
    if (!wallet) return;
    if (!WALLETS.some((w) => w.name === wallet.adapter.name)) {
      void disconnect();
      select(null);
      return;
    }
    if (!connected && !connecting && wallet.readyState === WalletReadyState.Installed) connect().catch(() => select(null));
  }, [wallet, connected, connecting, connect, select, disconnect]);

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
    () => ({ ready: true, failed: false, busy, accountId, walletName: wallet?.adapter.name ?? null, signIn, signOut, send }),
    [busy, accountId, wallet, signIn, signOut, send],
  );
  return (
    <WalletContext.Provider value={value}>
      {children}
      {picking && (
        <Picker
          onPick={(name) => {
            setPicking(false);
            select(name);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </WalletContext.Provider>
  );
}

/** The wallets the site offers, and where to get each. */
const WALLETS = [
  { name: "Phantom" as WalletName, download: "https://phantom.com/download" },
  { name: "Solflare" as WalletName, download: "https://solflare.com/download" },
];

/** Phantom and Solflare: connect to the one that is installed, or get it. */
function Picker({ onPick, onClose }: { onPick: (name: WalletName) => void; onClose: () => void }) {
  const { wallets } = useAdapter();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="picker-back" onClick={onClose}>
      <div className="card picker" role="dialog" aria-label="Connect a wallet" onClick={(e) => e.stopPropagation()}>
        <div className="picker-head">
          <strong>Connect a wallet</strong>
          <button className="picker-x" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {WALLETS.map(({ name, download }) => {
          const w = wallets.find((x) => x.adapter.name === name);
          const installed = w?.readyState === WalletReadyState.Installed;
          return installed ? (
            <button key={name} className="picker-row" onClick={() => onPick(name)}>
              {w.adapter.icon && <img src={w.adapter.icon} alt="" width={28} height={28} />}
              <span>{name}</span>
              <span className="small muted">Detected</span>
            </button>
          ) : (
            <a key={name} className="picker-row" href={download} target="_blank" rel="noreferrer">
              <span className="picker-blank" />
              <span>{name}</span>
              <span className="small muted">Install ↗</span>
            </a>
          );
        })}
        <p className="small faint">Set the wallet to Solana devnet. Trading uses test dollars from the site's faucet.</p>
      </div>
    </div>
  );
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const network = CLUSTER === "devnet" ? WalletAdapterNetwork.Devnet : WalletAdapterNetwork.Mainnet;
  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed", wsEndpoint: WS_URL }}>
      {/* no adapters listed: Phantom and Solflare announce themselves through the Wallet Standard */}
      <AdapterProvider wallets={[]} autoConnect localStorageKey={`amuma-wallet-${network}`}>
        <Inner>{children}</Inner>
      </AdapterProvider>
    </ConnectionProvider>
  );
}

export function useWallet(): WalletState {
  const w = useContext(WalletContext);
  if (!w) throw new Error("useWallet outside WalletProvider");
  return w;
}
