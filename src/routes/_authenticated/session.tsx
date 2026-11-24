import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { addDays, format, isSameDay, startOfDay } from "date-fns";
import { de } from "date-fns/locale";
import { BookPlus, CalendarDays, Check, ChevronDown, ChevronLeft, Clock, History, Pause, Play, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { CATEGORIES, getCategory } from "@/lib/mindtrack/categories";
import { combineDayAndTime, computePagesRead, elapsedMs, topicSuggestions, validatePages } from "@/lib/mindtrack/logic";
import { formatClock, formatDuration } from "@/lib/mindtrack/format";
import { useNow } from "@/hooks/use-now";
import { CategoryIcon, PageHeader, tint } from "@/components/mt/primitives";
import { BookCover } from "@/components/mt/BookCover";
import { BookFormDialog } from "@/components/mt/BookFormDialog";
import type { ActiveSession, Book, CategoryId } from "@/lib/mindtrack/types";

const CATEGORY_IDS: CategoryId[] = ["lesen", "lernen", "skills", "hoeren", "praxis"];

export const Route = createFileRoute("/_authenticated/session")({
  validateSearch: (search: Record<string, unknown>): { category?: CategoryId; bookId?: string } => {
    const out: { category?: CategoryId; bookId?: string } = {};
    if (typeof search["category"] === "string" && CATEGORY_IDS.includes(search["category"] as CategoryId)) out.category = search["category"] as CategoryId;
    if (typeof search["bookId"] === "string") out.bookId = search["bookId"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "Session – MindTrack" },
      { name: "description", content: "Starte, pausiere und beende Lernsessions mit einem zuverlässigen Timer." },
      { property: "og:title", content: "Session – MindTrack" },
      { property: "og:description", content: "Starte, pausiere und beende Lernsessions mit einem zuverlässigen Timer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SessionPage,
});

function SessionPage() {
  const data = useAppData();
  if (data.active) return <ActiveTimer active={data.active} books={data.books} />;
  return <StartSession books={data.books} />;
}

/* ---------------- Start ---------------- */

function StartSession({ books }: { books: Book[] }) {
  const search = Route.useSearch();
  const [category, setCategory] = useState<CategoryId | null>(search.category ?? null);

  return (
    <div>
      <PageHeader title="Session" subtitle="Wähle, worin du gerade investierst." />
      <Tabs defaultValue="timer">
        <TabsList className="mb-6 h-11 rounded-2xl bg-card p-1">
          <TabsTrigger value="timer" className="rounded-xl px-4 data-[state=active]:bg-surface-2">
            Timer
          </TabsTrigger>
          <TabsTrigger value="manual" className="rounded-xl px-4 data-[state=active]:bg-surface-2">
            Nachtragen
          </TabsTrigger>
        </TabsList>
        <TabsContent value="timer">
          {!category ? (
            <CategoryPicker onPick={setCategory} />
          ) : (
            <SessionSetup key={category} category={category} books={books} initialBookId={search.bookId} onBack={() => setCategory(null)} />
          )}
        </TabsContent>
        <TabsContent value="manual">
          <ManualEntry books={books} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CategoryPicker({ onPick, value }: { onPick: (c: CategoryId) => void; value?: CategoryId }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {CATEGORIES.map((c, i) => (
        <button
          key={c.id}
          type="button"
          onClick={() => onPick(c.id)}
          className={cn(
            "card-surface animate-fade-up group flex flex-col items-start gap-4 p-4 text-left transition-all hover:-translate-y-0.5",
            value === c.id && "ring-2 ring-primary",
          )}
          style={{ animationDelay: `${i * 40}ms`, ...(value === c.id ? { backgroundColor: tint(c.colorVar, 10) } : {}) }}
        >
          <CategoryIcon id={c.id} size="lg" />
          <div>
            <p className="font-display text-base font-semibold text-foreground">{c.label}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{c.description}</p>
          </div>
        </button>
      ))}
    </div>
  );
}

function sortForPicker(books: Book[]): Book[] {
  const rank = (b: Book) => (b.status === "reading" ? 0 : b.wishlisted ? 2 : 1);
  return books.filter((b) => b.status !== "completed").sort((x, y) => rank(x) - rank(y) || y.createdAt - x.createdAt);
}

const PICKER_LIMIT = 4;

function BookPicker({ books, value, onChange }: { books: Book[]; value: string | null; onChange: (id: string | null) => void }) {
  const [adding, setAdding] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [q, setQ] = useState("");
  const open = useMemo(() => sortForPicker(books), [books]);
  const visible = useMemo(() => {
    if (showAll) {
      const query = q.trim().toLowerCase();
      return query ? open.filter((b) => b.title.toLowerCase().includes(query) || b.author.toLowerCase().includes(query)) : open;
    }
    const first = open.slice(0, PICKER_LIMIT);
    const selected = value ? open.find((b) => b.id === value) : undefined;
    // Keep the chosen book visible even if it isn't among the first four.
    return selected && !first.includes(selected) ? [...first.slice(0, PICKER_LIMIT - 1), selected] : first;
  }, [open, showAll, q, value]);
  const hidden = open.length - PICKER_LIMIT;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Buch</Label>
        {showAll && open.length > PICKER_LIMIT && (
          <button type="button" onClick={() => { setShowAll(false); setQ(""); }} className="text-xs font-semibold text-primary-glow hover:underline">
            Weniger anzeigen
          </button>
        )}
      </div>
      {showAll && open.length > 6 && <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buch suchen" className="h-10" />}
      <div className="grid gap-2 sm:grid-cols-2">
        {visible.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => onChange(b.id)}
            className={cn(
              "flex items-center gap-3 rounded-2xl border border-border bg-surface p-2.5 text-left transition-colors hover:bg-surface-2",
              value === b.id && "border-primary bg-accent",
            )}
          >
            <BookCover book={b} className="w-9 rounded-md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{b.title}</p>
              <p className="text-xs text-muted-foreground">
                {b.wishlisted && b.currentPage === 0 ? "Vorgemerkt · " : ""}Seite {b.currentPage} / {b.totalPages}
              </p>
            </div>
          </button>
        ))}
        {!showAll && hidden > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface p-3 text-sm font-semibold text-foreground hover:bg-surface-2 sm:col-span-2"
          >
            <ChevronDown className="size-4" /> Alle Bücher anzeigen ({open.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => onChange(null)}
          className={cn(
            "flex items-center gap-3 rounded-2xl border border-dashed border-border p-3 text-left text-sm text-muted-foreground hover:bg-surface-2",
            value === null && "border-primary text-foreground",
          )}
        >
          Ohne Buch (Artikel, Sonstiges)
        </button>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex items-center gap-2 rounded-2xl border border-dashed border-border p-3 text-sm font-semibold text-primary-glow hover:bg-surface-2"
        >
          <BookPlus className="size-4" /> Neues Buch
        </button>
      </div>
      <BookFormDialog open={adding} onOpenChange={setAdding} onSaved={(id) => onChange(id)} />
    </div>
  );
}

function TopicSuggestions({ category, onPick }: { category: CategoryId; onPick: (t: string) => void }) {
  const { sessions } = useAppData();
  const c = getCategory(category);
  const items = useMemo(() => topicSuggestions(sessions, category, c.suggestions), [sessions, category, c.suggestions]);
  const recent = new Set(topicSuggestions(sessions, category, [], 4).map((t) => t.toLowerCase()));
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {items.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onPick(s)}
          className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
        >
          {recent.has(s.toLowerCase()) && <History className="size-3" />}
          {s}
        </button>
      ))}
    </div>
  );
}

function SessionSetup({ category, books, initialBookId, onBack }: { category: CategoryId; books: Book[]; initialBookId?: string | undefined; onBack: () => void }) {
  const c = getCategory(category);
  const firstOpen = sortForPicker(books)[0];
  const [title, setTitle] = useState("");
  const [bookId, setBookId] = useState<string | null>(
    category === "lesen" ? (initialBookId && books.some((b) => b.id === initialBookId) ? initialBookId : firstOpen?.id ?? null) : null,
  );
  const book = bookId ? books.find((b) => b.id === bookId) : undefined;
  const [startPage, setStartPage] = useState(book ? String(book.currentPage) : "");

  // Suggest the book's current position whenever the book changes.
  useEffect(() => {
    setStartPage(book ? String(book.currentPage) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  function start() {
    try {
      actions.startSession({
        category,
        title,
        bookId: book?.id ?? null,
        startPage: book ? Number(startPage || 0) : null,
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="card-surface animate-fade-up space-y-6 p-5 md:p-7">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Kategorie ändern">
          <ChevronLeft />
        </Button>
        <CategoryIcon id={category} size="lg" />
        <div>
          <p className="font-display text-xl font-semibold text-foreground">{c.label}</p>
          <p className="text-sm text-muted-foreground">{c.description}</p>
        </div>
      </div>

      {category === "lesen" && <BookPicker books={books} value={bookId} onChange={setBookId} />}

      {book ? (
        <div className="space-y-1.5">
          <Label htmlFor="start-page">Startseite</Label>
          <Input
            id="start-page"
            type="number"
            inputMode="numeric"
            min={0}
            max={book.totalPages}
            value={startPage}
            onChange={(e) => setStartPage(e.target.value)}
            className="max-w-40"
          />
          <p className="text-xs text-muted-foreground">Vorgeschlagen: deine letzte Position (Seite {book.currentPage}).</p>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="title">
            {c.titleLabel} <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.titlePlaceholder} />
          <TopicSuggestions category={category} onPick={setTitle} />
        </div>
      )}

      <Button variant="hero" size="xl" className="w-full" onClick={start}>
        <Play fill="currentColor" /> Timer starten
      </Button>
    </div>
  );
}

/* ---------------- Active timer ---------------- */

function ActiveTimer({ active, books }: { active: ActiveSession; books: Book[] }) {
  const running = active.runningSince != null;
  const now = useNow(250, running);
  const ms = elapsedMs(active, now);
  const c = getCategory(active.category);
  const book = active.bookId ? books.find((b) => b.id === active.bookId) : undefined;
  const [finishing, setFinishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  return (
    <div className="mx-auto max-w-xl">
      <div className="hero-surface animate-fade-up flex flex-col items-center px-6 py-10 text-center md:py-14">
        <CategoryIcon id={active.category} size="lg" />
        <p className="mt-4 text-sm font-semibold uppercase tracking-[0.16em]" style={{ color: c.colorVar }}>
          {c.label}
        </p>
        <p className="mt-1 max-w-full truncate text-lg font-semibold text-foreground">{book?.title ?? (active.title || "Freie Session")}</p>
        {book && active.startPage != null && <p className="text-sm text-muted-foreground">ab Seite {active.startPage}</p>}

        <p className={cn("mt-8 font-display text-6xl font-semibold tabular text-foreground md:text-7xl", !running && "opacity-60")}>{formatClock(ms)}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {running ? "Läuft" : "Pausiert"} · gestartet {format(new Date(active.startedAt), "HH:mm")} Uhr
        </p>

        <div className="mt-10 flex items-center gap-4">
          <Button variant="soft" size="icon" className="size-14 rounded-2xl" onClick={() => setDiscarding(true)} aria-label="Session verwerfen">
            <Trash2 className="!size-5" />
          </Button>
          {running ? (
            <Button variant="soft" className="h-20 w-20 rounded-3xl" onClick={actions.pauseSession} aria-label="Pausieren">
              <Pause className="!size-8" fill="currentColor" />
            </Button>
          ) : (
            <Button variant="hero" className="h-20 w-20 rounded-3xl" onClick={actions.resumeSession} aria-label="Fortsetzen">
              <Play className="!size-8" fill="currentColor" />
            </Button>
          )}
          <Button variant="soft" size="icon" className="size-14 rounded-2xl text-success" onClick={() => setFinishing(true)} aria-label="Session beenden">
            <Square className="!size-5" fill="currentColor" />
          </Button>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">Der Timer läuft weiter, auch wenn du die Seite wechselst oder die App schließt.</p>
      </div>

      <FinishDialog open={finishing} onOpenChange={setFinishing} active={active} book={book} elapsed={ms} />

      <AlertDialog open={discarding} onOpenChange={setDiscarding}>
        <AlertDialogContent className="rounded-3xl border-border bg-popover">
          <AlertDialogHeader>
            <AlertDialogTitle>Session verwerfen?</AlertDialogTitle>
            <AlertDialogDescription>Die bisher gemessene Zeit ({formatDuration(ms, { short: true })}) wird nicht gespeichert.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Weitermachen</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                actions.cancelSession();
                toast("Session verworfen");
              }}
            >
              Verwerfen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function FinishDialog({ open, onOpenChange, active, book, elapsed }: { open: boolean; onOpenChange: (o: boolean) => void; active: ActiveSession; book?: Book | undefined; elapsed: number }) {
  const navigate = useNavigate();
  const [endPage, setEndPage] = useState("");
  const [title, setTitle] = useState(active.title);
  const [note, setNote] = useState("");
  const wasRunning = useRef(false);

  useEffect(() => {
    if (open) {
      setEndPage(active.startPage != null ? String(active.startPage) : "");
      setTitle(active.title);
      // Freeze the timer while the user fills in the summary.
      wasRunning.current = active.runningSince != null;
      actions.pauseSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function keepGoing() {
    if (wasRunning.current) actions.resumeSession();
    onOpenChange(false);
  }

  const sp = active.startPage ?? 0;
  const ep = Number(endPage);
  const check = book && endPage !== "" ? validatePages(sp, ep, book.totalPages) : null;
  const pages = check?.ok ? computePagesRead(sp, ep) : null;

  function finish() {
    try {
      const session = actions.finishSession({ endPage: book ? ep : null, title, note });
      toast.success(`Gespeichert: ${formatDuration(session.durationMs, { short: true })} investiert`, {
        description: session.pagesRead != null ? `${session.pagesRead} Seiten gelesen` : undefined,
      });
      onOpenChange(false);
      void navigate({ to: "/" });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) keepGoing();
      }}
    >
      <DialogContent className="rounded-3xl border-border bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Session beenden</DialogTitle>
          <DialogDescription>
            Gemessene Zeit: <span className="font-semibold text-foreground">{formatClock(elapsed)}</span> (Timer pausiert)
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {book ? (
            <>
              <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
                <BookCover book={book} className="w-10 rounded-md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{book.title}</p>
                  <p className="text-xs text-muted-foreground">Startseite {sp}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 items-end gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="end-page">Endseite</Label>
                  <Input id="end-page" type="number" inputMode="numeric" min={sp} max={book.totalPages} value={endPage} onChange={(e) => setEndPage(e.target.value)} autoFocus />
                </div>
                <div className="rounded-xl bg-surface-2 px-3 py-2">
                  <p className="text-xs text-muted-foreground">Gelesene Seiten</p>
                  <p className="font-display text-lg font-semibold tabular">{pages ?? "–"}</p>
                </div>
              </div>
              {check && !check.ok && <p className="text-sm text-destructive">{check.error}</p>}
            </>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="f-title">Titel / Aktivität</Label>
              <Input id="f-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={getCategory(active.category).titlePlaceholder} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="f-note">
              Notiz <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Textarea id="f-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Was hast du mitgenommen?" />
          </div>
          <div className="flex gap-2 pt-1">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={keepGoing}
            >
              Weitermachen
            </Button>
            <Button variant="hero" className="flex-1" onClick={finish} disabled={!!book && !check?.ok}>
              <Check /> Speichern
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------- Manual entry ---------------- */

const DURATION_PRESETS = [15, 30, 45, 60, 90, 120];

function roundedStartTime(now: Date): string {
  const d = new Date(now.getTime() - 60 * 60_000);
  d.setMinutes(Math.floor(d.getMinutes() / 15) * 15, 0, 0);
  return format(d, "HH:mm");
}

function ManualEntry({ books }: { books: Book[] }) {
  const [category, setCategory] = useState<CategoryId | null>(null);
  if (!category) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Wofür möchtest du Zeit nachtragen?</p>
        <CategoryPicker onPick={setCategory} />
      </div>
    );
  }
  return <ManualForm key={category} category={category} books={books} onBack={() => setCategory(null)} />;
}

function ManualForm({ category, books, onBack }: { category: CategoryId; books: Book[]; onBack: () => void }) {
  const navigate = useNavigate();
  const c = getCategory(category);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(() => startOfDay(new Date()));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [time, setTime] = useState(() => roundedStartTime(new Date()));
  const [durationMin, setDurationMin] = useState(30);
  const [custom, setCustom] = useState(false);
  const [bookId, setBookId] = useState<string | null>(category === "lesen" ? (sortForPicker(books)[0]?.id ?? null) : null);
  const book = bookId ? books.find((b) => b.id === bookId) : undefined;
  const [startPage, setStartPage] = useState(book ? String(book.currentPage) : "");
  const [endPage, setEndPage] = useState(book ? String(book.currentPage) : "");

  useEffect(() => {
    setStartPage(book ? String(book.currentPage) : "");
    setEndPage(book ? String(book.currentPage) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const today = startOfDay(new Date());
  const quickDays = [0, 1, 2].map((n) => addDays(today, -n));
  const quickLabels = ["Heute", "Gestern", "Vorgestern"];
  const isQuick = quickDays.some((d) => isSameDay(d, day));
  const startedAt = combineDayAndTime(format(day, "yyyy-MM-dd"), time);
  const durationMs = durationMin * 60_000;
  const endsAt = startedAt + durationMs;
  const inFuture = Number.isFinite(startedAt) && startedAt > Date.now();
  const pages = useMemo(() => (book && startPage !== "" && endPage !== "" ? computePagesRead(Number(startPage), Number(endPage)) : null), [book, startPage, endPage]);
  const h = Math.floor(durationMin / 60), m = durationMin % 60;

  function save() {
    try {
      actions.addManualSession({
        category,
        title,
        note,
        startedAt,
        durationMs,
        bookId: category === "lesen" ? bookId : null,
        startPage: book ? Number(startPage) : null,
        endPage: book ? Number(endPage) : null,
      });
      toast.success(`Nachgetragen: ${formatDuration(durationMs, { short: true })}`);
      void navigate({ to: "/" });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="card-surface animate-fade-up space-y-6 p-5 md:p-7">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label="Kategorie ändern">
          <ChevronLeft />
        </Button>
        <CategoryIcon id={category} size="lg" />
        <div>
          <p className="font-display text-xl font-semibold text-foreground">{c.label} nachtragen</p>
          <p className="text-sm text-muted-foreground">{c.description}</p>
        </div>
      </div>

      {category === "lesen" && <BookPicker books={books} value={bookId} onChange={setBookId} />}
      {book ? (
        <div className="grid grid-cols-3 items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="m-sp">Startseite</Label>
            <Input id="m-sp" type="number" inputMode="numeric" min={0} value={startPage} onChange={(e) => setStartPage(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-ep">Endseite</Label>
            <Input id="m-ep" type="number" inputMode="numeric" min={0} max={book.totalPages} value={endPage} onChange={(e) => setEndPage(e.target.value)} />
          </div>
          <div className="rounded-xl bg-surface-2 px-3 py-2">
            <p className="text-xs text-muted-foreground">Gelesen</p>
            <p className="font-display font-semibold tabular">{pages ?? "–"} S.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <Label htmlFor="m-title">{c.titleLabel}</Label>
          <Input id="m-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.titlePlaceholder} />
          <TopicSuggestions category={category} onPick={setTitle} />
        </div>
      )}

      {/* Wann */}
      <div className="space-y-2">
        <Label className="flex items-center gap-1.5"><CalendarDays className="size-4 text-muted-foreground" /> Tag</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {quickDays.map((d, i) => (
            <button
              key={quickLabels[i]}
              type="button"
              onClick={() => setDay(d)}
              aria-pressed={isSameDay(d, day)}
              className={cn(
                "rounded-2xl border px-3 py-2.5 text-left transition-colors",
                isSameDay(d, day) ? "border-primary bg-accent" : "border-border bg-surface hover:bg-surface-2",
              )}
            >
              <span className="block text-sm font-semibold text-foreground">{quickLabels[i]}</span>
              <span className="block text-xs text-muted-foreground">{format(d, "EE, d. MMM", { locale: de })}</span>
            </button>
          ))}
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-pressed={!isQuick}
                className={cn(
                  "rounded-2xl border px-3 py-2.5 text-left transition-colors",
                  !isQuick ? "border-primary bg-accent" : "border-border bg-surface hover:bg-surface-2",
                )}
              >
                <span className="block text-sm font-semibold text-foreground">{isQuick ? "Anderer Tag" : format(day, "EE, d. MMM", { locale: de })}</span>
                <span className="block text-xs text-muted-foreground">{isQuick ? "Im Kalender wählen" : "Ändern"}</span>
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto rounded-2xl border-border bg-popover p-0" align="end">
              <Calendar
                mode="single"
                locale={de}
                weekStartsOn={1}
                selected={day}
                defaultMonth={day}
                disabled={{ after: today }}
                onSelect={(d) => {
                  if (d) setDay(startOfDay(d));
                  setCalendarOpen(false);
                }}
                className="rounded-2xl bg-popover"
              />
            </PopoverContent>
          </Popover>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,10rem)_1fr]">
        <div className="space-y-2">
          <Label htmlFor="m-time" className="flex items-center gap-1.5"><Clock className="size-4 text-muted-foreground" /> Beginn</Label>
          <Input id="m-time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} className="h-12 text-lg font-semibold tabular" />
        </div>
        <div className="space-y-2">
          <Label>Dauer</Label>
          <div className="flex flex-wrap gap-2">
            {DURATION_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => { setDurationMin(p); setCustom(false); }}
                aria-pressed={!custom && durationMin === p}
                className={cn(
                  "h-12 min-w-16 rounded-2xl border px-3 text-sm font-semibold transition-colors",
                  !custom && durationMin === p ? "border-primary bg-accent text-foreground" : "border-border bg-surface text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                )}
              >
                {formatDuration(p * 60_000, { short: true })}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCustom(true)}
              aria-pressed={custom}
              className={cn(
                "h-12 rounded-2xl border px-3 text-sm font-semibold transition-colors",
                custom ? "border-primary bg-accent text-foreground" : "border-border bg-surface text-muted-foreground hover:bg-surface-2 hover:text-foreground",
              )}
            >
              Eigene
            </button>
          </div>
          {custom && (
            <div className="flex items-end gap-2 pt-1">
              <div className="space-y-1">
                <Label htmlFor="m-h" className="text-xs text-muted-foreground">Stunden</Label>
                <Input id="m-h" type="number" inputMode="numeric" min={0} max={23} value={h} onChange={(e) => setDurationMin(Math.max(0, Math.min(23, Number(e.target.value) || 0)) * 60 + m)} className="w-20" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="m-m" className="text-xs text-muted-foreground">Minuten</Label>
                <Input id="m-m" type="number" inputMode="numeric" min={0} max={59} value={m} onChange={(e) => setDurationMin(h * 60 + Math.max(0, Math.min(59, Number(e.target.value) || 0)))} className="w-20" />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className={cn("rounded-2xl px-4 py-3 text-sm", inFuture ? "bg-destructive/10 text-destructive" : "bg-surface-2 text-foreground")}>
        {inFuture ? (
          "Der Beginn liegt in der Zukunft – wähle eine frühere Uhrzeit."
        ) : Number.isFinite(startedAt) && durationMin > 0 ? (
          <>
            <span className="font-semibold">{format(day, "EEEE, d. MMMM", { locale: de })}</span> · {format(startedAt, "HH:mm")}–{format(endsAt, "HH:mm")} Uhr ·{" "}
            <span className="font-semibold">{formatDuration(durationMs, { short: true })}</span>
          </>
        ) : (
          "Bitte Uhrzeit und Dauer angeben."
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="m-note">
          Notiz <span className="text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="m-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      </div>
      <Button variant="hero" size="lg" className="w-full" onClick={save} disabled={inFuture || !(durationMin > 0) || !Number.isFinite(startedAt)}>
        <Check /> Session speichern
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Vergessen, den Timer zu starten? Trag die Zeit hier nach. <Link to="/sessions" className="text-primary-glow hover:underline">Alle Sessions</Link>
      </p>
    </div>
  );
}
