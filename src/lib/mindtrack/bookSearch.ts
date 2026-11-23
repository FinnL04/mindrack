/** Book lookup on the web (Google Books + Open Library + Apple Books), used for title suggestions, author and covers. */
export type BookSuggestion = {
  title: string;
  author: string;
  cover: string;
  pages: number;
  source: "google" | "openlibrary" | "apple";
  /** ISO 639-1 language of this edition, when the source knows it. */
  lang?: string;
  /** Original/work title, e.g. "Atomic Habits" for the German edition "Die 1%-Methode" – used for matching only. */
  altTitle?: string;
};

type GoogleItem = { volumeInfo?: { title?: string; subtitle?: string; authors?: string[]; pageCount?: number; language?: string; imageLinks?: { thumbnail?: string; smallThumbnail?: string } } };
type AppleItem = { trackName?: string; artistName?: string; artworkUrl100?: string };
type OpenLibraryEdition = { title?: string; cover_i?: number; language?: string[]; number_of_pages?: number };
type OpenLibraryDoc = { title?: string; author_name?: string[]; cover_i?: number; number_of_pages_median?: number; editions?: { docs?: OpenLibraryEdition[] } };
type OpenLibraryIsbnData = { title?: string; authors?: { name?: string }[]; number_of_pages?: number; cover?: { medium?: string; large?: string; small?: string } };

/** Open Library uses MARC codes ("ger"), the rest ISO 639-1 ("de"). */
const MARC_LANG: Record<string, string> = { de: "ger", en: "eng", fr: "fre", es: "spa", it: "ita", nl: "dut", pl: "pol", pt: "por", tr: "tur", ru: "rus" };
const ISO_FROM_MARC = Object.fromEntries(Object.entries(MARC_LANG).map(([iso, marc]) => [marc, iso]));

/** Language the app is shown in (the <html lang> attribute), e.g. "de". Book suggestions prefer editions in it. */
export function appLanguage(): string {
  const lang = typeof document !== "undefined" ? document.documentElement.lang : "";
  return (lang || "de").slice(0, 2).toLowerCase();
}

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

async function searchGoogle(query: string, lang: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const isbn = asIsbn(query);
  // Free-text query matches title and author, not just the exact title.
  const q = isbn ? `isbn:${isbn}` : query;
  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20&printType=books&hl=${lang}`, { signal });
  if (!res.ok) throw new Error(`google ${res.status}`);
  const json = (await res.json()) as { items?: GoogleItem[] };
  return (json.items ?? []).map((item) => ({
    title: item.volumeInfo?.title ?? "",
    author: item.volumeInfo?.authors?.join(", ") ?? "",
    cover: googleCover(item),
    pages: item.volumeInfo?.pageCount ?? 0,
    source: "google" as const,
    lang: item.volumeInfo?.language?.slice(0, 2).toLowerCase() ?? "",
  }));
}

async function searchOpenLibrary(query: string, lang: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const isbn = asIsbn(query);
  if (isbn) return openLibraryByIsbn(isbn, signal);
  // `lang` makes Open Library pick the edition in the app language (e.g. the German title and cover).
  const marc = MARC_LANG[lang] ?? lang;
  const fields = "title,author_name,cover_i,number_of_pages_median,editions,editions.title,editions.cover_i,editions.language,editions.number_of_pages";
  const res = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=20&lang=${marc}&fields=${fields}`, { signal });
  if (!res.ok) throw new Error(`openlibrary ${res.status}`);
  const json = (await res.json()) as { docs?: OpenLibraryDoc[] };
  return (json.docs ?? []).map((d) => openLibrarySuggestion(d, marc));
}

/** Prefer the matched edition when it is in the wanted language; otherwise keep the work's own data. */
export function openLibrarySuggestion(d: OpenLibraryDoc, marc: string): BookSuggestion {
  const ed = d.editions?.docs?.[0];
  const useEdition = !!ed?.title && !!ed.language?.includes(marc);
  const coverId = (useEdition && ed?.cover_i) || d.cover_i;
  return {
    title: (useEdition ? ed?.title : d.title) ?? "",
    ...(useEdition && d.title && d.title !== ed?.title ? { altTitle: d.title } : {}),
    author: d.author_name?.slice(0, 2).join(", ") ?? "",
    cover: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : "",
    pages: (useEdition && ed?.number_of_pages) || d.number_of_pages_median || 0,
    source: "openlibrary",
    lang: useEdition ? (ISO_FROM_MARC[marc] ?? "") : "",
  };
}

/** An ISBN belongs to one edition – look that exact edition up instead of the (often English) work. */
async function openLibraryByIsbn(isbn: string, signal: AbortSignal): Promise<BookSuggestion[]> {
  const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, { signal });
  if (!res.ok) throw new Error(`openlibrary ${res.status}`);
  const json = (await res.json()) as Record<string, OpenLibraryIsbnData>;
  const d = json[`ISBN:${isbn}`];
  if (!d?.title) return [];
  return [
    {
      title: d.title,
      author: (d.authors ?? []).map((a) => a.name ?? "").filter(Boolean).slice(0, 2).join(", "),
      cover: (d.cover?.medium ?? d.cover?.large ?? d.cover?.small ?? "").replace(/^http:/, "https:"),
      pages: d.number_of_pages ?? 0,
      source: "openlibrary",
    },
  ];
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
  const lang = appLanguage();
  const results = await Promise.allSettled([searchGoogle(q, lang, signal), searchOpenLibrary(q, lang, signal), searchApple(q, signal)]);
  if (signal.aborted) return [];
  if (results.every((r) => r.status === "rejected")) throw new Error("Die Buchsuche ist gerade nicht erreichbar.");
  const lists = results.map((r) => (r.status === "fulfilled" ? r.value : []));
  return rankSuggestions(mergeSuggestions(interleave(lists)), q, lang);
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

/** For ISBN searches the exact edition wins; otherwise title matches beat author-only matches.
 *  Within a group, editions in the app language come first, then books with covers. Order is otherwise kept. */
export function rankSuggestions(items: BookSuggestion[], query: string, lang = ""): BookSuggestion[] {
  const q = query.trim().toLowerCase();
  const isbn = !!asIsbn(query);
  const match = (t: string) => (t === q ? 3 : t.startsWith(q) ? 2 : t.includes(q) ? 1 : 0);
  const score = (s: BookSuggestion) => {
    const titleScore = isbn ? 0 : Math.max(match(s.title.toLowerCase()), match((s.altTitle ?? "").toLowerCase()));
    const langScore = lang && s.lang === lang ? 1 : 0;
    return titleScore * 4 + langScore * 2 + (s.cover ? 1 : 0);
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
