import { BookOpen, GraduationCap, Code2, Headphones, Hammer, Dumbbell, RotateCcw, Tag, type LucideIcon } from "lucide-react";
import type { CategoryId, CustomCategory } from "./types";

export interface CategoryDef {
  id: CategoryId;
  label: string;
  icon: LucideIcon;
  /** Custom categories show an emoji instead of an icon. */
  emoji?: string;
  custom?: boolean;
  /** Deleted category (built-in or custom): kept for history and stats, not selectable for new activities. */
  archived?: boolean;
  /** Built-in categories can be restored after deletion. */
  restorable?: boolean;
  /** CSS variable holding the category color. */
  colorVar: string;
  description: string;
  titleLabel: string;
  titlePlaceholder: string;
  suggestions: string[];
}

export const BUILTIN_CATEGORIES: CategoryDef[] = [
  {
    id: "lesen",
    label: "Lesen",
    icon: BookOpen,
    colorVar: "var(--cat-lesen)",
    description: "Bücher, Fachartikel, E-Books",
    titleLabel: "Was liest du?",
    titlePlaceholder: "z. B. Fachartikel über KI",
    suggestions: ["Fachartikel", "Sachbuch", "E-Book"],
  },
  {
    id: "lernen",
    label: "Lernen",
    icon: GraduationCap,
    colorVar: "var(--cat-lernen)",
    description: "Schule, Uni, Prüfungen",
    titleLabel: "Thema",
    titlePlaceholder: "z. B. Mathematik – Analysis",
    suggestions: ["Mathematik", "Englisch – Vokabeln", "Geschichte", "Wirtschaft", "Prüfungsvorbereitung"],
  },
  {
    id: "skills",
    label: "Skills",
    icon: Code2,
    colorVar: "var(--cat-skills)",
    description: "Programmieren, Design, Sprachen",
    titleLabel: "Welcher Skill?",
    titlePlaceholder: "z. B. Programmieren lernen",
    suggestions: ["Programmieren", "Webentwicklung", "Grafikdesign", "Fremdsprache", "Fotografie", "Schreiben"],
  },
  {
    id: "hoeren",
    label: "Hören",
    icon: Headphones,
    colorVar: "var(--cat-hoeren)",
    description: "Podcasts, Hörbücher, Vorträge",
    titleLabel: "Podcast oder Hörbuch",
    titlePlaceholder: "z. B. Huberman Lab",
    suggestions: ["Podcast", "Hörbuch", "Sprachkurs", "Vortrag"],
  },
  {
    id: "praxis",
    label: "Praxis",
    icon: Hammer,
    colorVar: "var(--cat-praxis)",
    description: "Projekte, Übungen, Umsetzung",
    titleLabel: "Woran arbeitest du?",
    titlePlaceholder: "z. B. Eigenes Webprojekt",
    suggestions: ["Eigenes Projekt", "Programmierprojekt", "Übungen", "Geschäftsprojekt"],
  },
  {
    id: "fitness",
    label: "Fitness",
    icon: Dumbbell,
    colorVar: "var(--cat-fitness)",
    description: "Training, Sport, Bewegung",
    titleLabel: "Welches Training?",
    titlePlaceholder: "z. B. Krafttraining",
    suggestions: ["Krafttraining", "Laufen", "Yoga", "Radfahren", "Schwimmen"],
  },
];

export const BUILTIN_IDS = BUILTIN_CATEGORIES.map((c) => c.id);
export const isBuiltinCategory = (id: string) => BUILTIN_IDS.includes(id);

/** Predefined colours for custom categories (existing MindTrack tokens only). */
export const CATEGORY_COLORS = [
  "var(--primary)",
  "var(--cat-lesen)",
  "var(--cat-lernen)",
  "var(--cat-skills)",
  "var(--cat-hoeren)",
  "var(--cat-praxis)",
  "var(--primary-glow)",
  "var(--success)",
];

export function customToDef(c: CustomCategory): CategoryDef {
  return {
    id: c.id,
    label: c.name,
    icon: Tag,
    emoji: c.emoji,
    custom: true,
    archived: c.archived,
    colorVar: c.color || "var(--primary)",
    description: c.description || "Eigene Kategorie",
    titleLabel: "Woran arbeitest du?",
    titlePlaceholder: `z. B. ${c.name}`,
    suggestions: [],
  };
}

export function builtinToDef(c: CategoryDef, deleted: boolean): CategoryDef {
  return { ...c, archived: deleted, restorable: deleted };
}

/**
 * All categories known to the app: built-ins first (unless deleted by the user), then the user's own
 * (including archived ones, so history stays visible). One live array the store refreshes on change.
 */
export const CATEGORIES: CategoryDef[] = [...BUILTIN_CATEGORIES];
let MAP = new Map<string, CategoryDef>(CATEGORIES.map((c) => [c.id, c]));

export function setCustomCategories(list: CustomCategory[], deletedBuiltins: string[] = []) {
  CATEGORIES.splice(0, CATEGORIES.length, ...BUILTIN_CATEGORIES.map((c) => builtinToDef(c, deletedBuiltins.includes(c.id))), ...list.map(customToDef));
  MAP = new Map(CATEGORIES.map((c) => [c.id, c]));
}

/** Restores a deleted built-in category. */
export function restoreCategory(id: string) {
  const def = MAP.get(id);
  return def?.restorable ? def : null;
}

/** Categories that can be chosen for new sessions and goals. */
export function selectableCategories(): CategoryDef[] {
  return CATEGORIES.filter((c) => !c.archived);
}

const UNKNOWN = (id: string): CategoryDef => ({
  id,
  label: "Gelöschte Kategorie",
  icon: Tag,
  colorVar: "var(--muted-foreground)",
  description: "",
  titleLabel: "Thema",
  titlePlaceholder: "",
  suggestions: [],
  archived: true,
});

export function getCategory(id: CategoryId): CategoryDef {
  return MAP.get(id) ?? UNKNOWN(id);
}
