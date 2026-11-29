import { BrainCircuit, TrendingUp } from "lucide-react";
import { BrandMark, BrandName } from "./BrandMark";

// Portfolio history (solid) followed by the AI forecast (dashed).
const history = [62, 58, 64, 60, 68, 66, 74, 71, 79, 76, 84];
const forecast = [84, 88, 86, 93, 97];

function toPoints(values: number[], startIndex: number, total: number) {
  return values
    .map((v, i) => `${((startIndex + i) / (total - 1)) * 400},${120 - (v - 50) * 2.2}`)
    .join(" ");
}

export function BrandPanel() {
  const total = history.length + forecast.length - 1;
  const historyPts = toPoints(history, 0, total);
  const forecastPts = toPoints(forecast, history.length - 1, total);
  const areaPts = `0,120 ${historyPts} ${((history.length - 1) / (total - 1)) * 400},120`;

  return (
    <aside className="relative hidden overflow-hidden bg-forest-gradient text-forest-foreground lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-sun/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 size-96 rounded-full bg-leaf/25 blur-3xl" />

      <div className="relative flex items-center gap-3">
        <BrandMark />
        <BrandName />
      </div>

      <div className="relative max-w-lg animate-rise">
        <h2 className="font-display text-5xl leading-[1.05] tracking-tight xl:text-6xl">
          See where the market moves <em className="text-sun">next.</em>
        </h2>
        <p className="mt-5 max-w-md text-base leading-relaxed text-forest-muted">
          Track your portfolio, get clear insights on every stock, and AI predictions built on
          years of market data.
        </p>

        <div className="relative mt-12">
          <div className="rounded-2xl border border-forest-foreground/10 bg-forest-foreground/5 p-6 backdrop-blur-sm">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-sm text-forest-muted">Portfolio value</p>
                <p className="mt-1 font-display text-3xl tracking-tight">₹12,48,320</p>
              </div>
              <span className="flex items-center gap-1 text-sm font-semibold text-sun">
                <TrendingUp className="size-4" /> +2.4% today
              </span>
            </div>
            <svg viewBox="0 0 400 120" className="mt-5 h-28 w-full overflow-visible" aria-hidden="true">
              <polygon points={areaPts} className="fill-forest-foreground/10" />
              <polyline
                points={historyPts}
                fill="none"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                className="stroke-forest-foreground/70"
              />
              <polyline
                points={forecastPts}
                fill="none"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                strokeLinecap="round"
                className="stroke-sun"
              />
            </svg>
            <div className="mt-3 flex gap-5 text-xs text-forest-muted">
              <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-forest-foreground/70" /> Actual</span>
              <span className="flex items-center gap-2"><span className="h-0.5 w-4 bg-sun" /> AI forecast</span>
            </div>
          </div>

          <div className="absolute -right-6 -top-10 animate-drift rounded-xl bg-card px-4 py-3 text-card-foreground shadow-card">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <BrainCircuit className="size-3.5" /> AI prediction · 5 days
            </div>
            <p className="mt-1 text-sm font-medium">
              INFY <span className="text-primary">▲ 4.2%</span>
              <span className="text-muted-foreground"> · 78% confidence</span>
            </p>
          </div>
        </div>
      </div>

      <p className="relative text-xs text-forest-muted">
        © {new Date().getFullYear()} Stockwise AI · Predictions are estimates, not financial advice.
      </p>
    </aside>
  );
}
