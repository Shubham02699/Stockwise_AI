import { useEffect, useRef, useState } from "react";
import {
  createChart,
  LineSeries,
  type IChartApi,
  type UTCTimestamp,
} from "lightweight-charts";

import { getStockHistory } from "@/lib/analysis/api";
import { Loader2 } from "lucide-react";

interface StockChartProps {
  symbol: string;
}

type Period = "1mo" | "3mo" | "6mo" | "1y" | "5y";

interface ChartPoint {
  time: UTCTimestamp;
  value: number;
}

const periods: { label: string; value: Period }[] = [
  { label: "1M", value: "1mo" },
  { label: "3M", value: "3mo" },
  { label: "6M", value: "6mo" },
  { label: "1Y", value: "1y" },
  { label: "5Y", value: "5y" },
];

export default function StockChart({ symbol }: StockChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [period, setPeriod] = useState<Period>("1y");
  const [data, setData] = useState<ChartPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Fetch historical stock data
  useEffect(() => {
    let cancelled = false;

    async function loadChartData() {
      try {
        setLoading(true);
        setError("");

        const response = await getStockHistory(symbol, period);

        const records = Array.isArray(response)
          ? response
          : (response as any).data ??
            (response as any).history ??
            [];

        const chartData: ChartPoint[] = records
          .map((item: any) => {
            const date = new Date(item.date ?? item.Date);

            return {
              time: Math.floor(
                date.getTime() / 1000
              ) as UTCTimestamp,
              value: Number(item.close ?? item.Close),
            };
          })
          .filter(
            (item: ChartPoint) =>
              Number.isFinite(item.value) &&
              Number.isFinite(item.time)
          )
          .sort((a: ChartPoint, b: ChartPoint) =>
            Number(a.time) - Number(b.time)
          );

        if (!cancelled) {
          setData(chartData);

          if (chartData.length === 0) {
            setError("No historical price data available.");
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load chart data."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadChartData();

    return () => {
      cancelled = true;
    };
  }, [symbol, period]);

  // Create and render chart
  useEffect(() => {
    const container = chartContainerRef.current;

    if (!container || data.length === 0 || loading) return;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: 380,

      layout: {
        background: {
          color: "transparent",
        },
        textColor: "#9ca3af",
      },

      grid: {
        vertLines: {
          color: "rgba(156, 163, 175, 0.1)",
        },
        horzLines: {
          color: "rgba(156, 163, 175, 0.1)",
        },
      },

      rightPriceScale: {
        borderColor: "rgba(156, 163, 175, 0.2)",
      },

      timeScale: {
        borderColor: "rgba(156, 163, 175, 0.2)",
        timeVisible: false,
      },

      crosshair: {
        mode: 1,
      },
    });

    chartRef.current = chart;

    const lineSeries = chart.addSeries(LineSeries, {
      color: "#22c55e",
      lineWidth: 2,
      priceLineVisible: true,
      lastValueVisible: true,
    });

    lineSeries.setData(data);
    chart.timeScale().fitContent();

    const resizeObserver = new ResizeObserver(() => {
      chart.applyOptions({
        width: container.clientWidth,
      });
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [data, loading]);

  return (
    <section className="rounded-xl border bg-card p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold">
            Price Chart
          </h2>

          <p className="text-sm text-muted-foreground">
            Historical price movement of {symbol}
          </p>
        </div>

        {/* Period Selector */}
        <div className="flex flex-wrap gap-2">
          {periods.map((item) => (
            <button
              key={item.value}
              onClick={() => setPeriod(item.value)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                period === item.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/70"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div className="min-h-[380px]">
        {loading ? (
          <div className="flex h-[380px] items-center justify-center">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Loading price history...
          </div>
        ) : error ? (
          <div className="flex h-[380px] items-center justify-center text-sm text-destructive">
            {error}
          </div>
        ) : (
          <div
            ref={chartContainerRef}
            className="w-full"
          />
        )}
      </div>
    </section>
  );
}