import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { format } from "date-fns";
import { BookPlus, Check, ChevronLeft, Pause, Play, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { computePagesRead, elapsedMs, validatePages } from "@/lib/mindtrack/logic";
import { formatClock, formatDuration } from "@/lib/mindtrack/format";
import { useNow } from "@/hooks/use-now";
import { CategoryIcon, PageHeader, tint } from "@/components/mt/primitives";
import { BookCover } from "@/components/mt/BookCover";
import { BookFormDialog } from "@/components/mt/BookFormDialog";
import type { ActiveSession, Book, CategoryId } from "@/lib/mindtrack/types";

const CATEGORY_IDS: CategoryId[] = ["lesen", "lernen", "skills", "hoeren", "praxis"];

export const Route = createFileRoute("/session")({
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

function BookPicker({ books, value, onChange }: { books: Book[]; value: string | null; onChange: (id: string | null) => void }) {
  const [adding, setAdding] = useState(false);
  const open = books.filter((b) => b.status !== "completed");
  return (
    <div className="space-y-2">
      <Label>Buch</Label>
      <div className="grid gap-2 sm:grid-cols-2">
        {open.map((b) => (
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
                Seite {b.currentPage} / {b.totalPages}
              </p>
            </div>
          </button>
        ))}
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

function SessionSetup({ category, books, initialBookId, onBack }: { category: CategoryId; books: Book[]; initialBookId?: string | undefined; onBack: () => void }) {
  const c = getCategory(category);
  const firstOpen = books.find((b) => b.status === "reading") ?? books.find((b) => b.status !== "completed");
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
          <div className="flex flex-wrap gap-2 pt-1">
            {c.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTitle(s)}
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground"
              >
                {s}
              </button>
            ))}
          </div>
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

function ManualEntry({ books }: { books: Book[] }) {
  const navigate = useNavigate();
  const [category, setCategory] = useState<CategoryId>("lernen");
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [when, setWhen] = useState(() => format(new Date(Date.now() - 3_600_000), "yyyy-MM-dd'T'HH:mm"));
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("30");
  const [bookId, setBookId] = useState<string | null>(null);
  const book = bookId ? books.find((b) => b.id === bookId) : undefined;
  const [startPage, setStartPage] = useState("");
  const [endPage, setEndPage] = useState("");

  useEffect(() => {
    setStartPage(book ? String(book.currentPage) : "");
    setEndPage(book ? String(book.currentPage) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const durationMs = (Number(hours || 0) * 60 + Number(minutes || 0)) * 60_000;
  const c = getCategory(category);
  const pages = useMemo(() => (book && startPage !== "" && endPage !== "" ? computePagesRead(Number(startPage), Number(endPage)) : null), [book, startPage, endPage]);

  function save() {
    try {
      actions.addManualSession({
        category,
        title,
        note,
        startedAt: new Date(when).getTime(),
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
    <div className="space-y-6">
      <CategoryPicker value={category} onPick={setCategory} />
      <div className="card-surface space-y-5 p-5 md:p-7">
        {category === "lesen" && <BookPicker books={books} value={bookId} onChange={setBookId} />}
        {book ? (
          <div className="grid grid-cols-3 items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="m-sp">Startseite</Label>
              <Input id="m-sp" type="number" min={0} value={startPage} onChange={(e) => setStartPage(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-ep">Endseite</Label>
              <Input id="m-ep" type="number" min={0} max={book.totalPages} value={endPage} onChange={(e) => setEndPage(e.target.value)} />
            </div>
            <div className="rounded-xl bg-surface-2 px-3 py-2">
              <p className="text-xs text-muted-foreground">Gelesen</p>
              <p className="font-display font-semibold tabular">{pages ?? "–"} S.</p>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="m-title">{c.titleLabel}</Label>
            <Input id="m-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.titlePlaceholder} />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-1">
            <Label htmlFor="m-when">Beginn</Label>
            <Input id="m-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-h">Stunden</Label>
            <Input id="m-h" type="number" min={0} value={hours} onChange={(e) => setHours(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-m">Minuten</Label>
            <Input id="m-m" type="number" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="m-note">
            Notiz <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Textarea id="m-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </div>
        <Button variant="hero" size="lg" className="w-full" onClick={save}>
          <Check /> Session speichern
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Vergessen, den Timer zu starten? Trag die Zeit hier nach. <Link to="/sessions" className="text-primary-glow hover:underline">Alle Sessions</Link>
        </p>
      </div>
    </div>
  );
}
