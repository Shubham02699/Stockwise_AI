import { useEffect, useState } from "react";
import {
  getStockPredictions,
  type StockPrediction,
} from "@/lib/analysis/api";

interface StockPredictionsProps {
  symbol: string;
}

export default function StockPredictions({
  symbol,
}: StockPredictionsProps) {
  const [data, setData] = useState<StockPrediction | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchPredictions() {
      setLoading(true);
      setError(null);
      setData(null);

      try {
        const result = await getStockPredictions(symbol);

        if (!cancelled) {
          setData(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load predictions."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchPredictions();

    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const formatPrice = (price: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(price);

  if (loading) {
    return (
      <div className="rounded-xl border p-6 text-center">
        Loading ML predictions...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/30 p-6 text-red-500">
        <h3 className="font-semibold">Prediction Error</h3>
        <p className="mt-2 text-sm">{error}</p>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6 rounded-xl border p-6">
      <div>
        <h2 className="text-xl font-bold">AI Stock Predictions</h2>
        <p className="text-sm text-muted-foreground">
          Machine learning predictions for {data.symbol}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg bg-muted/50 p-4">
          <p className="text-sm text-muted-foreground">Current Price</p>
          <p className="mt-1 text-2xl font-bold">
            {formatPrice(data.current_price)}
          </p>
        </div>

        <div className="rounded-lg bg-muted/50 p-4">
          <p className="text-sm text-muted-foreground">Best Model</p>
          <p className="mt-1 text-2xl font-bold text-primary">
            {data.best_model}
          </p>
        </div>
      </div>

      <div>
        <h3 className="mb-3 font-semibold">Model Comparison</h3>

        <div className="space-y-3">
          {data.predictions.map((prediction) => (
            <div
              key={prediction.model}
              className={`rounded-lg border p-4 ${
                prediction.is_best_model
                  ? "border-primary bg-primary/5"
                  : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold">{prediction.model}</h4>

                  {prediction.is_best_model && (
                    <span className="rounded-full bg-primary px-2 py-1 text-xs text-primary-foreground">
                      Best Model
                    </span>
                  )}
                </div>

                <span
                  className={`font-semibold ${
                    prediction.change_percentage >= 0
                      ? "text-green-500"
                      : "text-red-500"
                  }`}
                >
                  {prediction.change_percentage > 0 ? "+" : ""}
                  {prediction.change_percentage.toFixed(2)}%
                </span>
              </div>

              <p className="mt-3 text-xl font-bold">
                {formatPrice(prediction.predicted_price)}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground">RMSE</p>
                  <p className="font-medium">
                    {typeof prediction.rmse === "number"
                      ? prediction.rmse.toFixed(2)
                      : "N/A"}
                  </p>
                </div>

                <div>
                  <p className="text-muted-foreground">
                    Directional Accuracy
                  </p>
                  <p className="font-medium">
                    {typeof prediction.directional_accuracy === "number"
                      ? `${prediction.directional_accuracy.toFixed(2)}%`
                      : "N/A"}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Predictions are estimates based on historical data, not guaranteed
        future prices or financial advice.
      </p>
    </div>
  );
}