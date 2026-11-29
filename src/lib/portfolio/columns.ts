import type { Cell } from "./types";

export type ImportKind = "holdings" | "transactions";

export type FieldDef = {
  key: string;
  label: string;
  required?: boolean;
  hint?: string;
  synonyms: string[];
};

const SYMBOL = [
  "symbol", "trading symbol", "tradingsymbol", "instrument", "scrip", "scrip name", "ticker", "stock symbol",
  "scheme name", "scheme", "fund name", "stock name", "security name", "security", "company name", "stock", "name",
];
const NAME = ["company name", "stock name", "security name", "name"];

export const HOLDING_FIELDS: FieldDef[] = [
  { key: "symbol", label: "Stock / fund", required: true, synonyms: SYMBOL },
  { key: "name", label: "Full name", synonyms: NAME },
  {
    key: "quantity", label: "Quantity / units", required: true,
    synonyms: ["quantity available", "qty", "quantity", "units", "balance units", "shares", "no of shares", "holding quantity", "total quantity", "free quantity", "available quantity"],
  },
  {
    key: "avg_price", label: "Average buy price", hint: "Needed unless the file has an amount invested",
    synonyms: ["avg cost", "average price", "avg price", "average cost", "avg buy price", "average buy price", "buy avg", "buy average", "avg nav", "average nav", "purchase nav", "buy price", "cost price"],
  },
  {
    key: "invested", label: "Amount invested",
    synonyms: ["invested value", "invested amount", "invested", "investment", "buy value", "cost value", "total investment", "amount invested", "total cost", "purchase value", "investment value"],
  },
  {
    key: "current_price", label: "Latest price / NAV",
    synonyms: ["ltp", "last traded price", "last price", "current price", "market price", "cmp", "previous closing price", "closing price", "close price", "current nav", "latest nav", "nav"],
  },
  {
    key: "current_value", label: "Current value",
    synonyms: ["cur val", "current value", "market value", "present value", "closing value", "current market value", "total value", "value"],
  },
  { key: "asset_type", label: "Type", synonyms: ["instrument type", "asset type", "asset class", "type"] },
  { key: "sector", label: "Sector", synonyms: ["sector", "industry", "category", "sub category"] },
];

export const TRANSACTION_FIELDS: FieldDef[] = [
  {
    key: "trade_date", label: "Date", required: true,
    synonyms: ["trade date", "transaction date", "date", "order date", "execution date and time", "order execution time", "execution date", "date time", "time"],
  },
  { key: "symbol", label: "Stock / fund", required: true, synonyms: SYMBOL },
  { key: "name", label: "Full name", synonyms: NAME },
  {
    key: "side", label: "Buy / sell", hint: "Every row counts as a buy if left empty",
    synonyms: ["trade type", "transaction type", "buy sell", "side", "type", "action"],
  },
  { key: "quantity", label: "Quantity / units", synonyms: ["quantity", "qty", "units", "shares"] },
  { key: "price", label: "Price / NAV", synonyms: ["price", "trade price", "avg price", "average price", "rate", "nav", "execution price"] },
  {
    key: "amount", label: "Amount", hint: "Worked out as quantity × price if left empty",
    synonyms: ["amount", "trade value", "value", "net amount", "total amount", "total", "invested amount"],
  },
  { key: "trade_id", label: "Trade / order ID", synonyms: ["trade id", "transaction id", "exchange order id", "order id", "reference number"] },
  { key: "status", label: "Order status", hint: "Cancelled or rejected orders are skipped", synonyms: ["order status", "status"] },
  { key: "asset_type", label: "Type of investment", synonyms: ["instrument type", "asset type", "asset class"] },
];

export function fieldsFor(kind: ImportKind) {
  return kind === "holdings" ? HOLDING_FIELDS : TRANSACTION_FIELDS;
}

export type Mapping = Partial<Record<string, number>>;

export function normalizeHeader(cell: Cell | undefined) {
  return String(cell ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Matches columns by heading, most specific names first; each column is used once. */
export function autoMap(header: Cell[], kind: ImportKind): Mapping {
  const names = header.map(normalizeHeader);
  const used = new Set<number>();
  const mapping: Mapping = {};
  const fields = fieldsFor(kind);

  for (const field of fields) {
    for (const synonym of field.synonyms) {
      const index = names.findIndex((name, i) => name === synonym && !used.has(i));
      if (index >= 0) {
        mapping[field.key] = index;
        used.add(index);
        break;
      }
    }
  }
  // Second pass: headings that contain a multi-word name, e.g. "Avg. cost (₹)".
  for (const field of fields) {
    if (mapping[field.key] !== undefined) continue;
    for (const synonym of field.synonyms.filter((s) => s.includes(" "))) {
      const index = names.findIndex((name, i) => !used.has(i) && name.includes(synonym));
      if (index >= 0) {
        mapping[field.key] = index;
        used.add(index);
        break;
      }
    }
  }
  return mapping;
}

function scoreMapping(mapping: Mapping, kind: ImportKind) {
  return fieldsFor(kind).reduce(
    (score, field) => score + (mapping[field.key] === undefined ? 0 : field.required ? 3 : 1),
    0,
  );
}

/** Broker files often start with account details; find the row that holds the column headings. */
export function detectHeaderRow(rows: Cell[][], kind: ImportKind): number {
  let best = 0;
  let bestScore = -1;
  rows.slice(0, 60).forEach((row, i) => {
    const filled = row.filter((c) => c != null && String(c).trim()).length;
    if (filled < 2) return;
    const score = scoreMapping(autoMap(row, kind), kind);
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/** Order histories have a date column and buy/sell or price columns; holdings don't. */
export function detectKind(rows: Cell[][]): ImportKind {
  const header = rows[detectHeaderRow(rows, "transactions")] ?? [];
  const mapping = autoMap(header, "transactions");
  const looksLikeHistory =
    mapping["trade_date"] !== undefined && (mapping["side"] !== undefined || mapping["trade_id"] !== undefined);
  return looksLikeHistory ? "transactions" : "holdings";
}

export function missingRequired(mapping: Mapping, kind: ImportKind): FieldDef[] {
  const missing = fieldsFor(kind).filter((f) => f.required && mapping[f.key] === undefined);
  if (kind === "holdings" && mapping["avg_price"] === undefined && mapping["invested"] === undefined) {
    missing.push(HOLDING_FIELDS.find((f) => f.key === "avg_price")!);
  }
  if (kind === "transactions" && mapping["amount"] === undefined && (mapping["quantity"] === undefined || mapping["price"] === undefined)) {
    missing.push(TRANSACTION_FIELDS.find((f) => f.key === "amount")!);
  }
  return missing;
}
