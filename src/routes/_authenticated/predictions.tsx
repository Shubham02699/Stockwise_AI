
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BrainCircuit, TrendingUp } from "lucide-react";

import StockSearch from "@/components/analysis/StockSearch";
import StockPredictions from "@/components/analysis/StockPredictions";
import type { StockSearchResult } from "@/lib/analysis/api";

export const Route = createFileRoute("/_authenticated/predictions")({
  component: PredictionsPage,
});

function PredictionsPage() {
  const [selectedStock, setSelectedStock] =
    useState<StockSearchResult | null>(null);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center px-6 py-5">
          <Link
            to="/home"
            className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-10">
        <section>
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BrainCircuit className="size-6" />
            </div>

            <div>
              <h1 className="text-3xl font-bold tracking-tight">
                AI Predictions
              </h1>
              <p className="text-sm text-muted-foreground">
                Machine learning powered stock price forecasting.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border bg-card p-6">
          <div className="mb-4 flex items-center gap-2">
            <TrendingUp className="size-5 text-primary" />
            <h2 className="font-semibold">Find a Stock</h2>
          </div>

          <StockSearch onSelect={setSelectedStock} />

          <p className="mt-3 text-xs text-muted-foreground">
            Search for a company such as RELIANCE, TCS or INFY.
          </p>
        </section>

        {selectedStock ? (
          <StockPredictions key={selectedStock.symbol} symbol={selectedStock.symbol} />
        ) : (
          <section className="rounded-2xl border border-dashed p-12 text-center">
            <BrainCircuit className="mx-auto mb-4 size-12 text-muted-foreground" />

            <h2 className="text-lg font-semibold">
              Ready to analyse a stock?
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Search and select a stock above to generate predictions using
              our seven machine learning models.
            </p>
          </section>
        )}

        <p className="text-center text-xs text-muted-foreground">
          Predictions are estimates based on historical data. They are not
          guaranteed future prices or financial advice.
        </p>
      </main>
    </div>
  );
}
