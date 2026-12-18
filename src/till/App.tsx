import { useCallback, useEffect, useMemo, useState } from "react";
import type { Line, Option, Product, Sale } from "./types";
import { signOutTill, useProducts, useUser } from "./firebase";
import { SignIn } from "./SignIn";
import { Products } from "./Products";
import { SalesList } from "./SalesList";
import { money } from "./money";
import { addEach, addWeight, applyDiscounts, basketTotal, changeQty, removeLine, summarise } from "./basket";
import { deviceId, isMine, isToday, useDiscounts, useHeld, useSales, useSync, useTill } from "./storage";
import { newReference, usePayments } from "./payments";
import { Back, WifiOff } from "./Icons";
import { Sell } from "./Sell";
import { OptionDialog } from "./OptionDialog";
import { Card, Cash, Done } from "./Checkout";
import { saleNo, usedElsewhereToday } from "./till";
import { TillDialog } from "./TillDialog";
import { Reports } from "./Reports";
import { Discounts } from "./Discounts";

type Screen =
  | { name: "sell" }
  | { name: "cash" }
  | { name: "card"; saleId: string }
  | { name: "done"; saleId: string }
  | { name: "reports" }
  | { name: "products" }
  | { name: "discounts" }
  | { name: "sales" };

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

// Keep the iPad screen on while the till is open, where the browser allows it.
function useWakeLock() {
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<unknown> } };
    if (!nav.wakeLock) return;
    const request = () => document.visibilityState === "visible" && nav.wakeLock!.request("screen").catch(() => {});
    request();
    document.addEventListener("visibilitychange", request);
    return () => document.removeEventListener("visibilitychange", request);
  }, []);
}

export default function App() {
  const user = useUser();
  const { sales, upsert, replace, get, all, nextNumber } = useSales(user);
  const pay = usePayments({ upsert, get, all });
  const online = useOnline();
  const sync = useSync();
  useWakeLock();
  const { products: allProducts } = useProducts(user);
  const products = useMemo(() => allProducts.filter((p) => !p.hidden && p.options.length), [allProducts]);

  const [lines, setLines] = useState<Line[]>([]);
  const [discounts, setDiscounts] = useDiscounts();
  // What is charged: the basket with any discounts that are on.
  const priced = useMemo(() => applyDiscounts(lines, discounts), [lines, discounts]);
  const [screen, setScreen] = useState<Screen>({ name: "sell" });
  const [picking, setPicking] = useState<Product | null>(null);

  const [till, setTill] = useTill();
  const [tillOpen, setTillOpen] = useState(false);
  const tillClash = useMemo(() => till !== null && usedElsewhereToday(sales, till), [sales, till]);

  const total = basketTotal(priced);
  const [held, setHeld] = useHeld();
  const hold = () => {
    if (!lines.length) return;
    setHeld([...held, { id: crypto.randomUUID(), lines, at: new Date().toISOString() }]);
    setLines([]);
  };
  // Resuming swaps: whatever is in the basket now goes on hold in its place.
  const resume = (id: string) => {
    const h = held.find((x) => x.id === id);
    if (!h) return;
    const rest = held.filter((x) => x.id !== id);
    setHeld(lines.length ? [...rest, { id: crypto.randomUUID(), lines, at: new Date().toISOString() }] : rest);
    setLines(h.lines);
  };
  const today = useMemo(() => summarise(sales.filter((s) => isToday(s.createdAt))), [sales]);
  const canCard = online && pay.status === "ready";
  const cardLabel = !online
    ? "Card paused"
    : pay.status === "ready"
      ? "Card"
      : pay.status === "checking"
        ? "Card…"
        : pay.status === "setup"
          ? "Pair terminal first"
          : "Card unavailable";

  // Card sales moved off screen while being checked, whose outcome still needs to be seen.
  const settled = sales.filter((s) => isMine(s) && s.setAside && !s.acknowledged && (s.status === "complete" || s.status === "card_failed" || s.status === "not_charged"));
  const checking = sales.filter((s) => isMine(s) && s.setAside && (s.status === "card_unknown" || s.status === "card_pending")).length;

  const tap = (p: Product) => {
    // One way to sell it, sold by count: straight into the basket.
    if (p.options.length === 1 && p.options[0].unit === "each") setLines((l) => addEach(l, p, p.options[0], 1));
    else setPicking(p);
  };

  const startCard = () => {
    if (till === null) return setTillOpen(true);
    const id = crypto.randomUUID();
    const sale: Sale = {
      id,
      number: nextNumber(till),
      createdAt: new Date().toISOString(),
      lines: priced,
      total,
      method: "card",
      status: "card_pending",
      device: deviceId,
      till,
      card: { reference: newReference() },
    };
    upsert(id, {}, sale); // saved before Zeller is asked, so a crash can be recovered
    setScreen({ name: "card", saleId: id });
    pay.charge(id);
  };

  const finishCash = (tendered: number) => {
    if (till === null) return setTillOpen(true);
    const id = crypto.randomUUID();
    upsert(id, {}, {
      id,
      number: nextNumber(till),
      createdAt: new Date().toISOString(),
      lines: priced,
      total,
      method: "cash",
      status: "complete",
      device: deviceId,
      till,
      cash: { tendered, change: tendered - total },
    });
    setLines([]);
    setScreen({ name: "done", saleId: id });
  };

  const toSell = useCallback(() => setScreen({ name: "sell" }), []);

  // Approved card sale on screen: clear the basket and show the result.
  const cardSale = screen.name === "card" ? sales.find((s) => s.id === screen.saleId) : undefined;
  useEffect(() => {
    if (cardSale?.status === "complete") {
      setLines([]);
      setScreen({ name: "done", saleId: cardSale.id });
    }
  }, [cardSale?.status, cardSale?.id]);

  const setAside = (s: Sale) => {
    upsert(s.id, { setAside: true });
    setLines([]);
    setScreen({ name: "sell" });
  };

  const header =
    screen.name === "sell" ? (
      <header className="topbar">
        <h1>Roseberry Till</h1>
        <button className={`btn-light${till === null ? " solid" : ""}`} onClick={() => setTillOpen(true)}>
          <span className="chip">
            {tillClash && <span className="dot bad" />}
            {till === null ? "Which till is this?" : tillClash ? `Till ${till} · also on another iPad` : `Till ${till}`}
          </span>
        </button>
        {sync.error ? (
          <button className="btn-light" onClick={() => alert(sync.error)}>
            <span className="chip"><span className="dot bad" />Sync problem</span>
          </button>
        ) : sync.waiting > 0 ? (
          <span className="chip"><span className="dot warn" />{sync.waiting} sale{sync.waiting === 1 ? "" : "s"} not synced yet</span>
        ) : null}
        {checking > 0 && (
          <span className="chip">
            <span className="dot warn" />
            Checking {checking} card payment{checking === 1 ? "" : "s"}
          </span>
        )}
        {pay.status === "ready" && (
          <span className="chip">
            <span className="dot" />
            Terminal ready
          </span>
        )}
        {pay.status === "checking" && (
          <span className="chip">
            <span className="dot warn" />
            Checking terminal…
          </span>
        )}
        {pay.status === "setup" && (
          <button className="btn-light solid" disabled={pay.busy} onClick={pay.pair}>
            Pair terminal
          </button>
        )}
        {pay.status === "error" && (
          <button className="btn-light" disabled={pay.busy} onClick={pay.checkTerminal}>
            <span className="chip">
              <span className="dot bad" />
              Terminal problem · retry
            </span>
          </button>
        )}
        <span className="chip">{online ? "Online" : <strong style={{ color: "#FBBF24" }}>Offline</strong>}</span>
        <button className="btn-light" onClick={() => setScreen({ name: "sales" })}>
          Sales
        </button>
        <button className="btn-light" onClick={() => setScreen({ name: "products" })}>
          Products
        </button>
        <button className="btn-light" onClick={() => setScreen({ name: "discounts" })}>
          Discounts{discounts.some((d) => d.on) ? ` � ${discounts.filter((d) => d.on).length} on` : ""}
        </button>
        <button className="btn-light" onClick={() => setScreen({ name: "reports" })}>
          Today {money(today.gross)} · {today.count} sale{today.count === 1 ? "" : "s"}
        </button>
      </header>
    ) : (
      <header className="topbar">
        {(screen.name === "cash" || screen.name === "reports" || screen.name === "products" || screen.name === "discounts" || screen.name === "sales") && (
          <button className="btn-back" onClick={toSell}>
            <Back /> {screen.name === "cash" ? "Back to basket" : "Back to till"}
          </button>
        )}
        <h1>
          {screen.name === "cash" && "Cash payment"}
          {screen.name === "card" && "Card payment"}
          {screen.name === "done" && `Sale ${get(screen.saleId) ? saleNo(get(screen.saleId)!) : ""}`}
          {screen.name === "reports" && "Report"}
          {screen.name === "products" && "Products"}
          {screen.name === "discounts" && "Discounts"}
          {screen.name === "sales" && "Sales"}
        </h1>
        {screen.name === "products" && (
          <button
            className="btn-light"
            onClick={() => confirm("Sign out of the till on this device? You'll need the password to sign back in.") && signOutTill()}
          >
            Sign out
          </button>
        )}
      </header>
    );

  if (user === undefined) return <div className="app" />;
  if (user === null) {
    return (
      <div className="app">
        <SignIn />
      </div>
    );
  }

  return (
    <div className="app">
      {header}

      {screen.name === "sell" && (
        <>
          {!online && (
            <div className="banner offline" role="status">
              <WifiOff size={28} />
              <span className="grow">
                <strong>No internet.</strong> Cash sales still work and are saved on this iPad. Card is paused until the connection is back.
              </span>
            </div>
          )}
          {pay.status === "error" && online && (
            <div className="banner offline" role="status">
              <span className="grow">Can't reach the terminal: {pay.statusText}</span>
            </div>
          )}
          {settled.map((s) =>
            s.status === "complete" ? (
              <div key={s.id} className="banner good" role="status">
                <span className="grow">
                  <strong>Sale {saleNo(s)} · {money(s.total)}:</strong> the card payment went through.
                </span>
                <button onClick={() => upsert(s.id, { acknowledged: true })}>OK</button>
              </div>
            ) : (
              <div key={s.id} className="banner alert" role="alert">
                <span className="grow">
                  <strong>Sale {saleNo(s)} · {money(s.total)}:</strong> the card payment did NOT go through.
                </span>
                <button
                  onClick={() => {
                    setLines(s.lines);
                    upsert(s.id, { acknowledged: true });
                  }}
                >
                  Put items back in basket
                </button>
                <button onClick={() => upsert(s.id, { acknowledged: true })}>Dismiss</button>
              </div>
            )
          )}
          <Sell
            products={products}
            lines={priced}
            canCard={canCard}
            cardLabel={cardLabel}
            onTap={tap}
            onQty={(key, qty) => setLines((l) => changeQty(l, key, qty))}
            onRemove={(key) => setLines((l) => removeLine(l, key))}
            onClear={() => setLines([])}
            onCard={startCard}
            onCash={() => (till === null ? setTillOpen(true) : setScreen({ name: "cash" }))}
            held={held}
            onHold={hold}
            onResume={resume}
            onDropHeld={(id) => setHeld(held.filter((x) => x.id !== id))}
          />
        </>
      )}

      {screen.name === "cash" && <Cash total={total} onDone={finishCash} />}

      {screen.name === "card" && cardSale && (
        <Card
          sale={cardSale}
          step={pay.step}
          onCancel={pay.cancel}
          onCheckNow={() => pay.recover(cardSale.id)}
          onSetAside={() => setAside(cardSale)}
          onRetry={startCard}
          onCash={() => setScreen({ name: "cash" })}
          onBack={toSell}
        />
      )}

      {screen.name === "done" && get(screen.saleId) && <Done sale={get(screen.saleId)!} onNext={toSell} />}

      {screen.name === "reports" && <Reports sales={sales} onReplace={replace} />}

      {screen.name === "products" && <Products products={allProducts} />}

      {screen.name === "discounts" && <Discounts products={allProducts} discounts={discounts} onSave={setDiscounts} />}

      {screen.name === "sales" && <SalesList sales={sales} />}

      {tillOpen && (
        <TillDialog
          till={till}
          sales={sales}
          terminal={pay.status}
          terminalText={pay.statusText}
          busy={pay.busy}
          online={online}
          unsettled={sales.filter((s) => isMine(s) && (s.status === "card_pending" || s.status === "card_unknown")).length}
          onPick={setTill}
          onChangeTerminal={() => {
            if (pay.status === "setup") {
              setTillOpen(false);
              pay.pair();
            } else if (confirm("Pair this iPad with a different terminal? You'll sign in to Zeller again. If you cancel part way, the current terminal stays paired.")) {
              setTillOpen(false);
              pay.changeTerminal();
            }
          }}
          onClose={() => setTillOpen(false)}
        />
      )}

      {picking && (
        <OptionDialog
          product={picking}
          onClose={() => setPicking(null)}
          onAddEach={(o: Option, qty: number) => {
            setLines((l) => addEach(l, picking, o, qty));
            setPicking(null);
          }}
          onAddWeight={(o: Option, grams: number) => {
            setLines((l) => addWeight(l, picking, o, grams));
            setPicking(null);
          }}
        />
      )}
    </div>
  );
}
