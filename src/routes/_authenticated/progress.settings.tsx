import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { activityReward, defaultProgressSettings, unitsFor } from "@/lib/mindtrack/progress";
import { selectableCategories } from "@/lib/mindtrack/categories";
import { Card, CategoryIcon, PageHeader, SectionTitle } from "@/components/mt/primitives";
import type { ActivityRewardSettings, ProgressSettings, RewardUnit } from "@/lib/mindtrack/types";

export const Route = createFileRoute("/_authenticated/progress/settings")({
  head: () => ({
    meta: [
      { title: "Progress Settings – MindTrack" },
      { name: "description", content: "XP, Aktivitätsbelohnungen, Level-Kosten, Tageslimits und Zielkonsequenzen individuell einstellen." },
      { property: "og:title", content: "Progress Settings – MindTrack" },
      { property: "og:description", content: "XP, Aktivitätsbelohnungen, Level-Kosten, Tageslimits und Zielkonsequenzen individuell einstellen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProgressSettingsPage,
});

function NumberInput({ id, value, onChange, min = 0, step = 1 }: { id: string; value: number; onChange: (value: number) => void; min?: number; step?: number }) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : "");
  useEffect(() => { if (Number.isFinite(value)) setText(String(value)); }, [value]);
  return <Input id={id} type="number" inputMode="decimal" min={min} step={step} value={text} onChange={(e) => { const next = e.target.value; setText(next); onChange(next.trim() === "" ? Number.NaN : Number(next.replace(",", "."))); }} />;
}

const UNIT_LABEL: Record<RewardUnit, string> = { minutes: "Minuten", pages: "Seiten", books: "Bücher", units: "Einheiten" };

function ProgressSettingsPage() {
  const data = useAppData();
  const [settings, setSettings] = useState<ProgressSettings>(() => structuredClone(data.progress.settings));
  const categories = selectableCategories();
  const patch = (value: Partial<ProgressSettings>) => setSettings((s) => ({ ...s, ...value }));
  const patchActivity = (id: string, value: Partial<ActivityRewardSettings>) => setSettings((s) => ({ ...s, activityRewards: { ...s.activityRewards, [id]: { ...activityReward(s, id), ...value } } }));

  function save() {
    try {
      actions.updateProgressSettings(settings);
      toast.success("Progress Settings gespeichert", { description: "Die neuen Werte gelten nur für zukünftige Einträge." });
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  function resetDefaults() {
    setSettings(defaultProgressSettings());
    toast("Standardwerte übernommen – noch nicht gespeichert", { description: "Prüfe die Werte und tippe anschließend auf „Änderungen speichern“." });
  }

  return (
    <div className="space-y-6 pb-0">
      <Button asChild variant="ghost" className="-ml-3"><Link to="/progress"><ArrowLeft /> Zurück zu Progress</Link></Button>
      <PageHeader title="Progress Settings" subtitle="Passe dein Fortschrittssystem an. Bereits gespeicherte XP, Prozentwerte und Historieneinträge bleiben unverändert." action={<Button variant="soft" onClick={resetDefaults}><RotateCcw /> <span className="hidden sm:inline">Standardwerte</span><span className="sm:hidden">Standard</span></Button>} />

      <Card>
        <SectionTitle>Belohnung pro Aktivität</SectionTitle>
        <p className="mb-5 text-sm text-muted-foreground">Wähle je Kategorie, wonach belohnt wird – Minuten, Einheiten (jede Session zählt als eine Einheit) und beim Lesen auch Seiten oder beendete Bücher. Andere Mengen werden proportional berechnet.</p>
        <div className="space-y-4">
          {categories.map((category) => {
            const reward = activityReward(settings, category.id);
            return (
              <div key={category.id} className="rounded-2xl border border-border bg-surface p-4">
                <div className="mb-4 flex items-center gap-3"><CategoryIcon id={category.id} size="sm" /><div className="min-w-0"><p className="truncate text-sm font-semibold">{category.label}</p><p className="truncate text-xs text-muted-foreground">{category.description}</p></div></div>
                <div className="mb-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Einheit für ${category.label}`}>
                  {unitsFor(category.id).map((unit) => (
                    <button key={unit} type="button" role="radio" aria-checked={reward.unit === unit} onClick={() => patchActivity(category.id, { unit, referenceMinutes: unit === "minutes" ? 30 : unit === "pages" ? 20 : 1 })}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${reward.unit === unit ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}>{UNIT_LABEL[unit]}</button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  <div className="space-y-1.5"><Label htmlFor={`minutes-${category.id}`} className="text-xs">{UNIT_LABEL[reward.unit]}</Label><NumberInput id={`minutes-${category.id}`} min={1} value={reward.referenceMinutes} onChange={(referenceMinutes) => patchActivity(category.id, { referenceMinutes })} /></div>
                  <div className="space-y-1.5"><Label htmlFor={`xp-${category.id}`} className="text-xs">XP</Label><NumberInput id={`xp-${category.id}`} value={reward.xp} onChange={(xp) => patchActivity(category.id, { xp })} /></div>
                  <div className="space-y-1.5"><Label htmlFor={`progress-${category.id}`} className="text-xs">Progress %</Label><NumberInput id={`progress-${category.id}`} step={0.1} value={reward.progressPercent} onChange={(progressPercent) => patchActivity(category.id, { progressPercent })} /></div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <SectionTitle>Tägliche Obergrenzen</SectionTitle>
        <p className="mb-4 text-sm text-muted-foreground">Die Limits gelten für Aktivitäten pro lokalem Kalendertag und verhindern unbegrenztes XP-Farming. Ziel-Boni zählen separat.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="daily-xp">Maximale Aktivitäts-XP pro Tag</Label><NumberInput id="daily-xp" value={settings.dailyXpCap} onChange={(dailyXpCap) => patch({ dailyXpCap })} /></div>
          <div className="space-y-1.5"><Label htmlFor="daily-progress">Maximaler Aktivitäts-Progress pro Tag (%)</Label><NumberInput id="daily-progress" step={0.1} value={settings.dailyProgressCap} onChange={(dailyProgressCap) => patch({ dailyProgressCap })} /></div>
        </div>
      </Card>

      <Card>
        <SectionTitle>XP-Kosten für Levelaufstiege</SectionTitle>
        <p className="mb-4 text-sm text-muted-foreground">Jeder Wert ist der XP-Bedarf nur für diesen Aufstieg, nicht die Gesamt-XP.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {settings.levelCosts.map((cost, index) => <div key={index} className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-end gap-2 rounded-2xl bg-surface p-3"><Label htmlFor={`level-${index}`} className="pb-2.5 text-sm">Level {index + 1} → {index + 2}</Label><NumberInput id={`level-${index}`} min={1} value={cost} onChange={(value) => patch({ levelCosts: settings.levelCosts.map((old, i) => i === index ? value : old) })} /><Button type="button" variant="ghost" size="icon" aria-label={`Kosten für Level ${index + 1} entfernen`} disabled={settings.levelCosts.length === 1} onClick={() => patch({ levelCosts: settings.levelCosts.filter((_, i) => i !== index) })}><Trash2 className="text-destructive" /></Button></div>)}
        </div>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <Button type="button" variant="soft" onClick={() => patch({ levelCosts: [...settings.levelCosts, Math.round((settings.levelCosts.at(-1) ?? 100) * (1 + settings.levelGrowthPercent / 100))] })}><Plus /> Weitere Stufe</Button>
          <div className="min-w-48 flex-1 space-y-1.5"><Label htmlFor="level-growth">Automatische Steigerung danach (%)</Label><NumberInput id="level-growth" step={1} value={settings.levelGrowthPercent} onChange={(levelGrowthPercent) => patch({ levelGrowthPercent })} /></div>
        </div>
      </Card>

      <Card>
        <SectionTitle>Ziele: Bonus und Abzug</SectionTitle>
        <p className="mb-4 text-sm text-muted-foreground">Erreichte Ziele geben zusätzliche XP und Progress. Nur verbindliche, nicht pausierte Ziele können den negativen Prozentwert auslösen – XP werden dabei nie abgezogen.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="goal-xp">Bonus-XP</Label><NumberInput id="goal-xp" value={settings.goalSuccessXp} onChange={(goalSuccessXp) => patch({ goalSuccessXp })} /></div>
          <div className="space-y-1.5"><Label htmlFor="goal-success">Bonus bei Erfolg (%)</Label><NumberInput id="goal-success" step={0.1} value={settings.goalSuccessProgressPercent} onChange={(goalSuccessProgressPercent) => patch({ goalSuccessProgressPercent })} /></div>
          <div className="space-y-1.5"><Label htmlFor="goal-missed">Abzug bei verfehltem Ziel (%)</Label><NumberInput id="goal-missed" step={0.1} value={settings.goalMissPenaltyPercent} onChange={(goalMissPenaltyPercent) => patch({ goalMissPenaltyPercent })} /></div>
        </div>
      </Card>

      <div className="mt-6 rounded-2xl border border-border bg-popover px-4 py-4">
        <Button variant="hero" size="lg" className="w-full" onClick={save}><Save /> Änderungen speichern</Button>
        <p className="mt-2 text-center text-xs text-muted-foreground">Gilt nur für neue Belohnungen und zukünftig abgerechnete Ziele.</p>
      </div>
    </div>
  );
}
