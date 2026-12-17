import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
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
  const { user } = getRouteApi("/_authenticated").useRouteContext();
  const fetchStatus = useServerFn(getStravaStatus);
  const startConnection = useServerFn(startStravaConnect);
  const fetchActivities = useServerFn(importStravaActivities);
  const removeConnection = useServerFn(disconnectStrava);
  const statusQuery = useQuery({ queryKey: ["strava-status", user.id], queryFn: () => fetchStatus() });
  const status: Status | undefined = statusQuery.data;
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState<"" | "connect" | "import" | "disconnect">("");


  async function connect() {
    if (window.location.origin !== "https://mindrack.lovable.app") {
      toast.info("Bitte verbinde Strava auf mindrack.lovable.app, nachdem die Änderungen veröffentlicht wurden.");
      return;
    }
    setBusy("connect");
    const popup = window.open("", "mindtrack-strava", "width=600,height=750");
    if (!popup) { setBusy(""); toast.error("Bitte erlaube Pop-up-Fenster für die Strava-Anmeldung."); return; }
    try {
      const state = crypto.randomUUID();
      window.sessionStorage.setItem(STRAVA_STATE_KEY, state);
      const { authorizationUrl, state: signedState } = await startConnection({ data: { state } });
      window.sessionStorage.setItem(STRAVA_STATE_KEY, signedState);
      popup.sessionStorage.setItem(STRAVA_STATE_KEY, signedState);
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin || event.source !== popup || event.data?.type !== "mindtrack-strava-connected") return;
        window.removeEventListener("message", onMessage);
        window.clearInterval(timer);
        setBusy("");
        void statusQuery.refetch();
        toast.success("Strava verbunden");
      };
      window.addEventListener("message", onMessage);
      const timer = window.setInterval(() => {
        if (!popup.closed) return;
        window.clearInterval(timer);
        window.removeEventListener("message", onMessage);
        setBusy("");
      }, 500);
      popup.location.assign(authorizationUrl);
    } catch (e) {
      popup.close();
      toast.error((e as Error).message);
      window.sessionStorage.removeItem(STRAVA_STATE_KEY);
      setBusy("");
    }
  }

  async function importActivities() {
    setBusy("import");
    try {
      const result = await fetchActivities({ data: { days } });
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
      await removeConnection();
      await statusQuery.refetch();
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
      {statusQuery.isError ? (
        <div><p className="text-sm text-destructive">Die Strava-Verbindung konnte nicht geprüft werden.</p><Button variant="soft" onClick={() => void statusQuery.refetch()}>Erneut prüfen</Button></div>
      ) : !status ? (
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
