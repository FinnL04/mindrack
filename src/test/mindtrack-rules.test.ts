import { describe, expect, it } from "vitest";
import { formatHours, formatProfileTime } from "@/lib/mindtrack/format";
import { combineDayAndTime, topicSuggestions } from "@/lib/mindtrack/logic";
import { addBook, addManualSession, setBookWishlisted } from "@/lib/mindtrack/mutations";
import { defaultData } from "@/lib/mindtrack/repository";
import { asIsbn, interleave, normalizeCoverUrl, pagesFor, rankSuggestions, type BookSuggestion } from "@/lib/mindtrack/bookSearch";

const MIN = 60_000;

describe("Profilzeit unter dem Namen", () => {
  it("zeigt unter 60 Minuten die Minuten", () => {
    expect(formatProfileTime(1 * MIN)).toBe("1 Minute");
    expect(formatProfileTime(43 * MIN)).toBe("43 Minuten");
    expect(formatProfileTime(59 * MIN)).toBe("59 Minuten");
  });
  it("zeigt ab 60 Minuten abgerundete Stunden", () => {
    expect(formatProfileTime(60 * MIN)).toBe("1 Stunde");
    expect(formatProfileTime(119 * MIN)).toBe("1 Stunde");
    expect(formatProfileTime(150 * MIN)).toBe("2 Stunden");
  });
});

describe("Statistik Jahr/Gesamt", () => {
  it("zeigt einheitlich Std und Min ohne Kommazahl", () => {
    expect(formatHours(129 * MIN)).toBe("2 Std 9 Min");
    expect(formatHours(120 * MIN)).toBe("2 Std");
    expect(formatHours(45 * MIN)).toBe("45 Min");
  });
});

describe("Themen-Vorschläge", () => {
  it("zeigt die letzten eigenen Themen zuerst, danach Standardvorschläge ohne Doppelte", () => {
    const sessions = [
      { category: "lernen", title: "Englisch", startedAt: 1 },
      { category: "lernen", title: "Mathe", startedAt: 3 },
      { category: "skills", title: "Gitarre", startedAt: 5 },
      { category: "lernen", title: "englisch", startedAt: 2 },
    ];
    expect(topicSuggestions(sessions, "lernen", ["Mathe", "Programmieren"], 6)).toEqual(["Mathe", "englisch", "Programmieren"]);
  });
});

describe("Nachtragen", () => {
  it("setzt Tag und Uhrzeit zu einem Zeitpunkt zusammen", () => {
    expect(combineDayAndTime("2026-11-21", "18:00")).toBe(new Date(2026, 10, 21, 18, 0).getTime());
  });
  it("übernimmt die gewählte Kategorie statt automatisch Lernen", () => {
    const now = new Date(2026, 10, 22, 12, 0).getTime();
    const { session } = addManualSession(defaultData(now), {
      category: "skills", title: "Gitarre", note: "", startedAt: now - 60 * MIN, durationMs: 45 * MIN, bookId: null, startPage: null, endPage: null,
    }, now);
    expect(session.category).toBe("skills");
  });
});

describe("Merkliste", () => {
  it("speichert vorgemerkte Bücher und lässt sie wieder entfernen", () => {
    const now = Date.now();
    const { data, id } = addBook(defaultData(now), { title: "Atomic Habits", author: "James Clear", cover: "", totalPages: 320, currentPage: 0, wishlisted: true }, now);
    expect(data.books.find((b) => b.id === id)?.wishlisted).toBe(true);
    const off = setBookWishlisted(data, id, false);
    expect(off.books.find((b) => b.id === id)?.wishlisted).toBe(false);
  });
});

describe("Cover per Link", () => {
  it("akzeptiert Links ohne https und macht http zu https", () => {
    expect(normalizeCoverUrl("www.example.de/bild.jpg")).toBe("https://www.example.de/bild.jpg");
    expect(normalizeCoverUrl("http://example.de/a.png")).toBe("https://example.de/a.png");
    expect(normalizeCoverUrl("kein link")).toBe("");
  });
});

describe("Buchsuche", () => {
  const s = (title: string, cover = "", pages = 0, source: BookSuggestion["source"] = "google"): BookSuggestion => ({ title, author: "A", cover, pages, source });

  it("erkennt ISBN-10 und ISBN-13 mit Bindestrichen", () => {
    expect(asIsbn("978-3-16-148410-0")).toBe("9783161484100");
    expect(asIsbn("3-499-25528-X")).toBe("349925528X");
    expect(asIsbn("Atomic Habits")).toBe("");
  });

  it("mischt die Quellen abwechselnd", () => {
    expect(interleave([[1, 2, 3], [10], [20, 21]])).toEqual([1, 10, 20, 2, 21, 3]);
  });

  it("zeigt Titeltreffer mit Cover vor reinen Autortreffern", () => {
    const ranked = rankSuggestions([s("Etwas anderes", "c1"), s("Die Verwandlung"), s("Die Verwandlung", "c2")], "die verwandlung");
    expect(ranked.map((x) => x.cover)).toEqual(["c2", "", "c1"]);
  });

  it("übernimmt die Seitenzahl einer anderen Ausgabe, wenn die gewählte keine hat", () => {
    const items = [s("Die Verwandlung", "a", 0, "apple"), s("Die Verwandlung", "", 96)];
    expect(pagesFor(items, items[0]!)).toBe(96);
  });
});
