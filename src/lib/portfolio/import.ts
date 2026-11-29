import type { Mapping } from "./columns";
import { inferAssetType, normalizeSymbol, parseDate, parseNumber, parseSide, parseText } from "./parse";
import type { Cell, Holding, TransactionInput } from "./types";

export const MAX_ROWS = 10000;

export type PreviewRow<T> = {
  /** Row number as shown in the spreadsheet (1-based). */
  record: number;
  value: T | null;
  errors: string[];
  skipped?: string;
};

export type Preview<T> = {
  rows: PreviewRow<T>[];
  ready: T[];
  errorCount: number;
  skippedCount: number;
  mergedCount: number;
};

function isBlank(cell: Cell | undefined) {
  return cell == null || (typeof cell === "string" && !cell.trim());
}

function lastFilledIndex(row: Cell[]) {
  for (let i = row.length - 1; i >= 0; i--) if (!isBlank(row[i])) return i;
  return -1;
}

const SUMMARY_ROW = /^(grand )?total\b|^sub ?total\b/i;

function eachRow(
  rows: Cell[][],
  headerIndex: number,
  mapping: Mapping,
  visit: (get: (field: string) => Cell | undefined, record: number) => PreviewRow<unknown>,
) {
  const header = rows[headerIndex] ?? [];
  const width = lastFilledIndex(header) + 1;
  const body = rows.slice(headerIndex + 1);
  if (body.length > MAX_ROWS) throw new Error(`This file has ${body.length.toLocaleString()} rows. The limit is ${MAX_ROWS.toLocaleString()}.`);
  const out: PreviewRow<unknown>[] = [];
  body.forEach((cells, i) => {
    if (cells.every(isBlank)) return;
    const record = headerIndex + i + 2;
    if (lastFilledIndex(cells) + 1 > width) {
      out.push({ record, value: null, errors: [`Expected ${width} columns, found ${lastFilledIndex(cells) + 1}.`] });
      return;
    }
    const get = (field: string) => {
      const index = mapping[field];
      return index === undefined ? undefined : cells[index];
    };
    out.push(visit(get, record));
  });
  return out;
}

function summarize<T>(rows: PreviewRow<T>[], ready: T[], mergedCount = 0): Preview<T> {
  return {
    rows,
    ready,
    errorCount: rows.filter((r) => r.errors.length).length,
    skippedCount: rows.filter((r) => r.skipped).length,
    mergedCount,
  };
}

export function previewHoldings(rows: Cell[][], headerIndex: number, mapping: Mapping): Preview<Holding> {
  const parsed = eachRow(rows, headerIndex, mapping, (get, record) => {
    const rawSymbol = parseText(get("symbol"));
    if (rawSymbol && SUMMARY_ROW.test(rawSymbol)) return { record, value: null, errors: [], skipped: "Total row" };
    const errors: string[] = [];
    const name = parseText(get("name"));
    const quantity = parseNumber(get("quantity"));
    const avg = parseNumber(get("avg_price"));
    const invested = parseNumber(get("invested"));
    const price = parseNumber(get("current_price"));
    const value = parseNumber(get("current_value"));

    if (!rawSymbol) errors.push("Stock / fund name is empty.");
    if (quantity == null) errors.push("Quantity isn't a number.");
    else if (quantity < 0) errors.push("Quantity can't be negative.");
    if (quantity === 0) return { record, value: null, errors: [], skipped: "Zero quantity" };

    let avgPrice = avg;
    if (avgPrice == null && invested != null && quantity) avgPrice = invested / quantity;
    if (avgPrice == null) errors.push("No average buy price or amount invested.");
    else if (avgPrice < 0) errors.push("Buy price can't be negative.");

    let currentPrice = price;
    if (currentPrice == null && value != null && quantity) currentPrice = value / quantity;
    if (currentPrice != null && currentPrice < 0) errors.push("Latest price can't be negative.");

    if (errors.length || !rawSymbol || quantity == null || avgPrice == null) return { record, value: null, errors };
    const assetType = inferAssetType(get("asset_type"), rawSymbol, name);
    const holding: Holding = {
      symbol: normalizeSymbol(rawSymbol, assetType),
      name: name && name !== rawSymbol ? name : null,
      asset_type: assetType,
      sector: parseText(get("sector")),
      quantity,
      avg_price: avgPrice,
      current_price: currentPrice,
    };
    return { record, value: holding, errors };
  }) as PreviewRow<Holding>[];

  // The same stock can appear twice (e.g. two demat accounts): combine into one position.
  const bySymbol = new Map<string, Holding>();
  let merged = 0;
  for (const row of parsed) {
    if (!row.value) continue;
    const key = row.value.symbol.toLowerCase();
    const existing = bySymbol.get(key);
    if (!existing) {
      bySymbol.set(key, { ...row.value });
      continue;
    }
    merged++;
    const qty = existing.quantity + row.value.quantity;
    existing.avg_price = (existing.avg_price * existing.quantity + row.value.avg_price * row.value.quantity) / qty;
    existing.quantity = qty;
    existing.current_price = row.value.current_price ?? existing.current_price;
    existing.sector = existing.sector ?? row.value.sector;
    existing.name = existing.name ?? row.value.name;
  }
  return summarize(parsed, [...bySymbol.values()], merged);
}

const SKIP_STATUS = /cancel|reject|fail|expired|pending|open/i;

export function previewTransactions(rows: Cell[][], headerIndex: number, mapping: Mapping): Preview<TransactionInput> {
  const seen = new Map<string, number>();
  const parsed = eachRow(rows, headerIndex, mapping, (get, record) => {
    const rawSymbol = parseText(get("symbol"));
    if (rawSymbol && SUMMARY_ROW.test(rawSymbol)) return { record, value: null, errors: [], skipped: "Total row" };
    const status = parseText(get("status"));
    if (status && SKIP_STATUS.test(status)) return { record, value: null, errors: [], skipped: `Order ${status.toLowerCase()}` };

    const errors: string[] = [];
    const date = parseDate(get("trade_date"));
    const sideCell = get("side");
    const side = mapping["side"] === undefined ? { side: "buy" as const, sip: false } : parseSide(sideCell);
    const quantity = parseNumber(get("quantity"));
    const price = parseNumber(get("price"));
    let amount = parseNumber(get("amount"));
    if (amount == null && quantity != null && price != null) amount = quantity * price;
    if (amount != null) amount = Math.abs(amount);

    if (!date) errors.push("Date isn't readable.");
    if (!rawSymbol) errors.push("Stock / fund name is empty.");
    if (!side) errors.push(`"${parseText(sideCell) ?? ""}" isn't buy or sell.`);
    if (amount == null) errors.push("No amount, or quantity and price.");
    if (errors.length || !date || !rawSymbol || !side || amount == null) return { record, value: null, errors };

    const name = parseText(get("name"));
    const assetType = inferAssetType(get("asset_type"), rawSymbol, name);
    const symbol = normalizeSymbol(rawSymbol, assetType);
    const tradeId = parseText(get("trade_id"));
    const base = tradeId
      ? `id:${tradeId}`
      : [date, symbol.toLowerCase(), side.side, quantity ?? "", price ?? "", amount].join("|");
    // Identical rows are real separate trades; number them so re-uploading the same file stays idempotent.
    const occurrence = (seen.get(base) ?? 0) + 1;
    seen.set(base, occurrence);

    const txn: TransactionInput = {
      symbol,
      name: name && name !== rawSymbol ? name : null,
      asset_type: assetType,
      trade_date: date,
      side: side.side,
      quantity: quantity == null ? null : Math.abs(quantity),
      price,
      amount,
      is_sip: side.sip,
      dedupe_key: `${base}#${occurrence}`,
    };
    return { record, value: txn, errors };
  }) as PreviewRow<TransactionInput>[];

  return summarize(parsed, parsed.flatMap((r) => (r.value ? [r.value] : [])));
}
