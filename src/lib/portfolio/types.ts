export type AssetType = "stock" | "mutual_fund" | "etf" | "other";

export const ASSET_TYPE_LABEL: Record<AssetType, string> = {
  stock: "Stocks",
  mutual_fund: "Mutual funds",
  etf: "ETFs",
  other: "Other",
};

/** A position as stored for the signed-in person. */
export type Holding = {
  symbol: string;
  name: string | null;
  asset_type: AssetType;
  sector: string | null;
  quantity: number;
  avg_price: number;
  current_price: number | null;
};

/** One buy or sell from an order-history file. Dates are YYYY-MM-DD. */
export type Transaction = {
  symbol: string;
  name: string | null;
  asset_type: AssetType;
  trade_date: string;
  side: "buy" | "sell";
  quantity: number | null;
  price: number | null;
  amount: number;
  is_sip: boolean;
};

export type TransactionInput = Transaction & { dedupe_key: string };

/** A spreadsheet cell after reading: dates arrive as YYYY-MM-DD strings. */
export type Cell = string | number | null;
