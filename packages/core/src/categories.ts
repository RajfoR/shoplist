// Kategorie produktów: polskie nazwy, kolejność alejek w sklepie i zgadywanie
// kategorii po nazwie produktu. Czyste funkcje, wspólne dla weba i mobilki.
import type { Category, Item } from "@shoplist/api-client";

export interface CategoryInfo {
  id: Category;
  label: string;
  emoji: string;
}

/**
 * Kolejność jak droga przez typowy sklep: warzywa przy wejściu, chemia na końcu.
 * Lista „do kupienia” jest pogrupowana w tej kolejności, więc idzie się po niej
 * alejka po alejce. Identyfikatory muszą się zgadzać z backendem (app/categories.py).
 */
export const CATEGORIES: readonly CategoryInfo[] = [
  { id: "owoce_warzywa", label: "Owoce i warzywa", emoji: "🥕" },
  { id: "pieczywo", label: "Pieczywo", emoji: "🍞" },
  { id: "nabial", label: "Nabiał i jajka", emoji: "🥛" },
  { id: "mieso_ryby", label: "Mięso i ryby", emoji: "🍗" },
  { id: "spizarnia", label: "Spiżarnia", emoji: "🥫" },
  { id: "mrozonki", label: "Mrożonki", emoji: "🧊" },
  { id: "napoje", label: "Napoje", emoji: "🥤" },
  { id: "slodycze", label: "Słodycze i przekąski", emoji: "🍫" },
  { id: "chemia", label: "Chemia i dom", emoji: "🧴" },
  { id: "inne", label: "Inne", emoji: "📦" },
];

export const DEFAULT_CATEGORY: Category = "inne";

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function categoryInfo(id: Category): CategoryInfo {
  return BY_ID.get(id) ?? BY_ID.get(DEFAULT_CATEGORY)!;
}

export interface CategoryGroup {
  category: CategoryInfo;
  items: Item[];
}

/** Produkty pogrupowane według alejek. Puste kategorie pomijamy, kolejność w grupie bez zmian. */
export function groupByCategory(items: Item[]): CategoryGroup[] {
  return CATEGORIES.map((category) => ({
    category,
    items: items.filter((i) => (BY_ID.has(i.category) ? i.category : DEFAULT_CATEGORY) === category.id),
  })).filter((g) => g.items.length > 0);
}

// Początki słów (bez polskich znaków, małymi literami). Wygrywa NAJDŁUŻSZE dopasowanie,
// dzięki czemu „serwetki” (serwetk) nie trafiają do nabiału (ser), a „winogrona”
// (winogr) do napojów (win).
const KEYWORDS: Record<Exclude<Category, "inne">, string[]> = {
  owoce_warzywa: [
    "jabl", "banan", "pomidor", "ogor", "ziemniak", "marchew", "cebul", "czosn", "salat",
    "papryk", "cytryn", "pomarancz", "mandaryn", "grusz", "winogr", "truskaw", "malin",
    "borowk", "kapust", "brokul", "kalafior", "pietrusz", "koperek", "burak", "awokado",
    "kiwi", "ananas", "owoc", "warzyw", "pieczark", "szpinak", "rzodkiew", "cukini", "arbuz",
    "melon", "sliwk", "brzoskwin", "limonk", "imbir", "rukol", "seler",
  ],
  pieczywo: ["chleb", "bulk", "bulecz", "bagiet", "rogal", "kajzer", "pieczyw", "tortill", "croissant", "chalk", "grahamk"],
  nabial: [
    "mlek", "mleko", "ser", "serek", "jogurt", "kefir", "maslank", "maslo", "masla",
    "smietan", "twarog", "jajk", "jaja", "mozzarell", "parmezan", "feta", "skyr",
  ],
  mieso_ryby: [
    "mieso", "miesa", "miesn", "kurczak", "filet", "piers", "schab", "karkowk", "wolow", "wieprz", "indyk",
    "szynk", "kielbas", "parow", "boczek", "salami", "mielon", "ryb", "losos", "dorsz",
    "krewet", "kabanos", "udko", "skrzydel", "pasztet", "kaszank",
  ],
  spizarnia: [
    "makaron", "ryz", "kasz", "maka", "maki", "cukier", "sol", "pieprz", "przypraw",
    "olej", "oliw", "ocet", "konserw", "kukurydz", "fasol", "ciecierzyc", "soczewic", "sos",
    "ketchup", "musztard", "majonez", "platki", "musli", "granol", "dzem", "miod", "kaw",
    "herbat", "kakao", "bulion", "koncentrat", "tunczyk", "passat", "drozdz", "proszek do piecz",
  ],
  mrozonki: ["mrozon", "lody", "lodow", "frytki"],
  napoje: [
    "wod", "sok", "cola", "coca", "pepsi", "napoj", "piw", "wino", "wina", "energetyk",
    "lemoniad", "kompot", "oranzad", "tonik", "sprite", "fanta", "nektar",
  ],
  slodycze: [
    "czekolad", "cukierk", "baton", "ciastk", "ciasto", "wafel", "wafl", "chips", "paluszk",
    "zelk", "lizak", "herbatnik", "drozdzowk", "paczk", "krakers", "popcorn", "orzesz", "nutell",
  ],
  chemia: [
    "papier", "recznik", "mydl", "szampon", "pasta do zeb", "plyn", "proszek", "kapsulk",
    "gabk", "worki", "folia", "zmywa", "domestos", "chusteczk", "pieluch", "dezodorant",
    "zel pod prysznic", "szczoteczk", "wybielacz", "odplamiacz", "serwetk", "odswiezacz",
  ],
};

const STEMS: [string, Category][] = Object.entries(KEYWORDS)
  .flatMap(([category, stems]) => stems.map((stem): [string, Category] => [stem, category as Category]))
  .sort((a, b) => b[0].length - a[0].length); // najdłuższe najpierw

// Własna tabela zamiast String.normalize("NFD"): wynik nie zależy od silnika JS
// (przeglądarka, Hermes na Androidzie), a polskie litery to zamknięty zestaw.
const PL_TO_ASCII: Record<string, string> = {
  ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z",
};

/** „Masło Łaciate” → „maslo laciate”: działa też, gdy ktoś pisze bez polskich znaków. */
function normalize(text: string): string {
  return text.toLowerCase().replace(/[ąćęłńóśźż]/g, (ch) => PL_TO_ASCII[ch] ?? ch);
}

/**
 * Zgaduje kategorię po nazwie produktu, np. „Mleko 3,2%” → nabial.
 * Gdy nic nie pasuje, zwraca „inne”. To tylko podpowiedź: użytkownik może ją zmienić.
 */
export function guessCategory(name: string): Category {
  const text = normalize(name);
  const words = text.split(/[^a-z0-9]+/).filter(Boolean);
  for (const [stem, category] of STEMS) {
    const hit = stem.includes(" ") ? text.includes(stem) : words.some((w) => w.startsWith(stem));
    if (hit) return category;
  }
  return DEFAULT_CATEGORY;
}
