import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import StockChart from "@/components/analysis/StockChart";
import StockSearch from "@/components/analysis/StockSearch";
import StockOverview from "@/components/analysis/StockOverview";

import Fundamentals from "@/components/analysis/Fundamentals";

import type { StockSearchResult } from "@/lib/analysis/api";

import TechnicalAnalysis from "@/components/analysis/TechnicalAnalysis";

import PerformanceCards from "@/components/analysis/PerformanceCards";

export const Route = createFileRoute("/_authenticated/insights")({
  component: InsightsPage,
});

function InsightsPage() {
  const [selectedStock, setSelectedStock] =
    useState<StockSearchResult | null>(null);

  return (
    <div className="min-h-screen bg-background p-6 md:p-10">
      <div className="mx-auto max-w-7xl space-y-8">

        {/* Page Header */}
        <div>
          <p className="text-sm font-medium text-primary">
            STOCKWISE AI / ANALYSIS
          </p>

          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Stock Insights
          </h1>

          <p className="mt-2 text-muted-foreground">
            Explore stock performance, technical indicators, and company
            fundamentals.
          </p>
        </div>

        {/* Stock Search */}
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">
            Search Stocks
          </h2>

          <StockSearch onSelect={setSelectedStock} />
        </section>

        {/* Stock Analysis */}
        {selectedStock ? (
          <div className="space-y-6">
            <StockOverview
              symbol={selectedStock.symbol}
              stockName={selectedStock.name}
              exchange={selectedStock.exchange}
            />

            <StockChart symbol={selectedStock.symbol} />
            <PerformanceCards symbol={selectedStock.symbol} />
            <TechnicalAnalysis symbol={selectedStock.symbol} />
            <Fundamentals symbol={selectedStock.symbol} />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed p-10 text-center">
            <h2 className="text-lg font-semibold">
              Start Your Stock Analysis
            </h2>

            <p className="mt-2 text-sm text-muted-foreground">
              Search for a company above and select it to begin.
            </p>
          </div>
        )}

      </div>
    </div>
  );
}