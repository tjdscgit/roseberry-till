import { useMemo, useState } from "react";
import type { Discount, Product } from "./types";
import { optionPrice, price } from "./money";
import { Close } from "./Icons";

interface Props {
  products: Product[];
  discounts: Discount[];
  onSave: (list: Discount[]) => void;
}

// Price breaks like "Tomatoes, 2 kg or more, $8/kg". Each can be switched on and off.
export function Discounts({ products, discounts, onSave }: Props) {
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const sorted = useMemo(() => [...products].sort((a, b) => a.name.localeCompare(b.name)), [products]);

  const [productId, setProductId] = useState("");
  const [optionId, setOptionId] = useState("");
  const [min, setMin] = useState("");
  const [cost, setCost] = useState("");

  const product = byId.get(productId);
  const option = product?.options.find((o) => o.id === optionId);
  const isKg = option?.unit === "kg";
  const minN = Number(min);
  const priceC = Math.round(Number(cost) * 100);
  const problem = !product
    ? "Pick a product"
    : !option
      ? "Pick how it's sold"
      : !(minN > 0)
        ? isKg ? "Enter the weight" : "Enter how many"
        : !(priceC > 0)
          ? "Enter the discount price"
          : priceC >= option.price
            ? `Price must be under the normal ${optionPrice(option)}`
            : "";

  const pickProduct = (id: string) => {
    setProductId(id);
    const p = byId.get(id);
    setOptionId(p?.options.length === 1 ? p.options[0].id : "");
  };

  const add = () => {
    if (problem || !option) return;
    onSave([
      ...discounts,
      { id: crypto.randomUUID(), productId, optionId, min: isKg ? Math.round(minN * 1000) : Math.round(minN), price: priceC, on: true },
    ]);
    setMin("");
    setCost("");
  };

  const toggle = (id: string) => onSave(discounts.map((d) => (d.id === id ? { ...d, on: !d.on } : d)));
  const remove = (d: Discount, what: string) => confirm(`Delete the discount "${what}"?`) && onSave(discounts.filter((x) => x.id !== d.id));

  return (
    <div className="discounts">
      <section className="disc-new">
        <h2>New discount</h2>
        <label className="fld">
          Product
          <select value={productId} onChange={(e) => pickProduct(e.target.value)}>
            <option value="">Choose…</option>
            {sorted.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        {product && product.options.length > 1 && (
          <label className="fld">
            Sold as
            <select value={optionId} onChange={(e) => setOptionId(e.target.value)}>
              <option value="">Choose…</option>
              {product.options.map((o) => (
                <option key={o.id} value={o.id}>{o.label} · {optionPrice(o)}</option>
              ))}
            </select>
          </label>
        )}
        {option && (
          <>
            <label className="fld">
              {isKg ? "When the weight is at least (kg)" : "When buying at least (how many)"}
              <input inputMode="decimal" value={min} placeholder={isKg ? "e.g. 2" : "e.g. 3"} onChange={(e) => setMin(e.target.value)} />
            </label>
            <label className="fld">
              {isKg ? "Price per kg ($)" : "Price each ($)"} · normally {optionPrice(option)}
              <input inputMode="decimal" value={cost} placeholder="e.g. 8.00" onChange={(e) => setCost(e.target.value)} />
            </label>
          </>
        )}
        <button className="btn-go small" disabled={!!problem} onClick={add}>
          {problem || "Add discount"}
        </button>
      </section>

      <section className="disc-list">
        <h2>Discounts</h2>
        {!discounts.length && <p className="sub">No discounts yet. Make one on the left, for example tomatoes at 2 kg or more for $8/kg.</p>}
        {discounts.map((d) => {
          const p = byId.get(d.productId);
          const o = p?.options.find((x) => x.id === d.optionId);
          const kgUnit = o?.unit === "kg";
          const what = `${p?.name ?? "Missing product"}${p && p.options.length > 1 && o ? ` (${o.label})` : ""}`;
          const rule = kgUnit ? `${d.min / 1000} kg or more → ${price(d.price)}/kg` : `${d.min} or more → ${price(d.price)} each`;
          return (
            <div key={d.id} className={`disc-row${d.on ? "" : " off"}`}>
              <div className="grow">
                <div className="n">{what}</div>
                <div className="d">
                  {rule}
                  {o ? ` · normally ${optionPrice(o)}` : " · this way of selling no longer exists"}
                </div>
              </div>
              <button role="switch" aria-checked={d.on} className={`toggle${d.on ? " on" : ""}`} onClick={() => toggle(d.id)}>
                {d.on ? "On" : "Off"}
              </button>
              <button className="icon-btn" aria-label={`Delete ${what} discount`} onClick={() => remove(d, `${what}, ${rule}`)}>
                <Close size={20} />
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
}
