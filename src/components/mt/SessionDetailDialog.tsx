import { useEffect, useState } from "react";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { Link } from "@tanstack/react-router";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { getCategory, selectableCategories } from "@/lib/mindtrack/categories";
import { formatDuration } from "@/lib/mindtrack/format";
import { CategoryIcon, CategoryPill } from "./primitives";

function toLocalInput(ms: number) {
  return format(new Date(ms), "yyyy-MM-dd'T'HH:mm");
}

export function SessionDetailDialog({ sessionId, onClose }: { sessionId: string | null; onClose: () => void }) {
  const data = useAppData();
  const session = sessionId ? data.sessions.find((s) => s.id === sessionId) : undefined;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [startedAt, setStartedAt] = useState("");
  const [minutes, setMinutes] = useState("");
  const [startPage, setStartPage] = useState("");
  const [endPage, setEndPage] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    setEditing(false);
    if (!session) return;
    setTitle(session.title);
    setNote(session.note);
    setStartedAt(toLocalInput(session.startedAt));
    setMinutes(String(Math.max(1, Math.round(session.durationMs / 60000))));
    setStartPage(session.startPage != null ? String(session.startPage) : "");
    setEndPage(session.endPage != null ? String(session.endPage) : "");
    setCategory(session.category);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  if (!session) return null;
  const c = getCategory(session.category);
  const book = session.bookId ? data.books.find((b) => b.id === session.bookId) : undefined;
  const hasPages = session.startPage != null && session.endPage != null;
  const willRollBack =
    hasPages &&
    !!book &&
    book.currentPage === session.endPage &&
    !data.sessions.some((x) => x.id !== session.id && x.bookId === book.id && x.endPage != null && x.startedAt > session.startedAt);

  function save() {
    if (!session) return;
    try {
      actions.updateSession(session.id, {
        title,
        note,
        ...(session.category !== "lesen" && category !== session.category ? { category } : {}),
        startedAt: new Date(startedAt).getTime(),
        durationMs: Number(minutes) * 60000,
        ...(hasPages ? { startPage: Number(startPage), endPage: Number(endPage) } : {}),
      });
      toast.success("Session aktualisiert");
      setEditing(false);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  function remove() {
    if (!session) return;
    actions.deleteSession(session.id);
    toast.success("Session gelöscht");
    setConfirmDelete(false);
    onClose();
  }

  return (
    <>
      <Dialog open={!!session} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl border-border bg-popover sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <CategoryIcon id={session.category} size="lg" />
              <div className="min-w-0 text-left">
                <DialogTitle className="truncate font-display text-xl">{session.title || c.label}</DialogTitle>
                <DialogDescription>
                  {format(new Date(session.startedAt), "EEEE, d. MMMM yyyy · HH:mm", { locale: de })} Uhr
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {!editing ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-surface-2 p-4">
                  <p className="text-xs text-muted-foreground">Dauer</p>
                  <p className="mt-1 font-display text-lg font-semibold">{formatDuration(session.durationMs, { short: true })}</p>
                </div>
                <div className="rounded-2xl bg-surface-2 p-4">
                  <p className="text-xs text-muted-foreground">Kategorie</p>
                  <div className="mt-1.5">
                    <CategoryPill id={session.category} />
                  </div>
                </div>
                {hasPages && (
                  <>
                    <div className="rounded-2xl bg-surface-2 p-4">
                      <p className="text-xs text-muted-foreground">Seiten</p>
                      <p className="mt-1 font-display text-lg font-semibold">
                        {session.startPage} → {session.endPage}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-surface-2 p-4">
                      <p className="text-xs text-muted-foreground">Gelesen</p>
                      <p className="mt-1 font-display text-lg font-semibold">{session.pagesRead} Seiten</p>
                    </div>
                  </>
                )}
              </div>
              {(book || session.bookTitle) && (
                <p className="text-sm text-muted-foreground">
                  Buch:{" "}
                  {book ? (
                    <Link to="/library/$bookId" params={{ bookId: book.id }} className="font-semibold text-primary-glow hover:underline" onClick={onClose}>
                      {book.title}
                    </Link>
                  ) : (
                    <span className="text-foreground">{session.bookTitle} (gelöscht)</span>
                  )}
                </p>
              )}
              {session.note && <p className="rounded-2xl bg-surface-2 p-4 text-sm text-foreground">{session.note}</p>}
              {session.manual && <p className="text-xs text-muted-foreground">Manuell nachgetragen</p>}
              <div className="flex gap-2 pt-1">
                <Button variant="soft" className="flex-1" onClick={() => setEditing(true)}>
                  <Pencil /> Bearbeiten
                </Button>
                <Button variant="soft" className="text-destructive" onClick={() => setConfirmDelete(true)} aria-label="Session löschen">
                  <Trash2 />
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {session.category !== "lesen" && (
                <div className="space-y-1.5">
                  <Label htmlFor="s-cat">Kategorie</Label>
                  <select id="s-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-full rounded-xl border border-input bg-surface px-3 text-sm text-foreground">
                    {[...selectableCategories().filter((x) => x.id !== "lesen"), ...(c.archived ? [c] : [])].map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.emoji ? `${x.emoji} ` : ""}
                        {x.label}
                        {x.archived ? " (gelöscht)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="s-title">Titel / Aktivität</Label>
                <Input id="s-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={c.titlePlaceholder} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="s-start">Beginn</Label>
                  <Input id="s-start" type="datetime-local" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="s-min">Dauer (Min)</Label>
                  <Input id="s-min" type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
                </div>
              </div>
              {hasPages && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="s-sp">Startseite</Label>
                    <Input id="s-sp" type="number" min={0} value={startPage} onChange={(e) => setStartPage(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-ep">Endseite</Label>
                    <Input id="s-ep" type="number" min={0} value={endPage} onChange={(e) => setEndPage(e.target.value)} />
                  </div>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="s-note">Notiz</Label>
                <Textarea id="s-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" onClick={() => setEditing(false)}>
                  Abbrechen
                </Button>
                <Button variant="hero" onClick={save}>
                  Speichern
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="rounded-3xl border-border bg-popover">
          <AlertDialogHeader>
            <AlertDialogTitle>Session löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Die Zeit wird aus deinen Statistiken entfernt.
              {willRollBack && book
                ? ` Die Leseposition von „${book.title}“ wird auf Seite ${session.startPage} zurückgesetzt.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Abbrechen</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={remove}>
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
