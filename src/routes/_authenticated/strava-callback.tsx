import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/mt/primitives";
import { completeStravaConnect } from "@/lib/mindtrack/strava.functions";
import { STRAVA_STATE_KEY } from "@/lib/mindtrack/strava";

export const Route = createFileRoute("/_authenticated/strava-callback")({
  validateSearch: (search: Record<string, unknown>) => ({
    code: typeof search["code"] === "string" ? search["code"] : "",
    state: typeof search["state"] === "string" ? search["state"] : "",
    error: typeof search["error"] === "string" ? search["error"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Strava verbinden – MindTrack" },
      { name: "description", content: "Schließt die Strava-Anmeldung ab und speichert die Verbindung in deinem Konto." },
      { property: "og:title", content: "Strava verbinden – MindTrack" },
      { property: "og:description", content: "Schließt die Strava-Anmeldung ab und speichert die Verbindung in deinem Konto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StravaCallback,
});

function StravaCallback() {
  const { code, state, error } = Route.useSearch();
  const navigate = useNavigate();
  const complete = useServerFn(completeStravaConnect);
  const [message, setMessage] = useState("Deine Strava-Verbindung wird gespeichert …");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const expected = window.sessionStorage.getItem(STRAVA_STATE_KEY);
    window.sessionStorage.removeItem(STRAVA_STATE_KEY);

    if (error) {
      setMessage("Die Strava-Anmeldung wurde abgebrochen.");
      return;
    }
    if (!code) {
      setMessage("Strava hat keinen Code zurückgegeben. Bitte versuche es erneut.");
      return;
    }
    if (!expected || expected !== state) {
      setMessage("Die Anmeldung konnte nicht geprüft werden. Bitte verbinde Strava erneut.");
      return;
    }

    void complete({ data: { code, state } })
      .then((result) => {
        toast.success(result.athleteName ? `Strava verbunden als ${result.athleteName}` : "Strava verbunden");
        if (window.opener) {
          window.opener.postMessage({ type: "mindtrack-strava-connected" }, window.location.origin);
          window.close();
        } else navigate({ to: "/profile", replace: true });
      })
      .catch((e: unknown) => setMessage((e as Error).message || "Die Verbindung konnte nicht gespeichert werden."));
  }, [code, state, error, navigate, complete]);

  return (
    <div className="space-y-6">
      <PageHeader title="Strava verbinden" subtitle="Einen Moment, deine Verbindung wird in deinem Konto gespeichert." />
      <Card>
        <p className="text-sm text-muted-foreground">{message}</p>
        <div className="mt-4">
          <Button variant="soft" onClick={() => navigate({ to: "/profile", replace: true })}>
            Zurück zum Profil
          </Button>
        </div>
      </Card>
    </div>
  );
}
