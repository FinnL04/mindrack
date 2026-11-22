/** Book lookup on the web (Google Books + Open Library), used for title suggestions, author and covers. */
export type BookSuggestion = { title: string; author: string; cover: string; pages: number; source: "google" | "openlibrary" };

type GoogleItem = { volumeInfo?: { title?: string; subtitle?: string; authors?: string[]; pageCount?: number; imageLinks?: { thumbnail?: string; smallThumbnail?: string } } };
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

async function searchGoogle(title: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`intitle:${title}`)}&maxResults=12&printType=books`, { signal });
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

async function searchOpenLibrary(title: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const res = await fetch(`https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&limit=12&fields=title,author_name,cover_i,number_of_pages_median`, { signal });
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

/** Search both sources in parallel; one failing is fine. Returns unique suggestions, books with covers first. */
export async function searchBooks(title: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const q = title.trim();
  if (q.length < 3) return [];
  const results = await Promise.allSettled([searchGoogle(q, signal), searchOpenLibrary(q, signal)]);
  if (signal.aborted) return [];
  const all = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  if (all.length === 0 && results.every((r) => r.status === "rejected")) throw new Error("Die Buchsuche ist gerade nicht erreichbar.");
  return mergeSuggestions(all);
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
  return out.sort((a, b) => Number(!!b.cover) - Number(!!a.cover));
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
