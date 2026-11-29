import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AssetType, Holding, Transaction, TransactionInput } from "./types";

export type StoredHolding = Holding & { id: string; updated_at: string };

export type PortfolioData = {
  holdings: StoredHolding[];
  transactions: Transaction[];
};

const PAGE = 1000;
const MAX_TRANSACTIONS = 20000;

async function loadTransactions(): Promise<Transaction[]> {
  const all: Transaction[] = [];
  for (let from = 0; from < MAX_TRANSACTIONS; from += PAGE) {
    const { data, error } = await supabase
      .from("portfolio_transactions")
      .select("symbol, name, asset_type, trade_date, side, quantity, price, amount, is_sip")
      .order("trade_date", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...(data as Transaction[]));
    if (data.length < PAGE) break;
  }
  return all;
}

export const portfolioQuery = (userId: string) =>
  queryOptions({
    queryKey: ["portfolio", userId],
    queryFn: async (): Promise<PortfolioData> => {
      const [holdings, transactions] = await Promise.all([
        supabase
          .from("portfolio_holdings")
          .select("id, symbol, name, asset_type, sector, quantity, avg_price, current_price, updated_at")
          .order("symbol"),
        loadTransactions(),
      ]);
      if (holdings.error) throw holdings.error;
      return {
        holdings: holdings.data.map((h) => ({ ...h, asset_type: h.asset_type as AssetType })),
        transactions,
      };
    },
  });

export async function saveHoldings(rows: Holding[], sourceFile: string, replace: boolean) {
  const { data, error } = await supabase.rpc("import_portfolio_holdings", {
    _rows: rows,
    _source_file: sourceFile,
    _replace: replace,
  });
  if (error) throw error;
  return data ?? rows.length;
}

/** Inserts new trades; rows already saved from an earlier upload are left as they are. */
export async function saveTransactions(rows: TransactionInput[], sourceFile: string) {
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500).map((r) => ({ ...r, source_file: sourceFile }));
    const { data, error } = await supabase
      .from("portfolio_transactions")
      .upsert(chunk, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true })
      .select("id");
    if (error) throw error;
    added += data?.length ?? 0;
  }
  return { added, alreadySaved: rows.length - added };
}

export async function deleteHolding(id: string) {
  const { error } = await supabase.from("portfolio_holdings").delete().eq("id", id);
  if (error) throw error;
}

export async function clearPortfolio(userId: string) {
  const results = await Promise.all([
    supabase.from("portfolio_holdings").delete().eq("user_id", userId),
    supabase.from("portfolio_transactions").delete().eq("user_id", userId),
  ]);
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}
