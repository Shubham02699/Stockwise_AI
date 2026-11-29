import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ImportKind } from "@/lib/portfolio/columns";
import { cn } from "@/lib/utils";

const GUIDES: Record<ImportKind, { broker: string; steps: string[] }[]> = {
  holdings: [
    { broker: "Zerodha", steps: ["Open Console (console.zerodha.com)", "Portfolio → Holdings", "Click Download → choose XLSX or CSV"] },
    { broker: "Groww", steps: ["Profile → Reports", "Pick “Stocks – Holdings statement” or “Mutual funds – Holdings statement”", "Download the Excel file"] },
    { broker: "Angel One", steps: ["Portfolio → Holdings", "Tap the download icon, or Reports → Holdings report", "Save as Excel / CSV"] },
    { broker: "Upstox", steps: ["Portfolio → Holdings", "Click Download, or Reports → Holdings", "Save the Excel / CSV file"] },
  ],
  transactions: [
    { broker: "Zerodha", steps: ["Open Console → Reports → Tradebook", "Choose Equity (or Mutual funds) and a date range", "Click Download → CSV or XLSX"] },
    { broker: "Groww", steps: ["Profile → Reports", "Pick “Stocks – Order history” or “Mutual funds – Transactions”", "Choose dates and download"] },
    { broker: "Angel One", steps: ["Reports → Trade history / Tradebook", "Choose a date range", "Download as Excel / CSV"] },
    { broker: "Upstox", steps: ["Reports → Tradebook", "Choose segment and date range", "Download the file"] },
  ],
};

export function BrokerGuide({ kind }: { kind: ImportKind }) {
  const [open, setOpen] = useState(false);
  const [broker, setBroker] = useState(0);
  const guides = GUIDES[kind];
  const guide = guides[broker] ?? guides[0]!;

  return (
    <div className="rounded-2xl border border-border bg-secondary/40">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left text-sm font-semibold"
        aria-expanded={open}
      >
        Where do I find this file?
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-border px-5 pb-5 pt-4">
          <div className="flex flex-wrap gap-2">
            {guides.map((g, i) => (
              <button
                key={g.broker}
                type="button"
                onClick={() => setBroker(i)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                  i === broker ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50",
                )}
              >
                {g.broker}
              </button>
            ))}
          </div>
          <ol className="mt-4 space-y-2 text-sm">
            {guide.steps.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-card text-[11px] font-bold text-primary">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">Menu names can differ slightly between app versions.</p>
        </div>
      )}
    </div>
  );
}
