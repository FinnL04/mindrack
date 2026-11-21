import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { Camera, Download, Upload, Trash2, Cloud, ScanBarcode, Sparkles, Tags, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { fileToDataUrl } from "@/lib/mindtrack/image";
import { formatHours, formatNumber } from "@/lib/mindtrack/format";
import { totalMs } from "@/lib/mindtrack/stats";
import { Card, PageHeader, SectionTitle } from "@/components/mt/primitives";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profil – MindTrack" },
      { name: "description", content: "Name, Wochenziel und deine Daten in MindTrack verwalten." },
      { property: "og:title", content: "Profil – MindTrack" },
      { property: "og:description", content: "Name, Wochenziel und deine Daten in MindTrack verwalten." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});

const PLANNED = [
  { icon: Cloud, title: "Konto & Cloud-Sync", text: "Daten auf mehreren Geräten synchronisieren." },
  { icon: ScanBarcode, title: "Barcode-Scanner", text: "Bücher per ISBN-Scan hinzufügen." },
  { icon: Tags, title: "Eigene Kategorien", text: "Kategorien individuell anlegen." },
  { icon: Sparkles, title: "KI-Auswertung", text: "Persönliche Analysen und Lernempfehlungen." },
];

function ProfilePage() {
  const data = useAppData();
  const [name, setName] = useState(data.profile.name);
  const [goalH, setGoalH] = useState(String(data.profile.weeklyGoalMinutes / 60));
  const [resetting, setResetting] = useState(false);
  const avatarRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(data.profile.name);
    setGoalH(String(data.profile.weeklyGoalMinutes / 60));
  }, [data.profile.name, data.profile.weeklyGoalMinutes]);

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const g = Number(goalH.replace(",", "."));
    if (!Number.isFinite(g) || g < 0 || g > 168) { toast.error("Wochenziel zwischen 0 und 168 Stunden."); return; }
    actions.updateProfile({ name: name.trim(), weeklyGoalMinutes: Math.round(g * 60) });
    toast.success("Profil gespeichert");
  }

  async function onAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      actions.updateProfile({ avatar: await fileToDataUrl(f, 200) });
      toast.success("Profilbild aktualisiert");
    } catch (err) {
      toast.error((err as Error).message);
    }
    e.target.value = "";
  }

  function exportData() {
    const blob = new Blob([actions.exportJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mindtrack-export-${format(new Date(), "yyyy-MM-dd")}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Export heruntergeladen");
  }

  async function importData(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      actions.importJson(await f.text());
      toast.success("Daten importiert");
    } catch {
      toast.error("Die Datei konnte nicht gelesen werden.");
    }
    e.target.value = "";
  }

  const initials = (data.profile.name.trim() || "Du")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6">
      <PageHeader title="Profil" subtitle="Persönliche Einstellungen und deine Daten." />

      <section className="hero-surface flex items-center gap-5 p-6">
        <button type="button" onClick={() => avatarRef.current?.click()} className="group relative shrink-0" aria-label="Profilbild ändern">
          {data.profile.avatar ? (
            <img src={data.profile.avatar} alt="Profilbild" className="size-20 rounded-3xl object-cover" />
          ) : (
            <span className="flex size-20 items-center justify-center rounded-3xl bg-gradient-primary font-display text-2xl font-semibold text-primary-foreground">{initials}</span>
          )}
          <span className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-xl border border-border bg-popover text-foreground">
            <Camera className="size-4" />
          </span>
        </button>
        <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={onAvatar} />
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-semibold">{data.profile.name || "Dein Name"}</p>
          <p className="text-sm text-muted-foreground">
            Dabei seit {format(new Date(data.profile.createdAt), "MMMM yyyy", { locale: de })} · {formatHours(totalMs(data.sessions))} Std investiert ·{" "}
            {formatNumber(data.sessions.length)} Sessions
          </p>
        </div>
      </section>

      <Card>
        <SectionTitle>Einstellungen</SectionTitle>
        <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Name</Label>
            <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Wie sollen wir dich nennen?" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-goal">Wochenziel (Stunden)</Label>
            <Input id="p-goal" type="number" min={0} max={168} step={0.5} value={goalH} onChange={(e) => setGoalH(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="hero">
              Speichern
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <SectionTitle>Deine Daten</SectionTitle>
        <p className="mb-4 text-sm text-muted-foreground">
          Alle Daten werden aktuell nur auf diesem Gerät gespeichert. Mit einem Export sicherst du sie oder überträgst sie auf ein anderes Gerät.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={exportData}>
            <Download /> Exportieren
          </Button>
          <Button variant="soft" onClick={() => importRef.current?.click()}>
            <Upload /> Importieren
          </Button>
          <Button variant="soft" className="text-destructive" onClick={() => setResetting(true)}>
            <Trash2 /> Alle Daten löschen
          </Button>
          <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={importData} />
        </div>
      </Card>

      <Card>
        <SectionTitle>In Planung</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          {PLANNED.map((p) => (
            <div key={p.title} className="flex items-start gap-3 rounded-2xl border border-dashed border-border p-4 opacity-80">
              <p.icon className="mt-0.5 size-5 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  {p.title}
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <Lock className="size-3" /> Noch nicht verfügbar
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{p.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <AlertDialog open={resetting} onOpenChange={setResetting}>
        <AlertDialogContent className="rounded-3xl border-border bg-popover">
          <AlertDialogHeader>
            <AlertDialogTitle>Alle Daten löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Alle {data.sessions.length} Sessions, {data.books.length} Bücher und dein Profil werden unwiderruflich gelöscht. Exportiere vorher, wenn du sie behalten willst.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                actions.resetAll();
                toast.success("Alle Daten gelöscht");
              }}
            >
              Endgültig löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
