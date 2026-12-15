import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Activity, Link2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/mt/primitives";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { disconnectStrava, getStravaStatus, importStravaActivities, startStravaConnect } from "@/lib/mindtrack/strava.functions";
import { filterNewActivities, STRAVA_STATE_KEY } from "@/lib/mindtrack/strava";

const RANGES = [
  { days: 7, label: "7 Tage" },
  { days: 30, label: "30 Tage" },
  { days: 90, label: "3 Monate" },
  { days: 365, label: "1 Jahr" },
];

type Status = { configured: boolean; connected: boolean; athleteName: string | null };

/** Connects the signed-in account's own Strava and imports its activities as Fitness sessions. */
export function StravaCard() {
  const data = useAppData();
  const [status, setStatus] = useState<Status | null>(null);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState<"" | "connect" | "import" | "disconnect">("");

  useEffect(() => {
    let alive = true;
    void getStravaStatus()
      .then((s) => {
        if (alive) setStatus(s);
      })
      .catch(() => {
        if (alive) setStatus({ configured: false, connected: false, athleteName: null });
      });
    return () => {
      alive = false;
    };
  }, []);

  async function connect() {
    setBusy("connect");
    try {
      const state = crypto.randomUUID();
      window.sessionStorage.setItem(STRAVA_STATE_KEY, state);
      const { authorizationUrl } = await startStravaConnect({ data: { state } });
      window.location.assign(authorizationUrl);
    } catch (e) {
      toast.error((e as Error).message);
      window.sessionStorage.removeItem(STRAVA_STATE_KEY);
      setBusy("");
    }
  }

  async function importActivities() {
    setBusy("import");
    try {
      const result = await importStravaActivities({ data: { days } });
      if (!result.connected) {
        toast.error("Strava ist nicht verbunden.");
        return;
      }
      const fresh = filterNewActivities(result.activities, data.sessions);
      if (fresh.length === 0) {
        toast.info("Keine neuen Aktivitäten in diesem Zeitraum.");
        return;
      }
      const added = actions.importStravaSessions(fresh);
      toast.success(`${added} ${added === 1 ? "Aktivität" : "Aktivitäten"} importiert`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    try {
      await disconnectStrava();
      setStatus({ configured: true, connected: false, athleteName: null });
      toast.success("Strava getrennt");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <Card>
      <SectionTitle>Strava</SectionTitle>
      {!status ? (
        <p className="text-sm text-muted-foreground">Verbindung wird geprüft …</p>
      ) : !status.configured ? (
        <p className="text-sm text-muted-foreground">
          Strava ist noch nicht eingerichtet. Sobald die Zugangsdaten hinterlegt sind, kannst du dein Strava-Konto hier verbinden.
        </p>
      ) : !status.connected ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Verbinde dein Strava-Konto. Deine Trainingseinheiten kommen danach als Fitness-Sessions in MindTrack an.
          </p>
          <Button variant="hero" onClick={connect} disabled={busy !== ""} className="w-full sm:w-auto">
            <Link2 /> {busy === "connect" ? "Wird geöffnet …" : "Strava verbinden"}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Verbunden als <span className="font-medium text-foreground">{status.athleteName || "dein Strava-Konto"}</span>.
          </p>
          <div className="flex flex-wrap gap-2">
            {RANGES.map((r) => (
              <Button
                key={r.days}
                type="button"
                variant={days === r.days ? "hero" : "soft"}
                aria-pressed={days === r.days}
                onClick={() => setDays(r.days)}
                className="rounded-xl px-3 py-1.5 text-xs"
              >
                {r.label}
              </Button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button variant="hero" onClick={importActivities} disabled={busy !== ""} className="w-full sm:w-auto">
              <Activity /> {busy === "import" ? "Wird geladen …" : "Aktivitäten importieren"}
            </Button>
            <Button variant="soft" onClick={disconnect} disabled={busy !== ""} className="w-full sm:w-auto">
              <Unlink /> {busy === "disconnect" ? "Wird getrennt …" : "Trennen"}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
