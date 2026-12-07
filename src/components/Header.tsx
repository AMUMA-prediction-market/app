import { useEffect, useRef, useState } from "react";
import { CLUSTER, COLLATERAL, explorerAccount } from "../config";
import { useAccount, useTokenMeta } from "../hooks/data";
import { useFaucet } from "../hooks/useFaucet";
import { formatUnits } from "../lib/units";
import { shortAccount } from "../lib/format";
import { useWallet } from "../chain/wallet";

/** The brand and the tabs, the network, and the connected wallet with its test-dollar balance and faucet. */
export function Header({ page }: { page: "markets" | "docs" }) {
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
        <a className="brand" href="#/" aria-label="AMUMA home">
          <img className="brand-logo" src={`${import.meta.env.BASE_URL}logo.png`} alt="AMUMA" width={120} height={30} />
        </a>
        <nav className="nav-tabs">
          <a href="#/" className={page === "markets" ? "on" : undefined}>
            Markets
          </a>
          <a href="#/docs" className={page === "docs" ? "on" : undefined}>
            Docs
          </a>
        </nav>
        <span className="spacer" />
        <span className="pill net-pill">
          <span className="dot-live" />
          Solana {CLUSTER === "devnet" ? "devnet" : "mainnet"}
        </span>
        {wallet.accountId ? (
          <>
            {account.data && meta.data && (
              <span className="small num muted brand-sub" title="Your test dollars">
                {formatUnits(account.data.balance, meta.data.decimals)} {meta.data.symbol}
              </span>
            )}
            <div className="menu acct" ref={menu}>
              <button className="btn chip" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                <span className="dot-live" />
                {shortAccount(wallet.accountId)} ▾
              </button>
              <span className="acct-who">
                {wallet.walletName ?? "Wallet"} · {CLUSTER === "devnet" ? "devnet" : "mainnet"}
              </span>
              {open && (
                <div className="menu-pop card">
                  {account.data && meta.data && (
                    <span className="menu-balance num">
                      {formatUnits(account.data.balance, meta.data.decimals)} {meta.data.symbol}
                    </span>
                  )}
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
            <span className="wide-only">Connect wallet</span>
            <span className="narrow-only">Connect</span>
          </button>
        )}
      </div>
    </header>
  );
}
