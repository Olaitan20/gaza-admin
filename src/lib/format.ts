const TZ = "Africa/Lagos";

export function formatNaira(n: number | null | undefined): string {
  if (n == null) return "Price on request";
  return "₦" + new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(n);
}

export function lagosDateKey(d = new Date()): string {
  // YYYY-MM-DD in Lagos time
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Normalise a Nigerian/international phone number to digits with country code (no +). */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "234" + d.slice(1);
  if (!/^\d{10,15}$/.test(d)) return null;
  return d;
}

const REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeRef(prefix: string): string {
  let s = "";
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  for (const b of bytes) s += REF_CHARS[b % REF_CHARS.length];
  return `${prefix}-${s}`;
}

