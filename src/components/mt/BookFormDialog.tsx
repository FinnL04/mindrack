import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { actions } from "@/lib/mindtrack/store";
import { fileToDataUrl } from "@/lib/mindtrack/image";
import type { Book } from "@/lib/mindtrack/types";
import { BookCover } from "./BookCover";

export function BookFormDialog({
  open,
  onOpenChange,
  book,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  book?: Book;
  onSaved?: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [totalPages, setTotalPages] = useState("");
  const [currentPage, setCurrentPage] = useState("0");
  const [cover, setCover] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(book?.title ?? "");
    setAuthor(book?.author ?? "");
    setTotalPages(book ? String(book.totalPages) : "");
    setCurrentPage(book ? String(book.currentPage) : "0");
    setCover(book?.cover ?? "");
  }, [open, book]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      setCover(await fileToDataUrl(f));
    } catch (err) {
      toast.error((err as Error).message);
    }
    e.target.value = "";
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const tp = Number(totalPages);
    const cp = Number(currentPage || 0);
    if (cp > tp) { toast.error(`Die aktuelle Seite darf nicht größer als ${tp} sein.`); return; }
    try {
      const input = { title, author, cover: cover.trim(), totalPages: tp, currentPage: cp };
      if (book) {
        actions.updateBook(book.id, input);
        toast.success("Buch aktualisiert");
        onSaved?.(book.id);
      } else {
        const id = actions.addBook(input);
        toast.success("Buch zur Bibliothek hinzugefügt");
        onSaved?.(id);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl border-border bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{book ? "Buch bearbeiten" : "Neues Buch"}</DialogTitle>
          <DialogDescription>Titel, Autor und Seitenzahl – das Cover ist optional.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="flex gap-4">
            <div className="w-24 shrink-0">
              <BookCover book={{ title: title || "Titel", author, cover }} />
              <div className="mt-2 flex gap-1">
                <Button type="button" variant="soft" size="sm" className="flex-1" onClick={() => fileRef.current?.click()}>
                  <ImagePlus />
                </Button>
                {cover && (
                  <Button type="button" variant="soft" size="sm" onClick={() => setCover("")} aria-label="Cover entfernen">
                    <X />
                  </Button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
            </div>
            <div className="flex-1 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="b-title">Titel</Label>
                <Input id="b-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Atomic Habits" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b-author">Autor</Label>
                <Input id="b-author" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="James Clear" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-total">Gesamtseiten</Label>
              <Input id="b-total" type="number" inputMode="numeric" min={1} value={totalPages} onChange={(e) => setTotalPages(e.target.value)} placeholder="320" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-current">Aktuelle Seite</Label>
              <Input id="b-current" type="number" inputMode="numeric" min={0} value={currentPage} onChange={(e) => setCurrentPage(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="b-cover">Cover-URL (optional)</Label>
            <Input
              id="b-cover"
              value={cover.startsWith("data:") ? "" : cover}
              onChange={(e) => setCover(e.target.value)}
              placeholder={cover.startsWith("data:") ? "Eigenes Bild hochgeladen" : "https://…"}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" variant="hero">
              {book ? "Speichern" : "Hinzufügen"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
