import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BriefcaseBusiness,
  RefreshCw,
  TrendingUp,
  Wallet,
  Trash2,
} from "lucide-react";
import { portfolioQuery, clearPortfolio } from "@/lib/portfolio/data";
import { toast } from "sonner";

import { PortfolioAiChat } from "@/components/portfolio/PortfolioAiChat";

import { Button } from "@/components/ui/button";
import { ImportPanel } from "@/components/portfolio/ImportPanel";

export const Route = createFileRoute("/_authenticated/portfolio")({
  head: () => ({
    meta: [
      { title: "My Portfolio — Stockwise AI" },
      {
        name: "description",
        content: "Track your investments with Stockwise AI.",
      },
    ],
  }),
  component: PortfolioPage,
});

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

function money(value: number) {
  return inr.format(value);
}

function PortfolioPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery(
    portfolioQuery(user.id),
  );

  const holdings = data?.holdings ?? [];

  const totalInvested = holdings.reduce(
    (total, holding) =>
      total + holding.quantity * holding.avg_price,
    0,
  );

  const hasCompletePrices = holdings.every(
    (holding) => holding.current_price !== null,
  );

  const currentValue = hasCompletePrices
    ? holdings.reduce(
        (total, holding) =>
          total + holding.quantity * (holding.current_price ?? 0),
        0,
      )
    : null;

  const profitLoss =
    currentValue !== null ? currentValue - totalInvested : null;

  const returnPercentage =
    profitLoss !== null && totalInvested > 0
      ? (profitLoss / totalInvested) * 100
      : null;

  async function handleImportDone() {
    await queryClient.invalidateQueries({
      queryKey: ["portfolio", user.id],
    });
  }
  async function handleClearPortfolio() {
  const confirmed = window.confirm(
    "Are you sure you want to delete your entire portfolio? This will remove all holdings and transaction history. This action cannot be undone."
  );

  if (!confirmed) return;

  try {
    await clearPortfolio(user.id);

    await queryClient.invalidateQueries({
      queryKey: ["portfolio", user.id],
    });

    toast.success("Your portfolio has been cleared.");
  } catch (error) {
    console.error("Failed to clear portfolio:", error);
    toast.error("Could not clear your portfolio. Please try again.");
  }
}

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-8">

        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              to="/home"
              className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
            >
              <ArrowLeft className="size-4" />
              Back to Home
            </Link>

            <h1 className="font-display text-4xl tracking-tight">
              My Portfolio
            </h1>

            <p className="mt-2 text-muted-foreground">
              Your investments, performance and holdings in one place.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
  <Button
    variant="outline"
    onClick={() => void refetch()}
    disabled={isFetching}
  >
    <RefreshCw
      className={`mr-2 size-4 ${isFetching ? "animate-spin" : ""}`}
    />
    Refresh
  </Button>

  {(holdings.length > 0 || (data?.transactions.length ?? 0) > 0) && (
    <Button
      variant="outline"
      onClick={() => void handleClearPortfolio()}
      className="border-destructive/40 text-destructive hover:bg-destructive/10"
    >
      <Trash2 className="mr-2 size-4" />
      Clear Portfolio
    </Button>
  )}
</div>
        </header>

        {/* Loading */}
        {isLoading && (
          <div className="rounded-2xl border border-border bg-card p-10 text-center">
            <RefreshCw className="mx-auto size-8 animate-spin text-primary" />
            <p className="mt-3 text-muted-foreground">
              Loading your portfolio...
            </p>
          </div>
        )}

        {/* Error */}
        {isError && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
            <h2 className="font-semibold text-destructive">
              Couldn't load your portfolio
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {error instanceof Error ? error.message : "Please try again."}
            </p>
            <Button className="mt-4" onClick={() => void refetch()}>
              Try Again
            </Button>
          </div>
        )}

        {/* Portfolio statistics */}
        {!isLoading && !isError && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

              <StatCard
                title="Total Invested"
                value={money(totalInvested)}
                icon={Wallet}
                description="Based on your average buy prices"
              />

              <StatCard
                title="Current Value"
                value={
                  currentValue !== null
                    ? money(currentValue)
                    : "Price data incomplete"
                }
                icon={BriefcaseBusiness}
                description="Based on imported market prices"
              />

              <StatCard
                title="Total Profit / Loss"
                value={
                  profitLoss !== null ? money(profitLoss) : "Unavailable"
                }
                icon={TrendingUp}
                description="Current value minus invested amount"
                positive={profitLoss !== null && profitLoss >= 0}
                negative={profitLoss !== null && profitLoss < 0}
              />

              <StatCard
                title="Overall Returns"
                value={
                  returnPercentage !== null
                    ? `${returnPercentage.toFixed(2)}%`
                    : "Unavailable"
                }
                icon={TrendingUp}
                description="Percentage return on investment"
                positive={
                  returnPercentage !== null && returnPercentage >= 0
                }
                negative={
                  returnPercentage !== null && returnPercentage < 0
                }
              />

            </section>

            {/* AI Portfolio Assistant */}
            <PortfolioAiChat holdings={holdings} />
            
            {/* Holdings */}
            <section className="overflow-hidden rounded-2xl border border-border bg-card">

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5">
                <div>
                  <h2 className="font-display text-2xl">
                    Your Holdings
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {holdings.length} investments in your portfolio
                  </p>
                </div>
              </div>

              {holdings.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-secondary">
                    <BriefcaseBusiness className="size-7 text-primary" />
                  </div>

                  <h3 className="mt-5 font-display text-2xl">
                    Your portfolio is empty
                  </h3>

                  <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                    Import your brokerage holdings below to see your
                    investments, market value and performance here.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-5 py-4">Investment</th>
                        <th className="px-5 py-4">Quantity</th>
                        <th className="px-5 py-4">Avg. Price</th>
                        <th className="px-5 py-4">Current Price</th>
                        <th className="px-5 py-4">Invested</th>
                        <th className="px-5 py-4">Current Value</th>
                        <th className="px-5 py-4">P/L</th>
                      </tr>
                    </thead>

                    <tbody>
                      {holdings.map((holding) => {
                        const invested =
                          holding.quantity * holding.avg_price;

                        const value =
                          holding.current_price !== null
                            ? holding.quantity * holding.current_price
                            : null;

                        const pnl =
                          value !== null ? value - invested : null;

                        return (
                          <tr
                            key={holding.id}
                            className="border-t border-border transition-colors hover:bg-secondary/30"
                          >
                            <td className="px-5 py-4">
                              <div className="font-semibold">
                                {holding.symbol}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {holding.name || holding.asset_type}
                              </div>
                            </td>

                            <td className="px-5 py-4">
                              {holding.quantity.toLocaleString("en-IN")}
                            </td>

                            <td className="px-5 py-4">
                              {money(holding.avg_price)}
                            </td>

                            <td className="px-5 py-4">
                              {holding.current_price !== null
                                ? money(holding.current_price)
                                : "—"}
                            </td>

                            <td className="px-5 py-4">
                              {money(invested)}
                            </td>

                            <td className="px-5 py-4">
                              {value !== null ? money(value) : "—"}
                            </td>

                            <td className="px-5 py-4">
                              {pnl !== null ? (
                                <span
                                  className={
                                    pnl >= 0
                                      ? "font-semibold text-green-600"
                                      : "font-semibold text-destructive"
                                  }
                                >
                                  {pnl >= 0 ? "+" : ""}
                                  {money(pnl)}
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Import section */}
            <section className="space-y-5">
              <div>
                <h2 className="font-display text-3xl tracking-tight">
                  Import Investments
                </h2>
                <p className="mt-2 text-muted-foreground">
                  Upload your brokerage holdings or transaction history.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 sm:p-7">
                <ImportPanel
                  hasHoldings={holdings.length > 0}
                  onDone={handleImportDone}
                />
              </div>
            </section>

            {/* Transaction summary */}
            <section className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center gap-3">
                  <ArrowDownLeft className="size-5 text-green-600" />
                  <h3 className="font-semibold">Transaction History</h3>
                </div>
                <p className="mt-4 font-display text-3xl">
                  {data?.transactions.length ?? 0}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Imported transactions
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6">
                <div className="flex items-center gap-3">
                  <ArrowUpRight className="size-5 text-primary" />
                  <h3 className="font-semibold">Portfolio Assets</h3>
                </div>
                <p className="mt-4 font-display text-3xl">
                  {holdings.length}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Unique investments held
                </p>
              </div>
            </section>
          </>
        )}

        <footer className="pb-5 text-center text-xs text-muted-foreground">
          Stockwise AI · Investment values depend on the prices in your
          imported file. They are not live market prices.
        </footer>

      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  positive,
  negative,
}: {
  title: string;
  value: string;
  description: string;
  icon: typeof Wallet;
  positive?: boolean;
  negative?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted-foreground">
          {title}
        </p>
        <div className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
          <Icon className="size-5" />
        </div>
      </div>

      <p
        className={`mt-5 break-words font-display text-2xl tracking-tight sm:text-3xl ${
          positive
            ? "text-green-600"
            : negative
              ? "text-destructive"
              : ""
        }`}
      >
        {value}
      </p>

      <p className="mt-2 text-xs text-muted-foreground">
        {description}
      </p>
    </div>
  );
}