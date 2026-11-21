import { cn } from "@/lib/utils";
import type { Book } from "@/lib/mindtrack/types";

const PALETTE = ["var(--cat-lesen)", "var(--cat-lernen)", "var(--cat-skills)", "var(--cat-hoeren)", "var(--cat-praxis)", "var(--primary)"];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function BookCover({ book, className }: { book: Pick<Book, "title" | "author" | "cover">; className?: string }) {
  if (book.cover) {
    return (
      <div className={cn("aspect-[2/3] overflow-hidden rounded-xl bg-surface-2", className)}>
        <img src={book.cover} alt={`Cover von ${book.title}`} className="size-full object-cover" loading="lazy" />
      </div>
    );
  }
  const color = PALETTE[hash(book.title) % PALETTE.length]!;
  return (
    <div
      className={cn("relative flex aspect-[2/3] flex-col justify-between overflow-hidden rounded-xl p-3", className)}
      style={{
        background: `linear-gradient(160deg, color-mix(in oklab, ${color} 55%, var(--background)), color-mix(in oklab, ${color} 12%, var(--background)))`,
      }}
      aria-label={`Cover von ${book.title}`}
    >
      <div className="h-0.5 w-8 rounded-full bg-foreground/60" />
      <div>
        <p className="line-clamp-4 font-display text-sm font-semibold leading-tight text-foreground">{book.title}</p>
        {book.author && <p className="mt-1 line-clamp-1 text-[10px] uppercase tracking-wider text-foreground/70">{book.author}</p>}
      </div>
    </div>
  );
}
