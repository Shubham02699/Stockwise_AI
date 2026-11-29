import { useEffect, useState } from "react";
import { Search, Loader2 } from "lucide-react";
import { searchStocks } from "@/lib/analysis/api";
import type { StockSearchResult } from "@/lib/analysis/api";

interface StockSearchProps {
  onSelect: (stock: StockSearchResult) => void;
}

export default function StockSearch({ onSelect }: StockSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StockSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedSymbol, setSelectedSymbol] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    const searchQuery = query.trim();

    // Don't search again immediately after selecting a stock.
    if (searchQuery === selectedSymbol) {
      setResults([]);
      setLoading(false);
      setHasSearched(false);
      return;
    }

    if (searchQuery.length < 2) {
      setResults([]);
      setError("");
      setLoading(false);
      setHasSearched(false);
      return;
    }

    let cancelled = false;

    const timeout = setTimeout(async () => {
      try {
        setLoading(true);
        setError("");
        setHasSearched(false);

        const data = await searchStocks(searchQuery);

        if (!cancelled) {
          setResults(data.results ?? []);
          setHasSearched(true);
        }
      } catch (err) {
        if (!cancelled) {
          setResults([]);
          setError(
            err instanceof Error
              ? err.message
              : "Unable to search stocks."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [query, selectedSymbol]);

  function handleSelect(stock: StockSearchResult) {
    setSelectedSymbol(stock.symbol);
    setQuery(stock.symbol);
    setResults([]);
    setError("");
    setHasSearched(false);

    onSelect(stock);
  }

  function handleInputChange(value: string) {
    setQuery(value);
    setSelectedSymbol("");
  }

  return (
    <div className="relative w-full">
      <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3">
        <Search className="h-5 w-5 text-muted-foreground" />

        <input
          type="text"
          value={query}
          onChange={(event) => handleInputChange(event.target.value)}
          placeholder="Search stocks (e.g. RELIANCE, TCS, AAPL)"
          className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />

        {loading && (
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        )}
      </div>

      {results.length > 0 && (
        <div className="absolute z-50 mt-2 w-full overflow-hidden rounded-xl border bg-card shadow-xl">
          {results.map((stock) => (
            <button
              key={stock.symbol}
              type="button"
              onClick={() => handleSelect(stock)}
              className="flex w-full items-center justify-between border-b p-4 text-left last:border-0 hover:bg-muted"
            >
              <div>
                <p className="font-semibold">{stock.symbol}</p>
                <p className="text-sm text-muted-foreground">
                  {stock.name}
                </p>
              </div>

              <span className="text-xs text-muted-foreground">
                {stock.exchange}
              </span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="mt-2 text-sm text-destructive">{error}</p>
      )}

      {!loading &&
        hasSearched &&
        results.length === 0 &&
        !error && (
          <p className="mt-2 text-sm text-muted-foreground">
            No matching stocks found.
          </p>
        )}
    </div>
  );
}