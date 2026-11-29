import { describe, expect, it } from "vitest";
import { autoMap, detectHeaderRow, detectKind } from "@/lib/portfolio/columns";
import { previewHoldings, previewTransactions } from "@/lib/portfolio/import";
import { parseDate, parseNumber } from "@/lib/portfolio/parse";

describe("reading broker values", () => {
  it("reads rupee amounts with Indian commas and brackets", () => {
    expect(parseNumber("₹1,23,456.50")).toBe(123456.5);
    expect(parseNumber("(1,200)")).toBe(-1200);
    expect(parseNumber("-")).toBeNull();
  });

  it("reads numeric dates day-first", () => {
    expect(parseDate("05/03/2024")).toBe("2024-03-05");
    expect(parseDate("2024-03-05 10:12:00")).toBe("2024-03-05");
    expect(parseDate("5 Mar 2024")).toBe("2024-03-05");
  });
});

describe("importing a Zerodha holdings file", () => {
  const rows = [
    ["Client ID", "AB1234", null, null],
    [null, null, null, null],
    ["Instrument", "Qty.", "Avg. cost", "LTP"],
    ["INFY", "10", "1,400", "1,500"],
    ["infy", "10", "1,600", "1,500"],
    ["NIFTYBEES", "5", "200", null],
  ];

  it("finds the heading row below the account details", () => {
    expect(detectHeaderRow(rows, "holdings")).toBe(2);
    expect(detectKind(rows)).toBe("holdings");
  });

  it("combines the same stock listed twice into one position", () => {
    const preview = previewHoldings(rows, 2, autoMap(rows[2]!, "holdings"));
    expect(preview.ready).toHaveLength(2);
    expect(preview.mergedCount).toBe(1);
    const infy = preview.ready.find((h) => h.symbol === "INFY")!;
    expect(infy.quantity).toBe(20);
    expect(infy.avg_price).toBe(1500);
    expect(preview.ready.find((h) => h.symbol === "NIFTYBEES")!.asset_type).toBe("etf");
  });
});

describe("importing order history", () => {
  const rows = [
    ["symbol", "trade_date", "trade_type", "quantity", "price", "order status"],
    ["TCS", "2024-01-05", "buy", "1", "3500", "COMPLETE"],
    ["TCS", "2024-01-05", "buy", "1", "3500", "COMPLETE"],
    ["TCS", "2024-01-06", "sell", "1", "3600", "CANCELLED"],
  ];

  it("keeps identical trades as separate rows and skips cancelled orders", () => {
    expect(detectKind(rows)).toBe("transactions");
    const preview = previewTransactions(rows, 0, autoMap(rows[0]!, "transactions"));
    expect(preview.ready).toHaveLength(2);
    expect(new Set(preview.ready.map((t) => t.dedupe_key)).size).toBe(2);
    expect(preview.skippedCount).toBe(1);
  });

  it("gives the same keys when the same file is uploaded again", () => {
    const mapping = autoMap(rows[0]!, "transactions");
    const first = previewTransactions(rows, 0, mapping).ready.map((t) => t.dedupe_key);
    const second = previewTransactions(rows, 0, mapping).ready.map((t) => t.dedupe_key);
    expect(second).toEqual(first);
  });
});
