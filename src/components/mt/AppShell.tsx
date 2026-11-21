import type { ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { BarChart3, Home, Library, Play, User, Pause } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppDataOrNull } from "@/lib/mindtrack/store";
import { elapsedMs } from "@/lib/mindtrack/logic";
import { formatClock } from "@/lib/mindtrack/format";
import { getCategory } from "@/lib/mindtrack/categories";
import { useNow } from "@/hooks/use-now";
import { CategoryIcon } from "./primitives";
import type { ActiveSession } from "@/lib/mindtrack/types";

const NAV = [
  { to: "/", label: "Dashboard", icon: Home },
  { to: "/library", label: "Bibliothek", icon: Library },
  { to: "/session", label: "Session", icon: Play },
  { to: "/stats", label: "Statistiken", icon: BarChart3 },
  { to: "/profile", label: "Profil", icon: User },
] as const;

function isActive(pathname: string, to: string) {
  return to === "/" ? pathname === "/" || pathname.startsWith("/sessions") : pathname.startsWith(to);
}

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-primary shadow-glow">
        <svg viewBox="0 0 24 24" className="size-5 text-primary-foreground" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 17l5-6 4 4 8-10" />
          <path d="M15 5h5v5" />
        </svg>
      </span>
      <span className="font-display text-lg font-semibold text-foreground">MindTrack</span>
    </Link>
  );
}

function ActivePill({ active }: { active: ActiveSession }) {
  const now = useNow(1000, active.runningSince != null);
  const c = getCategory(active.category);
  return (
    <Link
      to="/session"
      className="animate-fade-up flex items-center gap-3 rounded-2xl border border-border bg-popover/95 py-2 pl-2 pr-4 shadow-glow backdrop-blur-md"
    >
      <CategoryIcon id={active.category} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-xs text-muted-foreground">{active.title || c.label}</p>
        <p className="font-display text-sm font-semibold tabular text-foreground">{formatClock(elapsedMs(active, now))}</p>
      </div>
      {active.runningSince == null ? (
        <Pause className="size-4 text-muted-foreground" />
      ) : (
        <span className="size-2 animate-pulse rounded-full bg-success" />
      )}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const data = useAppDataOrNull();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar px-4 py-6 md:flex">
        <div className="px-2">
          <Logo />
        </div>
        <Link to="/session" className="mt-8">
          <span className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-primary font-semibold text-primary-foreground shadow-glow transition hover:brightness-110">
            <Play className="size-4" fill="currentColor" /> {data?.active ? "Laufende Session" : "Session starten"}
          </span>
        </Link>
        <nav className="mt-6 flex flex-col gap-1">
          {NAV.filter((n) => n.to !== "/session").map((n) => {
            const on = isActive(pathname, n.to);
            return (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  on ? "bg-sidebar-accent text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <n.icon className={cn("size-[18px]", on && "text-primary-glow")} />
                {n.label}
              </Link>
            );
          })}
        </nav>
        <p className="mt-auto px-2 text-xs text-muted-foreground">Track your growth. Invest in yourself.</p>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-background/80 px-5 py-3 backdrop-blur-md md:hidden">
        <Logo />
      </div>

      <main className="md:pl-64">
        <div className="mx-auto w-full max-w-5xl px-5 pb-32 pt-6 md:px-10 md:pb-16 md:pt-10">
          {data ? children : <ShellSkeleton />}
        </div>
      </main>

      {data?.active && pathname !== "/session" && (
        <div className="fixed bottom-24 right-4 z-40 md:bottom-6 md:right-6">
          <ActivePill active={data.active} />
        </div>
      )}

      {/* Mobile bottom nav */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-border bg-sidebar/95 backdrop-blur-md md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pb-2 pt-1.5">
          {NAV.map((n) => {
            const on = isActive(pathname, n.to);
            if (n.to === "/session") {
              return (
                <Link key={n.to} to={n.to} aria-label="Session starten" className="flex flex-col items-center">
                  <span
                    className={cn(
                      "-mt-6 flex size-14 items-center justify-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-glow",
                      data?.active && "animate-pulse-ring",
                    )}
                  >
                    <Play className="size-6" fill="currentColor" />
                  </span>
                  <span className="mt-1 text-[10px] font-semibold text-foreground">Session</span>
                </Link>
              );
            }
            return (
              <Link key={n.to} to={n.to} className="flex flex-col items-center gap-1 py-1.5">
                <n.icon className={cn("size-5", on ? "text-primary-glow" : "text-muted-foreground")} />
                <span className={cn("text-[10px] font-medium", on ? "text-foreground" : "text-muted-foreground")}>{n.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-10 w-48 animate-pulse rounded-xl bg-card" />
      <div className="h-44 animate-pulse rounded-3xl bg-card" />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-24 animate-pulse rounded-2xl bg-card" />
        <div className="h-24 animate-pulse rounded-2xl bg-card" />
      </div>
    </div>
  );
}
