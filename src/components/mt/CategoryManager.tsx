import { useEffect, useState } from "react";
import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { BUILTIN_CATEGORIES, CATEGORY_COLORS, type CategoryDef } from "@/lib/mindtrack/categories";
import type { CustomCategory } from "@/lib/mindtrack/types";
import { Card, CategoryIcon, SectionTitle } from "./primitives";

const EMOJIS = ["💻", "🌍", "💰", "🧠", "🎵", "🏃", "🎨", "📷", "✍️", "🧘", "🗣️", "📈", "🔬", "♟️", "🍳", "🎯"];

export function CategoryManager() {
  const data = useAppData();
  const [editing, setEditing] = useState<CustomCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<CustomCategory | null>(null);
  const [deletingBuiltin, setDeletingBuiltin] = useState<CategoryDef | null>(null);
  const own = data.customCategories.filter((c) => !c.archived);
  const archived = data.customCategories.filter((c) => c.archived);

  return (
    <Card>
      <SectionTitle action={<Button variant="soft" size="sm" onClick={() => setEditing("new")}><Plus /> Kategorie hinzufügen</Button>}>Kategorien</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {BUILTIN_CATEGORIES.map((c) => {
          const deleted = data.deletedCategories.includes(c.id);
          return (
            <div key={c.id} className={cn("inline-flex items-center gap-1.5 rounded-xl py-1.5 pl-1.5 pr-2 text-sm", deleted ? "border border-dashed border-border text-muted-foreground" : "bg-surface text-foreground")}>
              <CategoryIcon id={c.id} size="sm" />
              <span className={cn(deleted && "line-through opacity-60")}>{c.label}</span>
              {deleted ? (
                <Button variant="ghost" size="icon" className="size-7" aria-label={`${c.label} wiederherstellen`} onClick={() => { try { actions.restoreCategory(c.id); toast.success("Kategorie wiederhergestellt"); } catch (e) { toast.error((e as Error).message); } }}><RotateCcw className="size-3.5" /></Button>
              ) : (
                <Button variant="ghost" size="icon" className="size-7 text-destructive" aria-label={`${c.label} löschen`} onClick={() => setDeletingBuiltin(c)}><Trash2 className="size-3.5" /></Button>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Gelöschte Standardkategorien tauchen nicht mehr bei neuen Aktivitäten auf – alte Einträge und Statistiken bleiben unverändert.</p>
      <div className="mt-4 space-y-2">
        {own.length === 0 && <p className="rounded-2xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">Noch keine eigenen Kategorien – lege z. B. „Sprachen 🌍“ oder „Musik 🎵“ an.</p>}
        {own.map((c) => (
          <div key={c.id} className="flex items-center gap-3 rounded-2xl bg-surface p-2 pr-3">
            <CategoryIcon id={c.id} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{c.name}</p>
              {c.description && <p className="truncate text-xs text-muted-foreground">{c.description}</p>}
            </div>
            <Button variant="ghost" size="icon" aria-label={`${c.name} bearbeiten`} onClick={() => setEditing(c)}><Pencil /></Button>
            <Button variant="ghost" size="icon" aria-label={`${c.name} löschen`} className="text-destructive" onClick={() => setDeleting(c)}><Trash2 /></Button>
          </div>
        ))}
        {archived.length > 0 && <p className="pt-1 text-xs text-muted-foreground">Gelöscht, aber in alten Sessions sichtbar: {archived.map((c) => `${c.emoji} ${c.name}`).join(", ")}</p>}
      </div>
      <CategoryDialog value={editing} onClose={() => setEditing(null)} />
      <AlertDialog open={!!deletingBuiltin} onOpenChange={(o) => !o && setDeletingBuiltin(null)}>
        <AlertDialogContent className="rounded-3xl border-border bg-popover">
          <AlertDialogHeader>
            <AlertDialogTitle>Kategorie „{deletingBuiltin?.label}“ löschen?</AlertDialogTitle>
            <AlertDialogDescription>Möchtest du diese Standardkategorie wirklich löschen? Sie erscheint nicht mehr bei neuen Aktivitäten – alte Einträge und Statistiken bleiben unverändert. Du kannst sie jederzeit wiederherstellen.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Abbrechen</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { try { if (deletingBuiltin) { actions.deleteCategory(deletingBuiltin.id); toast.success("Kategorie gelöscht – du kannst sie hier wiederherstellen."); } } catch (e) { toast.error((e as Error).message); } }}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="rounded-3xl border-border bg-popover">
          <AlertDialogHeader>
            <AlertDialogTitle>Kategorie „{deleting?.name}“ löschen?</AlertDialogTitle>
            <AlertDialogDescription>Möchtest du diese Kategorie wirklich löschen? Bereits gespeicherte Aktivitäten bleiben erhalten und zählen weiter in deinen Statistiken.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Abbrechen</AlertDialogCancel>
            <AlertDialogAction className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { try { if (deleting) actions.deleteCategory(deleting.id); toast.success("Kategorie gelöscht"); } catch (e) { toast.error((e as Error).message); } }}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function CategoryDialog({ value, onClose }: { value: CustomCategory | "new" | null; onClose: () => void }) {
  const [name, setName] = useState(""), [emoji, setEmoji] = useState(EMOJIS[0]!), [color, setColor] = useState(CATEGORY_COLORS[0]!), [description, setDescription] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!value) return;
    const c = value === "new" ? null : value;
    setName(c?.name ?? ""); setEmoji(c?.emoji ?? EMOJIS[0]!); setColor(c?.color ?? CATEGORY_COLORS[0]!); setDescription(c?.description ?? ""); setBusy(false);
  }, [value]);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const input = { name, emoji, color, description };
      if (value === "new") actions.addCategory(input);
      else if (value) actions.updateCategory(value.id, input);
      toast.success(value === "new" ? "Kategorie erstellt" : "Kategorie gespeichert");
      onClose();
    } catch (err) {
      toast.error((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-3xl border-border bg-popover sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{value === "new" ? "Neue Kategorie" : "Kategorie bearbeiten"}</DialogTitle>
          <DialogDescription>Erscheint sofort beim Session-Start, in Zielen und Statistiken.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="min-w-0 space-y-4">
          <div className="flex items-center gap-3">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl text-2xl" style={{ backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` }}>{emoji}</span>
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="cat-name">Name</Label>
              <Input id="cat-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="z. B. Sprachen lernen" required />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cat-emoji">Emoji</Label>
            <div className="flex flex-wrap gap-1.5">
              {EMOJIS.map((em) => (
                <button key={em} type="button" onClick={() => setEmoji(em)} className={cn("flex size-9 items-center justify-center rounded-xl text-lg transition-all", emoji === em ? "bg-accent ring-2 ring-primary" : "bg-surface hover:bg-surface-2")}>{em}</button>
              ))}
              <Input id="cat-emoji" value={emoji} onChange={(e) => setEmoji([...e.target.value].slice(-2).join(""))} className="h-9 w-16 text-center" aria-label="Eigenes Emoji" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Farbe</Label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((c) => (
                <button key={c} type="button" aria-label="Farbe wählen" onClick={() => setColor(c)} className={cn("size-8 rounded-full transition-all", color === c && "ring-2 ring-foreground ring-offset-2 ring-offset-popover")} style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cat-desc">Beschreibung <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="cat-desc" value={description} maxLength={80} onChange={(e) => setDescription(e.target.value)} placeholder="z. B. Spanisch und Italienisch" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Abbrechen</Button>
            <Button type="submit" variant="hero" disabled={busy}>Speichern</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
