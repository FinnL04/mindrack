const MIN = 60_000;

export function formatDuration(ms: number, opts: { short?: boolean } = {}): string {
  const totalMin = Math.floor(Math.max(0, ms) / MIN);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (opts.short) {
    if (h === 0) return `${m} Min`;
    return m === 0 ? `${h} Std` : `${h} Std ${m} Min`;
  }
  if (h === 0) return `${m} ${m === 1 ? "Minute" : "Minuten"}`;
  const hs = `${h} ${h === 1 ? "Stunde" : "Stunden"}`;
  return m === 0 ? hs : `${hs} ${m} ${m === 1 ? "Minute" : "Minuten"}`;
}

export function formatProfileTime(ms: number): string {
  const totalMinutes = Math.floor(Math.max(0, ms) / MIN);
  if (totalMinutes < 60) return `${totalMinutes} ${totalMinutes === 1 ? "Minute" : "Minuten"}`;
  const hours = Math.floor(totalMinutes / 60);
  return `${hours} ${hours === 1 ? "Stunde" : "Stunden"}`;
}

export function formatHM(ms: number): string {
  const totalMin = Math.floor(Math.max(0, ms) / MIN);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatHours(ms: number): string {
  const totalMinutes = Math.floor(Math.max(0, ms) / MIN);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return m === 0 ? `${h} Std` : `${h} Std ${m.toString().padStart(2, "0")} Min`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString("de-DE");
}

export function greeting(date: Date): string {
  const h = date.getHours();
  if (h >= 5 && h < 11) return "Guten Morgen";
  if (h >= 11 && h < 17) return "Guten Tag";
  if (h >= 17 && h < 22) return "Guten Abend";
  return "Gute Nacht";
}
