import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BookMarked, Library, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useAppData } from "@/lib/mindtrack/store";
import { bookProgress } from "@/lib/mindtrack/logic";
import { EmptyState, PageHeader, ProgressBar } from "@/components/mt/primitives";
import { BookCover } from "@/components/mt/BookCover";
import { BookFormDialog } from "@/components/mt/BookFormDialog";
import { StatusBadge } from "@/components/mt/StatusBadge";
import type { Book, BookStatus } from "@/lib/mindtrack/types";

export const Route = createFileRoute("/_authenticated/library/")({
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

type FilterId = "all" | BookStatus | "wishlist";
const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "reading", label: "Am Lesen" },
  { id: "wishlist", label: "Merkliste" },
  { id: "not_started", label: "Noch nicht begonnen" },
  { id: "completed", label: "Abgeschlossen" },
];
const isWish = (b: { wishlisted?: boolean | undefined; currentPage: number }) => b.wishlisted === true && b.currentPage === 0;
function matchesFilter(b: Book, f: FilterId) {
  if (f === "all") return true;
  if (f === "wishlist") return isWish(b);
  if (f === "not_started") return b.status === "not_started" && !isWish(b);
  return b.status === f;
}

function LibraryPage() {
  const data = useAppData();
  const [adding, setAdding] = useState<null | "read" | "wish">(null);
  const [filter, setFilter] = useState<FilterId>("all");
  const [q, setQ] = useState("");

  const books = useMemo(() => {
    const query = q.trim().toLowerCase();
    const order = (b: Book) => (b.status === "reading" ? 0 : isWish(b) ? 2 : b.status === "not_started" ? 1 : 3);
    return data.books
      .filter((b) => matchesFilter(b, filter))
      .filter((b) => !query || b.title.toLowerCase().includes(query) || b.author.toLowerCase().includes(query))
      .sort((a, b) => order(a) - order(b) || b.createdAt - a.createdAt);
  }, [data.books, filter, q]);

  const counts = useMemo(() => {
    const c: Record<FilterId, number> = { all: 0, reading: 0, not_started: 0, completed: 0, wishlist: 0 };
    for (const b of data.books) for (const f of FILTERS) if (matchesFilter(b, f.id)) c[f.id]++;
    return c;
  }, [data.books]);

  return (
    <div>
      <PageHeader
        title="Bibliothek"
        subtitle={`${counts.all} ${counts.all === 1 ? "Buch" : "Bücher"} · ${counts.completed} abgeschlossen`}
        action={
          <div className="flex gap-2">
            <Button variant="soft" onClick={() => setAdding("wish")} aria-label="Buch vormerken">
              <BookMarked /> <span className="hidden sm:inline">Vormerken</span>
            </Button>
            <Button variant="hero" onClick={() => setAdding("read")} aria-label="Buch hinzufügen">
              <Plus /> <span className="hidden sm:inline">Buch hinzufügen</span>
            </Button>
          </div>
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
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="hero" onClick={() => setAdding("read")}>
                <Plus /> Erstes Buch hinzufügen
              </Button>
              <Button variant="soft" onClick={() => setAdding("wish")}>
                <BookMarked /> Buch vormerken
              </Button>
            </div>
          }
        />
      ) : books.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{filter === "wishlist" && !q ? "Noch nichts vorgemerkt. Tippe auf „Vormerken“, um Bücher für später zu sammeln." : "Keine Bücher gefunden."}</p>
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
                    {isWish(b) ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-primary-glow">
                        <BookMarked className="size-3" /> Vorgemerkt
                      </span>
                    ) : (
                      <StatusBadge status={b.status} />
                    )}
                    <span className="text-xs font-semibold tabular text-foreground">{bookProgress(b)} %</span>
                  </div>
                  <ProgressBar value={bookProgress(b)} color={b.status === "completed" ? "var(--success)" : "var(--cat-lesen)"} className="h-1.5" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <BookFormDialog open={adding != null} onOpenChange={(o) => !o && setAdding(null)} defaultWishlisted={adding === "wish"} />
    </div>
  );
}
