// Pure money/percent helpers. All money is integer cents.
export function formatMoney(cents: number, currency = "EUR"): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const symbol = currency === "EUR" ? "€" : currency === "USD" ? "$" : `${currency} `;
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${symbol}${whole}.${frac}`;
}

export function formatPercent(p: number): string {
  return `${p}%`;
}

/** "10", "10.5", "10,50" -> cents. Invalid or <= 0 -> null. */
export function parseEurosToCents(input: string): number | null {
  const s = input.trim().replace("€", "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return Number.isFinite(cents) && cents > 0 ? cents : null;
}

export function commissionCents(amountCents: number, percent: number): number {
  return Math.round((amountCents * percent) / 100);
}

export function splitExample(amountCents: number, percent: number): { commissionCents: number; developerCents: number } {
  const c = commissionCents(amountCents, percent);
  return { commissionCents: c, developerCents: amountCents - c };
}

export function progressPercent(raised: number, goal: number): number {
  if (!(goal > 0)) return 0;
  return Math.max(0, Math.min(100, (raised / goal) * 100));
}

export function splitStatusLabel(s: string): string {
  if (s === "split") return "split by CREEM";
  if (s === "calculated") return "calculated, not yet split";
  if (s === "missing") return "no split yet";
  return s;
}
