const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const inrCompact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
const num = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

export const formatINR = (v: number) => inr0.format(v);
export const formatPrice = (v: number) => inr2.format(v);
export const formatCompactINR = (v: number) => inrCompact.format(v);
export const formatQty = (v: number) => num.format(v);
export const formatPct = (v: number, signed = false) => `${signed && v > 0 ? "+" : ""}${v.toFixed(1)}%`;
export const formatSignedINR = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${inr0.format(Math.abs(v))}`;
export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
