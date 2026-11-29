import { useEffect, useState } from "react";
import { Loader2, TrendingUp, Building2, Globe } from "lucide-react";
import { getStockFundamentals } from "@/lib/analysis/api";
import type { StockFundamentals } from "@/lib/analysis/api";

interface StockOverviewProps {
  symbol: string;
  stockName?: string;
  exchange?: string;
}

function formatNumber(value: number | null | undefined) {
  if (value == null) return "N/A";

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatMarketCap(value: number | null | undefined) {
  if (value == null) return "N/A";

  if (value >= 1e12) return `₹${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `₹${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e7) return `₹${(value / 1e7).toFixed(2)}Cr`;

  return formatNumber(value);
}

export default function StockOverview({
  symbol,
  stockName,
  exchange,
}: StockOverviewProps) {
  const [data, setData] = useState<StockFundamentals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadFundamentals() {
      try {
        setLoading(true);
        setError("");

        const result = await getStockFundamentals(symbol);

        if (!cancelled) {
          setData(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load stock information."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFundamentals();

    return () => {
      cancelled = true;
    };
  }, [symbol]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border bg-card p-10">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
        Loading stock information...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-card p-6 text-sm text-destructive">
        {error || "Stock information is unavailable."}
      </div>
    );
  }

  const company = data.company;
  const market = data.market_data;

  const metrics = [
    {
      label: "Market Capitalization",
      value: formatMarketCap(market.market_cap),
    },
    {
      label: "52-Week High",
      value: formatNumber(market["52_week_high"]),
    },
    {
      label: "52-Week Low",
      value: formatNumber(market["52_week_low"]),
    },
    {
      label: "Trading Volume",
      value: formatNumber(market.volume),
    },
  ];

  return (
    <section className="space-y-5">
      {/* Company Header */}
      <div className="rounded-xl border bg-card p-6">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Building2 className="h-4 w-4" />
              {exchange || "Stock Exchange"}
            </div>

            <h2 className="mt-2 text-2xl font-bold">
              {company.name || stockName || symbol}
            </h2>

            <p className="mt-1 text-sm text-muted-foreground">
              {symbol} · {company.sector || "Sector unavailable"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Current Price</p>

            <p className="mt-1 text-3xl font-bold">
              {market.current_price != null
                ? formatNumber(market.current_price)
                : "N/A"}
            </p>
          </div>
        </div>
      </div>

      {/* Market Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border bg-card p-5"
          >
            <p className="text-sm text-muted-foreground">
              {metric.label}
            </p>

            <p className="mt-2 text-xl font-semibold">
              {metric.value}
            </p>
          </div>
        ))}
      </div>

      {/* Company Information */}
      <div className="rounded-xl border bg-card p-6">
        <h3 className="flex items-center gap-2 text-lg font-semibold">
          <TrendingUp className="h-5 w-5 text-primary" />
          About the Company
        </h3>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">Industry</p>
            <p className="mt-1 font-medium">
              {company.industry || "N/A"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Employees</p>
            <p className="mt-1 font-medium">
              {formatNumber(company.employees)}
            </p>
          </div>
        </div>

        {company.description && (
          <p className="mt-5 text-sm leading-7 text-muted-foreground">
            {company.description}
          </p>
        )}

        {company.website && (
          <a
            href={company.website}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2 text-sm text-primary hover:underline"
          >
            <Globe className="h-4 w-4" />
            Visit Company Website
          </a>
        )}
      </div>
    </section>
  );
}