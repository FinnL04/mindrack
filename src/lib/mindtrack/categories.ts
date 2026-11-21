import { BookOpen, GraduationCap, Code2, Headphones, Hammer, type LucideIcon } from "lucide-react";
import type { CategoryId } from "./types";

export interface CategoryDef {
  id: CategoryId;
  label: string;
  icon: LucideIcon;
  /** CSS variable holding the category color. */
  colorVar: string;
  description: string;
  titleLabel: string;
  titlePlaceholder: string;
  suggestions: string[];
}

export const CATEGORIES: CategoryDef[] = [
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
];

export const CATEGORY_MAP: Record<CategoryId, CategoryDef> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, CategoryDef>;

export function getCategory(id: CategoryId): CategoryDef {
  return CATEGORY_MAP[id];
}
