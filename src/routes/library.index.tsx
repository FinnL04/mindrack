import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Library, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useAppData } from "@/lib/mindtrack/store";
import { bookProgress } from "@/lib/mindtrack/logic";
import { EmptyState, PageHeader, ProgressBar } from "@/components/mt/primitives";
import { BookCover } from "@/components/mt/BookCover";
import { BookFormDialog } from "@/components/mt/BookFormDialog";
import { StatusBadge } from "@/components/mt/StatusBadge";
import type { BookStatus } from "@/lib/mindtrack/types";

export const Route = createFileRoute("/library/")({
  head: () => ({
    meta: [
      { title: "Bibliothek – MindTrack" },
      { name: "description", content: "Deine persönliche Buchbibliothek mit Lesefortschritt für jedes Buch." },
      { property: "og:title", content: "Bibliothek – MindTrack" },
      { property: "og:description", content: "Deine persönliche Buchbibliothek mit Lesefortschritt für jedes Buch." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LibraryPage,
});

const FILTERS: { id: "all" | BookStatus; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "reading", label: "Am Lesen" },
  { id: "not_started", label: "Noch nicht begonnen" },
  { id: "completed", label: "Abgeschlossen" },
];

function LibraryPage() {
  const data = useAppData();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [q, setQ] = useState("");

  const books = useMemo(() => {
    const query = q.trim().toLowerCase();
    const order: Record<BookStatus, number> = { reading: 0, not_started: 1, completed: 2 };
    return data.books
      .filter((b) => filter === "all" || b.status === filter)
      .filter((b) => !query || b.title.toLowerCase().includes(query) || b.author.toLowerCase().includes(query))
      .sort((a, b) => order[a.status] - order[b.status] || b.createdAt - a.createdAt);
  }, [data.books, filter, q]);

  const counts = useMemo(() => {
    const c = { all: data.books.length, reading: 0, not_started: 0, completed: 0 };
    for (const b of data.books) c[b.status]++;
    return c;
  }, [data.books]);

  return (
    <div>
      <PageHeader
        title="Bibliothek"
        subtitle={`${counts.all} ${counts.all === 1 ? "Buch" : "Bücher"} · ${counts.completed} abgeschlossen`}
        action={
          <Button variant="hero" onClick={() => setAdding(true)}>
            <Plus /> <span className="hidden sm:inline">Buch hinzufügen</span>
          </Button>
        }
      />

      {data.books.length > 0 && (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  filter === f.id ? "border-primary bg-accent text-foreground" : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label} <span className="ml-1 text-xs text-muted-foreground">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Titel oder Autor" className="pl-9" />
          </div>
        </div>
      )}

      {data.books.length === 0 ? (
        <EmptyState
          icon={<Library className="size-6" />}
          title="Deine Bibliothek ist leer"
          text="Füge dein erstes Buch hinzu. Beim Lesen trägst du Start- und Endseite ein – MindTrack rechnet den Fortschritt aus."
          action={
            <Button variant="hero" onClick={() => setAdding(true)}>
              <Plus /> Erstes Buch hinzufügen
            </Button>
          }
        />
      ) : books.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Keine Bücher gefunden.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {books.map((b, i) => (
            <Link
              key={b.id}
              to="/library/$bookId"
              params={{ bookId: b.id }}
              className="card-surface animate-fade-up group flex flex-col p-3 transition-all hover:-translate-y-0.5"
              style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
            >
              <BookCover book={b} className="w-full transition-transform group-hover:scale-[1.01]" />
              <div className="mt-3 flex flex-1 flex-col">
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{b.title}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{b.author || "Unbekannter Autor"}</p>
                <div className="mt-auto pt-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <StatusBadge status={b.status} />
                    <span className="text-xs font-semibold tabular text-foreground">{bookProgress(b)} %</span>
                  </div>
                  <ProgressBar value={bookProgress(b)} color={b.status === "completed" ? "var(--success)" : "var(--cat-lesen)"} className="h-1.5" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <BookFormDialog open={adding} onOpenChange={setAdding} />
    </div>
  );
}
