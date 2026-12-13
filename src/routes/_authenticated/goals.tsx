import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { CheckCircle2, Pencil, Plus, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { getCategory, selectableCategories } from "@/lib/mindtrack/categories";
import { goalProgress, metricsFor, periodsFor, type GoalInput, type GoalProgress } from "@/lib/mindtrack/goals";
import type { Goal, GoalMetric, GoalPeriod } from "@/lib/mindtrack/types";
import { Card, EmptyState, PageHeader } from "@/components/mt/primitives";

export const Route = createFileRoute("/_authenticated/goals")({
  head: () => ({
    meta: [
      { title: "Ziele – MindTrack" },
      { name: "description", content: "Eigene Lese- und Lernziele setzen und den Fortschritt automatisch verfolgen." },
      { property: "og:title", content: "Ziele – MindTrack" },
      { property: "og:description", content: "Eigene Lese- und Lernziele setzen und den Fortschritt automatisch verfolgen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GoalsPage,
});

export const METRIC_LABEL: Record<GoalMetric, string> = { time: "Zeit", pages: "Seiten", sessions: "Sessions", streak: "Tage in Folge", books: "Beendete Bücher" };
export const PERIOD_LABEL: Record<GoalPeriod, string> = { daily: "Täglich", weekly: "Wöchentlich", monthly: "Monatlich", yearly: "Jährlich", once: "Bis zu einem Datum", open: "Ohne Enddatum" };
type Filter = "all" | "active" | "achieved" | "expired";
const FILTERS: { id: Filter; label: string }[] = [{ id: "all", label: "Alle" }, { id: "active", label: "Aktiv" }, { id: "achieved", label: "Erreicht" }, { id: "expired", label: "Abgelaufen" }];

const fmtNum = (n: number, digits = 0) => n.toLocaleString("de-DE", { maximumFractionDigits: digits });
export function formatGoalValue(g: Goal, v: number): string {
  if (g.metric === "time") return g.timeUnit === "h" ? `${fmtNum(v / 60, 1)} Std` : `${fmtNum(v)} Min`;
  if (g.metric === "pages") return `${fmtNum(v)} Seiten`;
  if (g.metric === "sessions") return `${fmtNum(v)} Sessions`;
  if (g.metric === "books") return `${fmtNum(v)} ${v === 1 ? "Buch" : "Bücher"}`;
  return `${fmtNum(v)} ${v === 1 ? "Tag" : "Tage"}`;
}

function GoalsPage() {
  const data = useAppData();
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const items = useMemo(() => {
    const now = new Date();
    return data.goals.map((g) => ({ g, p: goalProgress(g, data, now) })).sort((a, b) => b.g.createdAt - a.g.createdAt);
  }, [data]);
  const shown = items.filter(({ p }) => filter === "all" || (filter === "active" ? p.status === "active" || p.status === "upcoming" : p.status === filter));

  return (
    <div>
      <PageHeader title="Ziele" subtitle="Dein Fortschritt rechnet sich automatisch aus deinen Sessions." action={<Button variant="hero" onClick={() => setEditing("new")}><Plus /> Neues Ziel</Button>} />
      <div className="mb-5 inline-flex rounded-2xl bg-card p-1">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} className={cn("rounded-xl px-3 py-2 text-sm font-semibold transition-colors", filter === f.id ? "bg-surface-2 text-foreground" : "text-muted-foreground hover:text-foreground")}>
            {f.label} <span className="ml-1 text-xs text-muted-foreground">{f.id === "all" ? items.length : items.filter(({ p }) => (f.id === "active" ? p.status === "active" || p.status === "upcoming" : p.status === f.id)).length}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<Target className="size-6" />} title={items.length === 0 ? "Noch keine Ziele" : "Keine Ziele in dieser Ansicht"} text={items.length === 0 ? "Setz dir z. B. „30 Minuten täglich lesen“ oder „5 Stunden pro Woche lernen“." : "Wähle einen anderen Filter."} action={items.length === 0 ? <Button variant="hero" onClick={() => setEditing("new")}><Plus /> Erstes Ziel anlegen</Button> : undefined} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map(({ g, p }) => <GoalCard key={g.id} goal={g} progress={p} onEdit={() => setEditing(g)} onDelete={() => setDeleting(g)} />)}
        </div>
      )}
      <GoalDialog value={editing} onClose={() => setEditing(null)} />
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="rounded-3xl border-border bg-popover">
          <AlertDialogHeader>
            <AlertDialogTitle>Ziel „{deleting?.name}“ löschen?</AlertDialogTitle>
            <AlertDialogDescription>Nur das Ziel wird gelöscht. Deine Sessions, Bücher und Statistiken bleiben vollständig erhalten.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Abbrechen</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { if (deleting) actions.deleteGoal(deleting.id); toast.success("Ziel gelöscht"); }}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function GoalCard({ goal: g, progress: p, onEdit, onDelete }: { goal: Goal; progress: GoalProgress; onEdit?: () => void; onDelete?: () => void }) {
  const c = g.category === "all" ? null : getCategory(g.category);
  const done = p.status === "achieved";
  const pct = Math.round(p.percent);
  return (
    <Card className={cn("transition-all", done && "ring-1 ring-success/60")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
            {done && <CheckCircle2 className="size-4 shrink-0 text-success" />}
            <span className="truncate">{g.name}</span>
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {PERIOD_LABEL[g.period]} · {METRIC_LABEL[g.metric]} · {c ? <span style={{ color: c.colorVar }}>{c.emoji ? `${c.emoji} ` : ""}{c.label}</span> : "Alle Kategorien"}
          </p>
        </div>
        {(onEdit || onDelete) && (
          <div className="-mr-2 -mt-1 flex shrink-0">
            {onEdit && <Button variant="ghost" size="icon" aria-label="Ziel bearbeiten" onClick={onEdit}><Pencil /></Button>}
            {onDelete && <Button variant="ghost" size="icon" aria-label="Ziel löschen" className="text-destructive" onClick={onDelete}><Trash2 /></Button>}
          </div>
        )}
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p className="font-display text-xl font-semibold tabular text-foreground">{formatGoalValue(g, p.value)} <span className="text-sm font-normal text-muted-foreground">/ {formatGoalValue(g, p.target)}</span></p>
        <span className={cn("text-sm font-semibold tabular", done ? "text-success" : "text-primary-glow")}>{pct} %</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${Math.min(100, p.percent)}%`, background: done ? "var(--success)" : "var(--gradient-primary, var(--primary))" }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {done ? "Ziel erreicht 🎉" : p.status === "expired" ? `Abgelaufen – noch ${formatGoalValue(g, p.remaining)} gefehlt` : p.status === "upcoming" ? `Startet am ${format(new Date(g.startDate!), "d. MMM yyyy", { locale: de })}` : `Noch ${formatGoalValue(g, p.remaining)}`}
        {p.daysLeft != null && p.status !== "expired" && !done && ` · ${p.daysLeft} ${p.daysLeft === 1 ? "Tag" : "Tage"} übrig`}
      </p>
      {g.description && <p className="mt-2 text-xs italic text-muted-foreground">{g.description}</p>}
    </Card>
  );
}

const toInput = (ms: number | null) => (ms == null ? "" : format(new Date(ms), "yyyy-MM-dd"));
const fromInput = (v: string) => {
  if (!v) return null;
  const [y, m, d] = v.split("-").map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1).getTime();
};
const UNIT: Record<GoalMetric, string> = { time: "", pages: "Seiten", sessions: "Sessions", streak: "Tage", books: "Bücher" };

function GoalDialog({ value, onClose }: { value: Goal | "new" | null; onClose: () => void }) {
  const [name, setName] = useState(""), [metric, setMetric] = useState<GoalMetric>("time"), [category, setCategory] = useState("all");
  const [amount, setAmount] = useState(""), [timeUnit, setTimeUnit] = useState<"min" | "h">("min"), [period, setPeriod] = useState<GoalPeriod>("daily");
  const [start, setStart] = useState(""), [end, setEnd] = useState(""), [description, setDescription] = useState(""), [nameTouched, setNameTouched] = useState(false), [busy, setBusy] = useState(false);
  const [binding, setBinding] = useState(false), [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!value) return;
    const g = value === "new" ? null : value;
    setName(g?.name ?? ""); setMetric(g?.metric ?? "time"); setCategory(g?.category ?? "all"); setTimeUnit(g?.timeUnit ?? "min");
    setAmount(g ? String(g.metric === "time" && g.timeUnit === "h" ? g.target / 60 : g.target) : ""); setPeriod(g?.period ?? "daily");
    setStart(toInput(g?.startDate ?? null)); setEnd(toInput(g?.endDate ?? null)); setDescription(g?.description ?? ""); setNameTouched(!!g); setBusy(false);
    setBinding(g?.binding ?? false); setPaused(g?.paused ?? false);
  }, [value]);

  const metrics = metricsFor(category);
  const periods = periodsFor(metric);
  useEffect(() => { if (!metrics.includes(metric)) setMetric(metrics[0]!); }, [category]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!periods.includes(period)) setPeriod(periods[0]!); }, [metric]); // eslint-disable-line react-hooks/exhaustive-deps

  const unitLabel = metric === "time" ? (timeUnit === "h" ? "Stunden" : "Minuten") : UNIT[metric];
  const catLabel = category === "all" ? "" : getCategory(category).label;
  const auto = amount ? `${amount.replace(".", ",")} ${unitLabel} ${catLabel}`.trim() + ` ${({ daily: "täglich", weekly: "pro Woche", monthly: "pro Monat", yearly: "pro Jahr", once: "bis zum Enddatum", open: "insgesamt" } as const)[period]}` : "";
  useEffect(() => { if (!nameTouched) setName(auto); }, [auto, nameTouched]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const n = Number(amount.replace(",", "."));
    const input: GoalInput = {
      name, metric, category, timeUnit, period, description,
      target: metric === "time" ? Math.round(timeUnit === "h" ? n * 60 : n) : n,
      startDate: fromInput(start),
      endDate: period === "once" || period === "open" ? fromInput(end) : null,
      binding,
      paused,
    };
    setBusy(true);
    try {
      if (value === "new") actions.addGoal(input);
      else if (value) actions.updateGoal(value.id, input);
      toast.success(value === "new" ? "Ziel erstellt" : "Ziel gespeichert");
      onClose();
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(false);
    }
  }

  const select = "h-10 w-full rounded-xl border border-input bg-surface px-3 text-sm text-foreground";
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl border-border bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{value === "new" ? "Neues Ziel" : "Ziel bearbeiten"}</DialogTitle>
          <DialogDescription>Der Fortschritt wird automatisch aus deinen Sessions berechnet.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="g-cat">Kategorie</Label>
              <select id="g-cat" className={select} value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="all">Alle Kategorien</option>
                {[...selectableCategories(), ...(category !== "all" && getCategory(category).archived ? [getCategory(category)] : [])].map((c) => (
                  <option key={c.id} value={c.id}>{c.emoji ? `${c.emoji} ` : ""}{c.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="g-metric">Zieltyp</Label>
              <select id="g-metric" className={select} value={metric} onChange={(e) => setMetric(e.target.value as GoalMetric)}>
                {metrics.map((m) => <option key={m} value={m}>{METRIC_LABEL[m]}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="g-amount">Zielwert</Label>
              <Input id="g-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={metric === "time" ? "30" : metric === "pages" ? "20" : "5"} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="g-unit">Einheit</Label>
              {metric === "time" ? (
                <select id="g-unit" className={select} value={timeUnit} onChange={(e) => setTimeUnit(e.target.value as "min" | "h")}>
                  <option value="min">Minuten</option>
                  <option value="h">Stunden</option>
                </select>
              ) : (
                <div id="g-unit" className="flex h-10 items-center rounded-xl bg-surface px-3 text-sm text-muted-foreground">{unitLabel}</div>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-period">Zeitraum</Label>
            <select id="g-period" className={select} value={period} onChange={(e) => setPeriod(e.target.value as GoalPeriod)}>
              {periods.map((p) => <option key={p} value={p}>{PERIOD_LABEL[p]}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="g-start">Startdatum <span className="text-muted-foreground">(optional)</span></Label>
              <Input id="g-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            {(period === "once" || period === "open") && (
              <div className="space-y-1.5">
                <Label htmlFor="g-end">Enddatum {period === "open" && <span className="text-muted-foreground">(optional)</span>}</Label>
                <Input id="g-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} required={period === "once"} />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-2xl bg-surface p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={binding} onChange={(e) => setBinding(e.target.checked)} className="size-4" />
              Verbindlich – kann Fortschritt kosten
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.target.checked)} className="size-4" />
              Pausiert
            </label>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-name">Name</Label>
            <Input id="g-name" value={name} onChange={(e) => { setName(e.target.value); setNameTouched(true); }} placeholder="z. B. 30 Minuten täglich lesen" required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-desc">Beschreibung <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="g-desc" value={description} maxLength={120} onChange={(e) => setDescription(e.target.value)} placeholder="Warum ist dir das wichtig?" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Abbrechen</Button>
            <Button type="submit" variant="hero" disabled={busy}>Speichern</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
