import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  TrendingUp,
  Waves,
  Gauge,
} from "lucide-react";

import {
  getStockIndicators,
  type StockIndicators,
} from "@/lib/analysis/api";

interface TechnicalAnalysisProps {
  symbol: string;
}

function formatValue(value: number | null) {
  if (value === null || value === undefined) return "N/A";

  return value.toFixed(2);
}

export default function TechnicalAnalysis({
  symbol,
}: TechnicalAnalysisProps) {
  const [data, setData] = useState<StockIndicators | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadIndicators() {
      setLoading(true);
      setError("");

      try {
        const result = await getStockIndicators(symbol, "1y");

        if (active) {
          setData(result);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load technical indicators."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadIndicators();

    return () => {
      active = false;
    };
  }, [symbol]);

  if (loading) {
    return (
      <div className="rounded-xl border p-6 text-center text-muted-foreground">
        Loading technical analysis...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-destructive/30 p-6 text-center text-destructive">
        {error || "No technical indicator data available."}
      </div>
    );
  }

  const indicators = [
    {
      title: "SMA 20",
      value: formatValue(data.moving_averages.sma_20),
      description: "Short-term moving average",
      icon: TrendingUp,
    },
    {
      title: "SMA 50",
      value: formatValue(data.moving_averages.sma_50),
      description: "Medium-term moving average",
      icon: TrendingUp,
    },
    {
      title: "SMA 200",
      value: formatValue(data.moving_averages.sma_200),
      description: "Long-term moving average",
      icon: BarChart3,
    },
    {
      title: "RSI (14)",
      value: formatValue(data.rsi.value),
      description: data.rsi.interpretation,
      icon: Gauge,
    },
    {
      title: "MACD",
      value: formatValue(data.macd.macd_line),
      description: `Signal: ${formatValue(data.macd.signal_line)}`,
      icon: Activity,
    },
    {
      title: "ATR (14)",
      value: formatValue(data.atr.value),
      description: data.atr.interpretation,
      icon: Waves,
    },
  ];

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">
          Technical Analysis
        </h2>

        <p className="text-sm text-muted-foreground">
          Technical indicators and momentum analysis for {data.symbol}.
        </p>
      </div>

      {/* Moving Averages and RSI */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {indicators.map((indicator) => {
          const Icon = indicator.icon;

          return (
            <div
              key={indicator.title}
              className="rounded-xl border bg-card p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">
                  {indicator.title}
                </p>

                <Icon className="size-5 text-muted-foreground" />
              </div>

              <p className="mt-3 text-2xl font-bold">
                {indicator.value}
              </p>

              <p className="mt-2 text-xs text-muted-foreground">
                {indicator.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* MACD Details */}
      <div className="rounded-xl border bg-card p-5">
        <h3 className="font-semibold">MACD Analysis</h3>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">
              MACD Line
            </p>
            <p className="mt-1 text-lg font-semibold">
              {formatValue(data.macd.macd_line)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">
              Signal Line
            </p>
            <p className="mt-1 text-lg font-semibold">
              {formatValue(data.macd.signal_line)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">
              Histogram
            </p>
            <p className="mt-1 text-lg font-semibold">
              {formatValue(data.macd.histogram)}
            </p>
          </div>
        </div>
      </div>

      {/* Bollinger Bands */}
      <div className="rounded-xl border bg-card p-5">
        <h3 className="font-semibold">Bollinger Bands</h3>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-sm text-muted-foreground">
              Upper Band
            </p>
            <p className="mt-1 text-lg font-semibold">
              {formatValue(data.bollinger_bands.upper_band)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">
              Middle Band
            </p>
            <p className="mt-1 text-lg font-semibold">
              {formatValue(data.bollinger_bands.middle_band)}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted-foreground">
              Lower Band
            </p>
            <p className="mt-1 text-lg font-semibold">
              {formatValue(data.bollinger_bands.lower_band)}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}