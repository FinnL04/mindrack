import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { getCategory } from "@/lib/mindtrack/categories";
import type { CategoryId } from "@/lib/mindtrack/types";

export function tint(colorVar: string, pct: number): string {
  return `color-mix(in oklab, ${colorVar} ${pct}%, transparent)`;
}

export function CategoryIcon({ id, size = "md", className }: { id: CategoryId; size?: "sm" | "md" | "lg"; className?: string }) {
  const c = getCategory(id);
  const Icon = c.icon;
  const box = size === "sm" ? "size-8 rounded-lg" : size === "lg" ? "size-14 rounded-2xl" : "size-10 rounded-xl";
  const icon = size === "sm" ? "size-4" : size === "lg" ? "size-7" : "size-5";
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center", box, className)}
      style={{ color: c.colorVar, backgroundColor: tint(c.colorVar, 14) }}
    >
      {c.emoji ? <span className={cn("leading-none", size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg")}>{c.emoji}</span> : <Icon className={icon} strokeWidth={2.2} />}
    </span>
  );
}

export function CategoryPill({ id }: { id: CategoryId }) {
  const c = getCategory(id);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold"
      style={{ color: c.colorVar, backgroundColor: tint(c.colorVar, 14) }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: c.colorVar }} />
      {c.label}
    </span>
  );
}

export function ProgressBar({ value, color = "var(--primary)", className }: { value: number; color?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-2", className)}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${v}%`, backgroundColor: color }} />
    </div>
  );
}

export function Card({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={cn("card-surface p-5", className)} style={style}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-base font-semibold text-foreground">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold text-foreground md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card-surface p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-2xl font-semibold tabular text-foreground">{value}</p>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function Delta({ value, suffix }: { value: number | null; suffix: string }) {
  if (value == null) return <span className="text-muted-foreground">Noch kein Vergleich zu {suffix}</span>;
  const up = value >= 0;
  return (
    <span className={cn("font-semibold", up ? "text-success" : "text-destructive")}>
      {up ? "▲" : "▼"} {Math.abs(value)} %<span className="font-normal text-muted-foreground"> im Vergleich zu {suffix}</span>
    </span>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="card-surface flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-accent text-primary-glow">{icon}</div>
      <p className="font-semibold text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
