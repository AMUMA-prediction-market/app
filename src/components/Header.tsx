import { useEffect, useRef, useState } from "react";
import { CLUSTER, COLLATERAL, explorerAccount, WHITEPAPER_URL } from "../config";
import { useAccount, useTokenMeta } from "../hooks/data";
import { useFaucet } from "../hooks/useFaucet";
import { formatUnits } from "../lib/units";
import { shortAccount } from "../lib/format";
import { useWallet } from "../chain/wallet";

/** The brand, and the signed-in account's balance in the demo's collateral (COLLATERAL), with its faucet. */
export function Header() {
  const wallet = useWallet();
  const meta = useTokenMeta(COLLATERAL);
  const account = useAccount(COLLATERAL, wallet.accountId);
  const faucet = useFaucet(wallet.accountId);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="#/">
          <span className="brand-mark" aria-hidden>
            <svg width="16" height="16" viewBox="0 0 32 32">
              <path d="M5 25h22M9.5 19l6.5-11 6.5 11" stroke="white" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          AMUMA
        </a>
        <span className="pill net-pill">Solana {CLUSTER === "devnet" ? "devnet" : "mainnet"}</span>
        <span className="spacer" />
        <a className="small nav-link" href={WHITEPAPER_URL} target="_blank" rel="noreferrer">
          Docs
        </a>
        {wallet.accountId ? (
          <>
            {account.data && meta.data && (
              <span className="small num muted brand-sub" title="Your test dollars">
                {formatUnits(account.data.balance, meta.data.decimals)} {meta.data.symbol}
              </span>
            )}
            <div className="menu" ref={menu}>
              <button className="btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                {shortAccount(wallet.accountId)}
              </button>
              {open && (
                <div className="menu-pop card">
                  {faucet.available && (
                    <button onClick={() => (setOpen(false), void faucet.run())} disabled={!faucet.ready}>
                      Get 1,000 test {meta.data?.symbol ?? "dollars"}
                    </button>
                  )}
                  <a href={explorerAccount(wallet.accountId)} target="_blank" rel="noreferrer">
                    View account on Solana Explorer
                  </a>
                  <button onClick={() => (setOpen(false), void wallet.signOut())}>Sign out</button>
                </div>
              )}
            </div>
          </>
        ) : wallet.failed ? (
          <button className="btn primary" onClick={() => window.location.reload()}>
            Reload to connect wallet
          </button>
        ) : (
          <button className="btn primary" onClick={wallet.signIn} disabled={!wallet.ready}>
            Connect wallet
          </button>
        )}
      </div>
    </header>
  );
}
