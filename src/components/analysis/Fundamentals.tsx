import { useEffect, useState } from "react";
import {
  Building2,
  Coins,
  TrendingUp,
  Wallet,
  BriefcaseBusiness,
  ChartNoAxesCombined,
} from "lucide-react";

import {
  getStockFundamentals,
  type StockFundamentals,
} from "@/lib/analysis/api";

interface FundamentalsProps {
  symbol: string;
}

function formatNumber(value: number | null, currency = false) {
  if (value === null || value === undefined) return "N/A";

  if (currency) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(value);
  }

  return new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPercentage(value: number | null) {
  if (value === null || value === undefined) return "N/A";
  return `${(value * 100).toFixed(2)}%`;
}

function MetricCard({
  title,
  value,
  icon: Icon,
}: {
  title: string;
  value: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{title}</p>
        <Icon className="size-5 text-muted-foreground" />
      </div>

      <p className="mt-3 text-2xl font-bold">{value}</p>
    </div>
  );
}

export default function Fundamentals({ symbol }: FundamentalsProps) {
  const [data, setData] = useState<StockFundamentals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadFundamentals() {
      setLoading(true);
      setError("");

      try {
        const result = await getStockFundamentals(symbol);

        if (active) setData(result);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load financial fundamentals."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadFundamentals();

    return () => {
      active = false;
    };
  }, [symbol]);

  if (loading) {
    return (
      <div className="rounded-xl border p-6 text-center text-muted-foreground">
        Loading financial fundamentals...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-destructive/30 p-6 text-center text-destructive">
        {error || "No financial data available."}
      </div>
    );
  }

  const financialCards = [
    {
      title: "Revenue",
      value: formatNumber(data.financials.revenue, true),
      icon: Coins,
    },
    {
      title: "Net Income",
      value: formatNumber(data.financials.net_income, true),
      icon: Wallet,
    },
    {
      title: "Earnings Per Share",
      value: formatNumber(data.financials.earnings_per_share),
      icon: TrendingUp,
    },
    {
      title: "Profit Margin",
      value: formatPercentage(data.financials.profit_margin),
      icon: ChartNoAxesCombined,
    },
    {
      title: "Operating Margin",
      value: formatPercentage(data.financials.operating_margin),
      icon: BriefcaseBusiness,
    },
    {
      title: "Market Capitalization",
      value: formatNumber(data.market_data.market_cap, true),
      icon: Building2,
    },
  ];

  const valuationCards = [
    {
      title: "P/E Ratio",
      value: formatNumber(data.valuation.pe_ratio),
    },
    {
      title: "Forward P/E",
      value: formatNumber(data.valuation.forward_pe),
    },
    {
      title: "Price to Book",
      value: formatNumber(data.valuation.price_to_book),
    },
    {
      title: "Debt to Equity",
      value: formatNumber(data.valuation.debt_to_equity),
    },
    {
      title: "Dividend Yield",
      value: formatPercentage(data.valuation.dividend_yield),
    },
  ];

  return (
    <section className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold">
          Financial Fundamentals
        </h2>

        <p className="text-sm text-muted-foreground">
          Financial health and valuation metrics for {data.symbol}.
        </p>
      </div>

      {/* Company Information */}
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h3 className="text-lg font-semibold">
          Company Information
        </h3>

        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">Company</p>
            <p className="mt-1 font-semibold">
              {data.company.name || "N/A"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Sector</p>
            <p className="mt-1 font-semibold">
              {data.company.sector || "N/A"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Industry</p>
            <p className="mt-1 font-semibold">
              {data.company.industry || "N/A"}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Employees</p>
            <p className="mt-1 font-semibold">
              {formatNumber(data.company.employees)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">Website</p>
            {data.company.website ? (
              <a
                href={data.company.website}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block font-semibold text-primary hover:underline"
              >
                Visit Website
              </a>
            ) : (
              <p className="mt-1 font-semibold">N/A</p>
            )}
          </div>
        </div>

        {data.company.description && (
          <div className="mt-5 border-t pt-5">
            <p className="text-sm text-muted-foreground">
              Company Description
            </p>

            <p className="mt-2 text-sm leading-6">
              {data.company.description}
            </p>
          </div>
        )}
      </div>

      {/* Financial Performance */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold">
          Financial Performance
        </h3>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {financialCards.map((card) => (
            <MetricCard key={card.title} {...card} />
          ))}
        </div>
      </div>

      {/* Valuation */}
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h3 className="text-lg font-semibold">
          Valuation & Financial Health
        </h3>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {valuationCards.map((card) => (
            <div key={card.title}>
              <p className="text-sm text-muted-foreground">
                {card.title}
              </p>

              <p className="mt-1 text-xl font-bold">
                {card.value}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}