import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  TrendingUp,
  Wallet,
} from "lucide-react";

import {
  getStockPerformance,
  type StockPerformance,
} from "@/lib/analysis/api";

interface PerformanceCardsProps {
  symbol: string;
}

function formatPrice(value: number | null) {
  if (value === null) return "N/A";

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

export default function PerformanceCards({
  symbol,
}: PerformanceCardsProps) {
  const [data, setData] = useState<StockPerformance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadPerformance() {
      setLoading(true);
      setError("");

      try {
        const result = await getStockPerformance(symbol, "1y");

        if (active) setData(result);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load performance data."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPerformance();

    return () => {
      active = false;
    };
  }, [symbol]);

  if (loading) {
    return (
      <div className="rounded-xl border p-6 text-center text-muted-foreground">
        Loading performance analytics...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-destructive/30 p-6 text-center text-destructive">
        {error || "No performance data available."}
      </div>
    );
  }

  const growth = data.performance.growth_percentage;
  const positive = growth >= 0;

  const cards = [
    {
      title: "Current Price",
      value: formatPrice(data.performance.current_price),
      icon: Wallet,
    },
    {
      title: "1-Year Return",
      value: `${positive ? "+" : ""}${growth.toFixed(2)}%`,
      icon: TrendingUp,
      positive,
    },
    {
      title: "52-Week High",
      value: formatPrice(data["52_week"].high),
      icon: ArrowUp,
    },
    {
      title: "52-Week Low",
      value: formatPrice(data["52_week"].low),
      icon: ArrowDown,
    },
    {
      title: "Average Price",
      value: formatPrice(data.selected_period.average_price),
      icon: BarChart3,
    },
    {
      title: "Maximum Drawdown",
      value: `${data.risk.maximum_drawdown.toFixed(2)}%`,
      icon: Activity,
    },
  ];

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">Performance Analytics</h2>
        <p className="text-sm text-muted-foreground">
          Historical performance and risk metrics for {data.symbol}.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="rounded-xl border bg-card p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  {card.title}
                </p>

                <Icon className="size-5 text-muted-foreground" />
              </div>

              <p
                className={`mt-3 text-2xl font-bold ${
                  card.positive === undefined
                    ? ""
                    : card.positive
                      ? "text-green-500"
                      : "text-red-500"
                }`}
              >
                {card.value}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}