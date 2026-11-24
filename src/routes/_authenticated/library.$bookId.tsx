import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Bookmark, BookmarkCheck, BookMarked, CheckCircle2, Pencil, Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { actions, useAppData } from "@/lib/mindtrack/store";
import { bookProgress } from "@/lib/mindtrack/logic";
import { formatDuration, formatNumber } from "@/lib/mindtrack/format";
import { totalMs, totalPages } from "@/lib/mindtrack/stats";
import { Card, EmptyState, ProgressBar, SectionTitle } from "@/components/mt/primitives";
import { BookCover } from "@/components/mt/BookCover";
import { BookFormDialog } from "@/components/mt/BookFormDialog";
import { StatusBadge } from "@/components/mt/StatusBadge";
import { SessionRow } from "@/components/mt/SessionRow";
import { SessionDetailDialog } from "@/components/mt/SessionDetailDialog";
import { format } from "date-fns";
import { de } from "date-fns/locale";

export const Route = createFileRoute("/_authenticated/library/$bookId")({
  head: () => ({
    meta: [
      { title: "Buchdetails – MindTrack" },
      { name: "description", content: "Lesefortschritt, Lesesessions und investierte Lesezeit für dieses Buch." },
      { property: "og:title", content: "Buchdetails – MindTrack" },
      { property: "og:description", content: "Lesefortschritt, Lesesessions und investierte Lesezeit für dieses Buch." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BookDetail,
});

function BookDetail() {
  const { bookId } = Route.useParams();
  const data = useAppData();
  const navigate = useNavigate();
  const book = data.books.find((b) => b.id === bookId);
  const [editing, setEditing] = useState(false);
  const [positioning, setPositioning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState("");

  const sessions = useMemo(() => data.sessions.filter((s) => s.bookId === bookId).sort((a, b) => b.startedAt - a.startedAt), [data.sessions, bookId]);

  if (!book) {
    return (
      <EmptyState
        icon={<BookMarked className="size-6" />}
        title="Buch nicht gefunden"
        text="Dieses Buch existiert nicht mehr in deiner Bibliothek."
        action={
          <Button asChild variant="soft">
            <Link to="/library">Zur Bibliothek</Link>
          </Button>
        }
      />
    );
  }

  const progress = bookProgress(book);
  const readMs = totalMs(sessions);

  function savePosition() {
    if (!book) return;
    const p = Number(page);
    if (!Number.isFinite(p) || p < 0 || p > book.totalPages) { toast.error(`Bitte eine Seite zwischen 0 und ${book.totalPages} eingeben.`); return; }
    actions.updateBook(book.id, { currentPage: p });
    toast.success(`Leseposition: Seite ${p}`);
    setPositioning(false);
  }

  return (
    <div className="space-y-8">
      <Link to="/library" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Bibliothek
      </Link>

      <section className="hero-surface flex flex-col gap-6 p-6 sm:flex-row md:p-8">
        <BookCover book={book} className="mx-auto w-40 shrink-0 shadow-glow sm:mx-0 md:w-48" />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={book.status} />
            {book.wishlisted && book.currentPage === 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-primary-glow">
                <BookMarked className="size-3" /> Auf der Merkliste
              </span>
            )}
          </div>
          <h1 className="mt-3 font-display text-3xl font-semibold text-foreground md:text-4xl">{book.title}</h1>
          <p className="mt-1 text-muted-foreground">{book.author || "Unbekannter Autor"}</p>

          <div className="mt-6">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-sm text-muted-foreground">
                Seite <span className="font-semibold text-foreground">{book.currentPage}</span> von {book.totalPages}
              </span>
              <span className="font-display text-2xl font-semibold tabular">{progress} %</span>
            </div>
            <ProgressBar value={progress} color={book.status === "completed" ? "var(--success)" : "var(--cat-lesen)"} className="h-3" />
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {book.status !== "completed" && (
              <Button asChild variant="hero">
                <Link to="/session" search={{ category: "lesen", bookId: book.id }}>
                  <Play fill="currentColor" /> {book.status === "reading" ? "Weiterlesen" : "Lesen starten"}
                </Link>
              </Button>
            )}
            <Button
              variant="soft"
              onClick={() => {
                setPage(String(book.currentPage));
                setPositioning(true);
              }}
            >
              <BookMarked /> Position ändern
            </Button>
            {book.status !== "completed" && (
              <Button
                variant="soft"
                onClick={() => {
                  actions.markBookCompleted(book.id);
                  toast.success("Buch abgeschlossen – stark!");
                }}
              >
                <CheckCircle2 /> Abgeschlossen
              </Button>
            )}
            {book.currentPage === 0 && (
              <Button
                variant="soft"
                onClick={() => {
                  const next = !book.wishlisted;
                  actions.setBookWishlisted(book.id, next);
                  toast.success(next ? "Auf die Merkliste gesetzt" : "Von der Merkliste entfernt");
                }}
              >
                {book.wishlisted ? <BookmarkCheck className="text-primary-glow" /> : <Bookmark />} {book.wishlisted ? "Vorgemerkt" : "Vormerken"}
              </Button>
            )}
            <Button variant="soft" size="icon" onClick={() => setEditing(true)} aria-label="Bearbeiten">
              <Pencil />
            </Button>
            <Button variant="soft" size="icon" className="text-destructive" onClick={() => setDeleting(true)} aria-label="Löschen">
              <Trash2 />
            </Button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Info label="Gesamtseiten" value={formatNumber(book.totalPages)} />
        <Info label="Aktuelle Seite" value={formatNumber(book.currentPage)} />
        <Info label="In Sessions gelesen" value={`${formatNumber(totalPages(sessions))} S.`} />
        <Info label="Lesezeit" value={formatDuration(readMs, { short: true })} />
      </div>

      <div>
        <SectionTitle>Lesesessions ({sessions.length})</SectionTitle>
        {sessions.length === 0 ? (
          <p className="card-surface p-6 text-sm text-muted-foreground">Noch keine Lesesessions für dieses Buch.</p>
        ) : (
          <Card className="p-2">
            {sessions.map((s) => (
              <SessionRow key={s.id} session={s} onClick={() => setOpenId(s.id)} />
            ))}
          </Card>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Hinzugefügt am {format(new Date(book.createdAt), "d. MMMM yyyy", { locale: de })}
          {book.completedAt ? ` · abgeschlossen am ${format(new Date(book.completedAt), "d. MMMM yyyy", { locale: de })}` : ""}
        </p>
      </div>

      <BookFormDialog open={editing} onOpenChange={setEditing} book={book} />
      <SessionDetailDialog sessionId={openId} onClose={() => setOpenId(null)} />

      <Dialog open={positioning} onOpenChange={setPositioning}>
        <DialogContent className="rounded-3xl border-border bg-popover sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Leseposition ändern</DialogTitle>
            <DialogDescription>Ohne Session – zum Beispiel, wenn du ohne Timer gelesen hast.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="pos">Aktuelle Seite (0–{book.totalPages})</Label>
            <Input id="pos" type="number" min={0} max={book.totalPages} value={page} onChange={(e) => setPage(e.target.value)} autoFocus />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPositioning(false)}>
              Abbrechen
            </Button>
            <Button variant="hero" onClick={savePosition}>
              Speichern
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent className="rounded-3xl border-border bg-popover">
          <AlertDialogHeader>
            <AlertDialogTitle>„{book.title}“ löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Das Buch wird aus der Bibliothek entfernt. Deine {sessions.length} Lesesessions bleiben erhalten und zählen weiter in deinen Statistiken.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                actions.deleteBook(book.id);
                toast.success("Buch gelöscht");
                void navigate({ to: "/library" });
              }}
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="card-surface p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-semibold tabular text-foreground">{value}</p>
    </div>
  );
}
