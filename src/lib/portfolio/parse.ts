import type { AssetType, Cell } from "./types";

/** Reads broker-formatted numbers: "₹1,23,456.50", "(1,200)", "12.5%", "-". */
export function parseNumber(cell: Cell | undefined): number | null {
  if (cell == null) return null;
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : null;
  let text = cell.trim();
  if (!text || /^[-–—]+$/.test(text) || /^n\/?a$/i.test(text)) return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  text = text.replace(/₹|rs\.?|inr|,|%|\s/gi, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(text)) return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function ymd(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Reads trade dates. Numeric dates like 05/03/2024 are read day-first,
 * the way Indian brokers write them, unless the first part can't be a day.
 */
export function parseDate(cell: Cell | undefined): string | null {
  if (cell == null) return null;
  if (typeof cell === "number") return null;
  const text = cell.trim();
  if (!text) return null;

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(text);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));

  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(text);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = Number(m[3]);
    if (b > 12 && a <= 12) return ymd(y, a, b);
    return ymd(y, b, a);
  }

  m = /^(\d{1,2})[-\s/]([a-z]{3,9})[-\s/,]+(\d{2,4})\b/i.exec(text);
  if (m) {
    const month = MONTHS[m[2]!.toLowerCase().slice(0, 3)];
    if (month) return ymd(Number(m[3]), month, Number(m[1]));
  }

  m = /^([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(text);
  if (m) {
    const month = MONTHS[m[1]!.toLowerCase().slice(0, 3)];
    if (month) return ymd(Number(m[3]), month, Number(m[2]));
  }
  return null;
}

export function parseText(cell: Cell | undefined): string | null {
  if (cell == null) return null;
  const text = String(cell).replace(/\s+/g, " ").trim();
  return text || null;
}

/** Works out stock / mutual fund / ETF from a type column, or from the name. */
export function inferAssetType(typeCell: Cell | undefined, symbol: string, name: string | null): AssetType {
  const type = parseText(typeCell)?.toLowerCase() ?? "";
  if (type) {
    if (/etf/.test(type)) return "etf";
    if (/mutual|\bmf\b|fund|scheme/.test(type)) return "mutual_fund";
    if (/equity|stock|share|^eq$/.test(type)) return "stock";
  }
  const label = `${symbol} ${name ?? ""}`;
  if (/\betf\b|bees\b|ietf\b/i.test(label)) return "etf";
  if (/\bfund\b|\bscheme\b|\bplan\b|growth|idcw|\bdirect\b|\bregular\b/i.test(label)) return "mutual_fund";
  return "stock";
}

/** "BUY", "Purchase", "SIP Purchase" → buy; "SELL", "Redeem" → sell. */
export function parseSide(cell: Cell | undefined): { side: "buy" | "sell"; sip: boolean } | null {
  const text = parseText(cell)?.toLowerCase();
  if (!text) return null;
  const sip = /\bsip\b|systematic/.test(text);
  if (/sell|redeem|redemption|withdraw|switch out|\bs\b|^sold/.test(text)) return { side: "sell", sip };
  if (/buy|purchase|sip|invest|switch in|\bb\b|bought|allot/.test(text)) return { side: "buy", sip };
  return null;
}

export function normalizeSymbol(raw: string, assetType: AssetType): string {
  const text = raw.replace(/\s+/g, " ").trim();
  return (assetType === "stock" || assetType === "etf") && !text.includes(" ") ? text.toUpperCase() : text;
}
