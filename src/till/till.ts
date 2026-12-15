import type { Sale } from "./types";
import { deviceId, isToday } from "./storage";

// The tills at the stall. Each iPad is told once which one it is (see useTill in storage.ts).
export const TILLS = [1, 2];

// "2-15": sale 15 on till 2. Sales from before tills had numbers are just "15".
export const saleNo = (s: Pick<Sale, "number" | "till">) => (s.till ? `${s.till}-${s.number}` : String(s.number));

export const usedElsewhereToday = (sales: Sale[], till: number) =>
  sales.some((s) => s.till === till && !s.test && s.device !== deviceId && isToday(s.createdAt));

export interface TillTotal {
  label: string;
  card: number;
  cardCount: number;
  cash: number;
}

// Money taken by each till. One tin holds both tills' cash; each terminal has its own card total.
export function totalsByTill(sales: Sale[]): TillTotal[] {
  const rows = new Map<number, TillTotal>();
  for (const s of sales) {
    if (s.status !== "complete") continue;
    const till = s.till ?? 0;
    const row = rows.get(till) ?? { label: till ? `Till ${till}` : "No till number", card: 0, cardCount: 0, cash: 0 };
    if (s.method === "card") {
      row.card += s.total;
      row.cardCount++;
    } else row.cash += s.total;
    rows.set(till, row);
  }
  return [...rows.entries()].sort(([a], [b]) => (a || 99) - (b || 99)).map(([, r]) => r);
}
