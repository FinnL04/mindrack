import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Loader2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Search = { redirect?: string };

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): Search => (typeof s["redirect"] === "string" ? { redirect: s["redirect"] } : {}),
  head: () => ({
    meta: [
      { title: "Anmelden – MindTrack" },
      { name: "description", content: "Melde dich bei MindTrack an oder erstelle ein Konto, um deine Lernzeit zu erfassen." },
      { property: "og:title", content: "Anmelden – MindTrack" },
      { property: "og:description", content: "Melde dich bei MindTrack an oder erstelle ein Konto." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

/** Only same-origin paths may be used as redirect target. */
function safePath(raw?: string) {
  if (!raw) return "/";
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

function germanError(msg: string) {
  if (/invalid login/i.test(msg)) return "E-Mail oder Passwort ist falsch.";
  if (/email not confirmed/i.test(msg)) return "Bitte bestätige zuerst deine E-Mail über den Link, den wir dir geschickt haben.";
  if (/already registered/i.test(msg)) return "Diese E-Mail ist schon registriert – melde dich an.";
  if (/password/i.test(msg) && /6/.test(msg)) return "Das Passwort braucht mindestens 6 Zeichen.";
  return msg;
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) window.location.replace(safePath(search.redirect));
    });
  }, [search.redirect]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        navigate({ to: safePath(search.redirect), replace: true });
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (data.session) navigate({ to: "/", replace: true });
        else setSent(true);
      }
    } catch (err) {
      toast.error(germanError((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-glow"><TrendingUp className="size-7" /></span>
          <h1 className="font-display text-3xl font-semibold text-foreground">MindTrack</h1>
          <p className="mt-1 text-sm text-muted-foreground">Track your growth. Invest in yourself.</p>
        </div>
        <div className="rounded-3xl border border-border bg-card p-6">
          {sent ? (
            <div className="space-y-3 text-center">
              <h2 className="font-display text-xl font-semibold">Fast geschafft!</h2>
              <p className="text-sm text-muted-foreground">Wir haben dir eine E-Mail an <span className="font-medium text-foreground">{email}</span> geschickt. Klicke auf den Link darin, um dein Konto zu bestätigen.</p>
              <Button variant="soft" className="w-full" onClick={() => { setSent(false); setMode("login"); }}>Zur Anmeldung</Button>
            </div>
          ) : (
            <>
              <div role="tablist" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
                {(["login", "signup"] as const).map((m) => (
                  <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn("rounded-xl py-2 text-sm font-semibold transition-all", mode === m ? "bg-gradient-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {m === "login" ? "Anmelden" : "Registrieren"}
                  </button>
                ))}
              </div>
              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">E-Mail</Label>
                  <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="du@beispiel.de" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Passwort</Label>
                  <Input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mindestens 6 Zeichen" />
                </div>
                <Button type="submit" variant="hero" className="w-full" disabled={busy}>
                  {busy && <Loader2 className="animate-spin" />}
                  {mode === "login" ? "Anmelden" : "Konto erstellen"}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
