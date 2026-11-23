/** Book lookup on the web (Google Books + Open Library + Apple Books), used for title suggestions, author and covers. */
export type BookSuggestion = { title: string; author: string; cover: string; pages: number; source: "google" | "openlibrary" | "apple" };

type GoogleItem = { volumeInfo?: { title?: string; subtitle?: string; authors?: string[]; pageCount?: number; imageLinks?: { thumbnail?: string; smallThumbnail?: string } } };
type AppleItem = { trackName?: string; artistName?: string; artworkUrl100?: string };
type OpenLibraryDoc = { title?: string; author_name?: string[]; cover_i?: number; number_of_pages_median?: number };

/** Accepts what people paste ("www.x.de/bild.jpg", "http://…") and returns an https URL, or "" if it isn't a link. */
export function normalizeCoverUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return "";
  if (v.startsWith("data:image/")) return v;
  const withScheme = /^https?:\/\//i.test(v) ? v : v.startsWith("//") ? `https:${v}` : `https://${v}`;
  try {
    const url = new URL(withScheme);
    if (!url.hostname.includes(".")) return "";
    if (url.protocol === "http:") url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
}

function googleCover(item: GoogleItem): string {
  const link = item.volumeInfo?.imageLinks?.thumbnail ?? item.volumeInfo?.imageLinks?.smallThumbnail ?? "";
  return link ? link.replace(/^http:/, "https:").replace("&edge=curl", "") : "";
}

/** "978-3-16-148410-0" → "9783161484100"; returns "" when the query isn't an ISBN. */
export function asIsbn(query: string): string {
  const digits = query.replace(/[\s-]/g, "").toUpperCase();
  return /^(\d{9}[\dX]|\d{13})$/.test(digits) ? digits : "";
}

async function searchGoogle(query: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const isbn = asIsbn(query);
  // Free-text query matches title and author, not just the exact title.
  const q = isbn ? `isbn:${isbn}` : query;
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20&printType=books`, { signal });
  if (!res.ok) throw new Error(`google ${res.status}`);
  const json = (await res.json()) as { items?: GoogleItem[] };
  return (json.items ?? []).map((item) => ({
    title: item.volumeInfo?.title ?? "",
    author: item.volumeInfo?.authors?.join(", ") ?? "",
    cover: googleCover(item),
    pages: item.volumeInfo?.pageCount ?? 0,
    source: "google" as const,
  }));
}

async function searchOpenLibrary(query: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const isbn = asIsbn(query);
  const param = isbn ? `isbn=${isbn}` : `q=${encodeURIComponent(query)}`;
  const res = await fetch(`https://openlibrary.org/search.json?${param}&limit=20&fields=title,author_name,cover_i,number_of_pages_median`, { signal });
  if (!res.ok) throw new Error(`openlibrary ${res.status}`);
  const json = (await res.json()) as { docs?: OpenLibraryDoc[] };
  return (json.docs ?? []).map((d) => ({
    title: d.title ?? "",
    author: d.author_name?.slice(0, 2).join(", ") ?? "",
    cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : "",
    pages: d.number_of_pages_median ?? 0,
    source: "openlibrary" as const,
  }));
}

/** Apple Books catalogue (German store): very large, many German titles, sharp covers. No page counts. */
async function searchApple(query: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  if (asIsbn(query)) return [];
  const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=ebook&entity=ebook&limit=20&country=de`, { signal });
  if (!res.ok) throw new Error(`apple ${res.status}`);
  const json = (await res.json()) as { results?: AppleItem[] };
  return (json.results ?? []).map((r) => ({
    title: r.trackName ?? "",
    author: r.artistName ?? "",
    cover: r.artworkUrl100 ? r.artworkUrl100.replace(/\/\d+x\d+bb\./, "/400x600bb.") : "",
    pages: 0,
    source: "apple" as const,
  }));
}

/** Search all sources in parallel; any may fail. Returns unique suggestions, best matches with covers first. */
export async function searchBooks(query: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const results = await Promise.allSettled([searchGoogle(q, signal), searchOpenLibrary(q, signal), searchApple(q, signal)]);
  if (signal.aborted) return [];
  if (results.every((r) => r.status === "rejected")) throw new Error("Die Buchsuche ist gerade nicht erreichbar.");
  const lists = results.map((r) => (r.status === "fulfilled" ? r.value : []));
  return rankSuggestions(mergeSuggestions(interleave(lists)), q);
}

/** Round-robin across sources so one database doesn't push out the others. */
export function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) if (i < l.length) out.push(l[i] as T);
  return out;
}

export function mergeSuggestions(items: BookSuggestion[]): BookSuggestion[] {
  const seen = new Set<string>();
  const out: BookSuggestion[] = [];
  for (const s of items) {
    if (!s.title) continue;
    const key = `${s.title.toLowerCase()}|${s.author.toLowerCase()}|${s.cover}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

/** Title matches beat author-only matches; within a group, books with covers come first. Order is otherwise kept. */
export function rankSuggestions(items: BookSuggestion[], query: string): BookSuggestion[] {
  const q = query.trim().toLowerCase();
  const score = (s: BookSuggestion) => {
    const t = s.title.toLowerCase();
    const titleScore = t === q ? 3 : t.startsWith(q) ? 2 : t.includes(q) ? 1 : 0;
    return titleScore * 2 + (s.cover ? 1 : 0);
  };
  return items
    .map((s, i) => ({ s, i, sc: score(s) }))
    .sort((a, b) => b.sc - a.sc || a.i - b.i)
    .map((x) => x.s);
}

/** Page count for a picked book: its own, or one from another edition with the same title. */
export function pagesFor(items: BookSuggestion[], picked: BookSuggestion): number {
  if (picked.pages > 0) return picked.pages;
  const t = picked.title.trim().toLowerCase();
  const match = items.find((s) => s.pages > 0 && s.title.trim().toLowerCase() === t);
  return match?.pages ?? 0;
}

/** Distinct covers of the same book (matching title) – books often have several editions. */
export function coverOptions(items: BookSuggestion[], title: string, limit = 8): string[] {
  const t = title.trim().toLowerCase();
  const covers: string[] = [];
  for (const s of items) {
    if (!s.cover || covers.includes(s.cover)) continue;
    const st = s.title.toLowerCase();
    if (t && !(st.includes(t) || t.includes(st))) continue;
    covers.push(s.cover);
    if (covers.length >= limit) break;
  }
  return covers;
}
