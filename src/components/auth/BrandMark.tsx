import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="9" className="fill-sun" />
      <rect x="8" y="17" width="4" height="7" rx="1.5" className="fill-forest-deep" />
      <rect x="14" y="12" width="4" height="12" rx="1.5" className="fill-forest-deep" />
      <rect x="20" y="8" width="4" height="16" rx="1.5" className="fill-forest-deep" />
    </svg>
  );
}

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("font-display text-xl font-medium tracking-tight", className)}>
      Stockwise <span className="text-sun">AI</span>
    </span>
  );
}
