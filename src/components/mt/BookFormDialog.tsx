import { useEffect, useRef, useState } from "react";
import { BookMarked, BookOpen, Check, ImagePlus, Link2, Loader2, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { actions } from "@/lib/mindtrack/store";
import { fileToDataUrl } from "@/lib/mindtrack/image";
import { coverOptions, normalizeCoverUrl, pagesFor, searchBooks, type BookSuggestion } from "@/lib/mindtrack/bookSearch";
import type { Book } from "@/lib/mindtrack/types";
import { BookCover } from "./BookCover";

export function BookFormDialog({
  open,
  onOpenChange,
  book,
  onSaved,
  defaultWishlisted = false,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  book?: Book;
  onSaved?: (id: string) => void;
  defaultWishlisted?: boolean;
}) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [totalPages, setTotalPages] = useState("");
  const [currentPage, setCurrentPage] = useState("0");
  const [cover, setCover] = useState("");
  const [coverLink, setCoverLink] = useState("");
  const [coverError, setCoverError] = useState("");
  const [wishlisted, setWishlisted] = useState(false);
  const [suggestions, setSuggestions] = useState<BookSuggestion[]>([]);
  const [covers, setCovers] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const picked = useRef(false);

  useEffect(() => {
    if (!open) return;
    setTitle(book?.title ?? "");
    setAuthor(book?.author ?? "");
    setTotalPages(book ? String(book.totalPages) : "");
    setCurrentPage(book ? String(book.currentPage) : "0");
    setCover(book?.cover ?? "");
    setCoverLink(book?.cover && !book.cover.startsWith("data:") ? book.cover : "");
    setCoverError("");
    setWishlisted(book ? (book.wishlisted ?? false) : defaultWishlisted);
    setSuggestions([]);
    setCovers([]);
    setSearchError("");
    setShowSuggestions(false);
    picked.current = !!book;
  }, [open, book, defaultWishlisted]);

  // Live web suggestions while typing the title.
  useEffect(() => {
    if (!open || picked.current || title.trim().length < 3) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const found = await searchBooks(title, controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(found);
          setShowSuggestions(true);
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setSuggestions([]);
          setSearchError("Buchsuche gerade nicht erreichbar – du kannst alles selbst eintragen.");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, title]);

  function chooseSuggestion(item: BookSuggestion) {
    picked.current = true;
    setTitle(item.title);
    setAuthor(item.author);
    const pages = pagesFor(suggestions, item);
    if (pages > 0) setTotalPages(String(pages));
    if (item.cover) {
      setCover(item.cover);
      setCoverLink(item.cover);
      setCoverError("");
    }
    setCovers(coverOptions(suggestions, item.title));
    setShowSuggestions(false);
  }

  function pickCover(url: string) {
    setCover(url);
    setCoverLink(url);
    setCoverError("");
  }

  function applyCoverLink(raw: string) {
    setCoverLink(raw);
    if (!raw.trim()) {
      if (!cover.startsWith("data:")) setCover("");
      setCoverError("");
      return;
    }
    const url = normalizeCoverUrl(raw);
    if (!url) {
      setCoverError("Das sieht nicht wie ein Link aus.");
      return;
    }
    setCoverError("");
    setCover(url);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      setCover(await fileToDataUrl(f));
      setCoverLink("");
      setCoverError("");
    } catch (err) {
      toast.error((err as Error).message);
    }
    e.target.value = "";
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const tp = Number(totalPages),
      cp = wishlisted ? 0 : Number(currentPage || 0);
    if (cp > tp) {
      toast.error(`Die aktuelle Seite darf nicht größer als ${tp} sein.`);
      return;
    }
    try {
      const input = { title, author, cover: coverError ? (book?.cover ?? "") : cover.trim(), totalPages: tp, currentPage: cp, wishlisted };
      if (book) {
        actions.updateBook(book.id, input);
        toast.success("Buch aktualisiert");
        onSaved?.(book.id);
      } else {
        const id = actions.addBook(input);
        toast.success(wishlisted ? "Buch vorgemerkt" : "Buch zur Bibliothek hinzugefügt");
        onSaved?.(id);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  const canWishlist = !book || book.currentPage === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-3xl border-border bg-popover sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{book ? "Buch bearbeiten" : wishlisted ? "Buch vormerken" : "Neues Buch"}</DialogTitle>
          <DialogDescription>Tippe Titel, Autor oder ISBN – Vorschläge aus Google Books, Open Library und Apple Books kommen automatisch.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="min-w-0 space-y-4">
          {canWishlist && (
            <div role="radiogroup" aria-label="Wofür ist das Buch?" className="grid grid-cols-2 gap-2">
              {[
                { on: false, icon: BookOpen, title: "Ich lese es", text: "In meine Bibliothek" },
                { on: true, icon: BookMarked, title: "Vormerken", text: "Will ich noch lesen" },
              ].map((o) => (
                <button
                  key={o.title}
                  type="button"
                  role="radio"
                  aria-checked={wishlisted === o.on}
                  onClick={() => setWishlisted(o.on)}
                  className={cn(
                    "relative flex items-center gap-3 rounded-2xl border p-3 text-left transition-all",
                    wishlisted === o.on ? "border-primary bg-accent shadow-glow" : "border-border bg-surface hover:bg-surface-2",
                  )}
                >
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", wishlisted === o.on ? "bg-gradient-primary text-primary-foreground" : "bg-surface-2 text-muted-foreground")}>
                    <o.icon className="size-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-foreground">{o.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{o.text}</span>
                  </span>
                  {wishlisted === o.on && <Check className="absolute right-2 top-2 size-3.5 text-primary-glow" />}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-4">
            <div className="w-24 shrink-0">
              <BookCover book={{ title: title || "Titel", author, cover }} onLoadError={() => cover && !cover.startsWith("data:") && setCoverError("Dieses Bild lässt sich nicht laden. Nutze einen direkten Bildlink (endet oft auf .jpg oder .png).")} />
              <div className="mt-2 flex gap-1">
                <Button type="button" variant="soft" size="sm" className="flex-1" onClick={() => fileRef.current?.click()} aria-label="Cover hochladen">
                  <ImagePlus />
                </Button>
                {cover && (
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    onClick={() => {
                      setCover("");
                      setCoverLink("");
                      setCoverError("");
                    }}
                    aria-label="Cover entfernen"
                  >
                    <X />
                  </Button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              <div className="relative space-y-1.5">
                <Label htmlFor="b-title">Titel</Label>
                <div className="relative">
                  <Input
                    id="b-title"
                    value={title}
                    autoComplete="off"
                    onChange={(e) => {
                      picked.current = false;
                      setTitle(e.target.value);
                    }}
                    onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                    placeholder="Titel, Autor oder ISBN"
                    required
                    className="pr-9"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                    {searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
                  </span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="b-author">Autor</Label>
                <Input id="b-author" value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Wird automatisch ergänzt – frei änderbar" />
              </div>
            </div>
          </div>

          {showSuggestions && suggestions.length > 0 && (
            <div className="space-y-1 rounded-2xl border border-border bg-surface p-2">
              <div className="flex items-center justify-between px-2 py-1">
                <p className="text-xs font-semibold text-muted-foreground">Vorschläge aus dem Web – antippen übernimmt Autor, Seiten und Cover</p>
                <button type="button" onClick={() => setShowSuggestions(false)} className="text-muted-foreground hover:text-foreground" aria-label="Vorschläge schließen">
                  <X className="size-4" />
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto">
                {suggestions.slice(0, 15).map((item, index) => (
                  <button key={`${item.title}-${item.cover}-${index}`} type="button" onClick={() => chooseSuggestion(item)} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-surface-2">
                    <span className="flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-2">
                      {item.cover ? <img src={item.cover} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : <BookOpen className="size-4 text-muted-foreground" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.author || "Autor unbekannt"}
                        {item.pages > 0 && ` · ${item.pages} Seiten`}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {searchError && <p className="text-xs text-muted-foreground">{searchError}</p>}

          {covers.length > 1 && (
            <div className="space-y-1.5">
              <Label>Cover auswählen</Label>
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {covers.map((url) => (
                  <button key={url} type="button" onClick={() => pickCover(url)} aria-label="Dieses Cover verwenden" className={cn("h-20 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-all", cover === url ? "border-primary" : "border-transparent opacity-80 hover:opacity-100")}>
                    <img src={url} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={cn("grid gap-3", wishlisted ? "grid-cols-1" : "grid-cols-2")}>
            <div className="space-y-1.5">
              <Label htmlFor="b-total">Gesamtseiten</Label>
              <Input id="b-total" type="number" inputMode="numeric" min={1} value={totalPages} onChange={(e) => setTotalPages(e.target.value)} placeholder="320" required />
            </div>
            {!wishlisted && (
              <div className="space-y-1.5">
                <Label htmlFor="b-current">Aktuelle Seite</Label>
                <Input id="b-current" type="number" inputMode="numeric" min={0} value={currentPage} onChange={(e) => setCurrentPage(e.target.value)} />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="b-cover">
              Cover per Link <span className="text-muted-foreground">(optional)</span>
            </Label>
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="b-cover"
                type="text"
                inputMode="url"
                autoComplete="off"
                value={coverLink}
                onChange={(e) => applyCoverLink(e.target.value)}
                placeholder={cover.startsWith("data:") ? "Eigenes Bild hochgeladen" : "Bildadresse einfügen, z. B. https://…/cover.jpg"}
                className="pl-9"
              />
            </div>
            {coverError ? <p className="text-xs text-destructive">{coverError}</p> : <p className="text-xs text-muted-foreground">Tipp: Rechtsklick bzw. lange auf ein Bild drücken → „Bildadresse kopieren“.</p>}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Abbrechen
            </Button>
            <Button type="submit" variant="hero">
              {book ? "Speichern" : wishlisted ? (
                <>
                  <BookMarked /> Vormerken
                </>
              ) : (
                "Hinzufügen"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
