export type Unit = "each" | "kg";
export type Gst = "free" | "taxable";

// One way a product is sold. `price` is in cents: per item for "each", per kg for "kg".
export interface Option {
  id: string;
  label: string;
  unit: Unit;
  price: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  gst: Gst;
  hidden?: boolean;
  photo?: string;
  options: Option[];
}

export interface Line {
  key: string;
  productId: string;
  sku: string;
  name: string;
  optionLabel: string;
  unit: Unit;
  unitPrice: number;
  qty: number; // items for "each"; always 1 for "kg"
  grams?: number;
  amount: number; // cents
  gst: Gst;
  // Set when a discount priced this line: the normal unit price, and the discount's name.
  fullPrice?: number;
  discount?: string;
}

// A price break: this product, sold this way, at `min` or more (grams for kg, items for each)
// is `price` cents (per kg or per item) instead. Only discounts that are `on` apply.
export interface Discount {
  id: string;
  productId: string;
  optionId: string;
  min: number;
  price: number;
  on: boolean;
}

// complete      money taken (cash, or card approved)
// card_pending  purchase() sent to Zeller, no answer yet
// card_unknown  the answer was lost (network etc.); recovery will find the truth
// card_failed   declined, cancelled or never sent; nothing charged
// not_charged   recovery looked twice and Zeller has no such payment
export type SaleStatus = "complete" | "card_pending" | "card_unknown" | "card_failed" | "not_charged";

export interface Sale {
  id: string;
  number: number;
  createdAt: string;
  lines: Line[];
  total: number;
  method: "card" | "cash";
  status: SaleStatus;
  detail?: string;
  cash?: { tendered: number; change: number };
  card?: { reference: string; transactionUuid?: string; scheme?: string; receiptLink?: string; timedOut?: boolean };
  // Card sale moved off the screen while still being checked; its outcome must be shown later.
  setAside?: boolean;
  acknowledged?: boolean;
  // Which till took it (see deviceId in storage.ts). Only that till chases its card result.
  device?: string;
  // The till number that iPad had at the time (1 or 2). Sale numbers count up separately per till.
  till?: number;
  // Made-up sale loaded for testing; can be removed in one go from the report screen.
  test?: boolean;
}

// Cash taken out of the tin (helper wages, buying change), against a market day (YYYY-MM-DD).
// A basket put aside (customer gone to the ATM), kept on this iPad until resumed.
export interface HeldSale {
  id: string;
  lines: Line[];
  at: string;
}

export interface Payout {
  id: string;
  day: string;
  amount: number; // cents
  note: string;
  at: string;
}

// A cash count for one or more market days (several when two markets' cash ended up together).
export interface DayClose {
  id: string;
  days: string[];
  float: number; // what was in the tin before the market
  cashSales: number;
  payouts: number;
  expected: number; // float + cash sales - paid out
  counted: number;
  coins?: Record<string, number>; // denomination in cents -> how many, when counted that way
  card: number;
  cardCount: number;
  keep: number; // left in the tin as the next float
  banked: number; // counted - keep
  note?: string;
  countedAt: string;
  device: string;
}

export interface CashBook {
  payouts: Payout[];
  closes: DayClose[];
}
