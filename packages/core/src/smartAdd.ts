// Inteligentne dodawanie: z jednego pola tekstowego robimy nazwę, ilość i kategorię.
// Czyste funkcje (bez Reacta i sieci), wspólne dla weba i mobilki, łatwe do testowania.
import type { Category } from "@shoplist/api-client";

import { guessCategory } from "./categories";

export interface ParsedItem {
  name: string;
  quantity: string | null;
  category: Category;
}

// Jednostki: różne zapisy → jeden czytelny skrót („butelki” i „but” → „but.”).
const UNITS: [RegExp, string][] = [
  [/^kg$/, "kg"],
  [/^(g|gr)$/, "g"],
  [/^(dag|dkg)$/, "dag"],
  [/^(l|litr|litry|litrów|litra)$/, "l"],
  [/^ml$/, "ml"],
  [/^(szt|sztuk|sztuki|sztuka)$/, "szt."],
  [/^(op|opak|opakowanie|opakowania|opakowań|paczka|paczki|paczek)$/, "op."],
  [/^(but|butelka|butelki|butelek)$/, "but."],
  [/^(puszka|puszki|puszek)$/, "puszki"],
];
const UNIT_WORDS =
  "kg|gr|g|dag|dkg|litrów|litry|litra|litr|l|ml|sztuki|sztuka|sztuk|szt|opakowania|opakowanie|opakowań|opak|op|paczki|paczka|paczek|butelki|butelka|butelek|but|puszki|puszka|puszek";
const NUM = String.raw`\d+(?:[.,]\d+)?`;

const PATTERNS: { re: RegExp; name: number; num: number; unit?: number }[] = [
  // „2 kg pomidorów”, „2kg pomidorów”, „3 szt. bułek”
  { re: new RegExp(`^(${NUM})\\s*(${UNIT_WORDS})\\.?\\s+(.+)$`, "i"), num: 1, unit: 2, name: 3 },
  // „3x mleko”, „3 x mleko”
  { re: new RegExp(`^(${NUM})\\s*[x×]\\s+(.+)$`, "i"), num: 1, name: 2 },
  // „6 jajek”
  { re: new RegExp(`^(${NUM})\\s+(.+)$`, "i"), num: 1, name: 2 },
  // „pomidory 2 kg”, „mleko 2l”, „cola 0,5 l”
  { re: new RegExp(`^(.+?)\\s+(${NUM})\\s*(${UNIT_WORDS})\\.?$`, "i"), name: 1, num: 2, unit: 3 },
  // „mleko x2”, „mleko x 2”, „mleko ×2”
  { re: new RegExp(`^(.+?)\\s*[x×]\\s*(${NUM})$`, "i"), name: 1, num: 2 },
  // „piwo 6” (ale nie „mleko 3,2%”: tam liczba nie kończy tekstu)
  { re: new RegExp(`^(.+?)\\s+(${NUM})$`, "i"), name: 1, num: 2 },
];

// Po liczbie Polacy piszą dopełniacz („2 kg pomidorów”), a na liście chcemy mianownik
// („Pomidory”). Pełna odmiana wymagałaby słownika morfologicznego, więc mamy listę
// najczęstszych produktów. Klucze bez polskich znaków: działa też „pomidorow”.
const NOMINATIVE: Record<string, string> = {
  pomidorow: "pomidory", ogorkow: "ogórki", ziemniakow: "ziemniaki", jablek: "jabłka",
  bananow: "banany", cytryn: "cytryny", pomaranczy: "pomarańcze", mandarynek: "mandarynki",
  gruszek: "gruszki", sliwek: "śliwki", truskawek: "truskawki", malin: "maliny",
  borowek: "borówki", cebuli: "cebula", marchwi: "marchew", marchewek: "marchewki",
  papryki: "papryka", pieczarek: "pieczarki", awokado: "awokado", jajek: "jajka", jaj: "jaja",
  bulek: "bułki", bulki: "bułka", rogali: "rogale", chleba: "chleb", mleka: "mleko",
  masla: "masło", sera: "ser", serkow: "serki", jogurtow: "jogurty", kefirow: "kefiry",
  smietany: "śmietana", twarogu: "twaróg", piw: "piwa", piwa: "piwo", wody: "woda",
  wod: "wody", soku: "sok", sokow: "soki", kawy: "kawa", herbaty: "herbata", cukru: "cukier",
  maki: "mąka", ryzu: "ryż", makaronu: "makaron", kielbasy: "kiełbasa", szynki: "szynka",
  parowek: "parówki", kabanosow: "kabanosy", batonow: "batony", czekolad: "czekolady",
  czekolady: "czekolada", ciastek: "ciastka", chipsow: "chipsy", rolek: "rolki",
};

// Własna tabela zamiast String.normalize("NFD"): ten sam wynik w przeglądarce i w Hermesie.
const PL: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

/** „Pomidorów ” → „pomidorow”: klucz do porównań, odporny na wielkość liter i polskie znaki. */
export function nameKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => PL[ch] ?? ch);
}

function unitLabel(raw: string): string {
  const word = raw.toLowerCase();
  return UNITS.find(([re]) => re.test(word))?.[1] ?? word;
}

/** Pierwsze słowo w mianowniku, pierwsza litera wielka: „pomidorów malinowych” → „Pomidory malinowych”. */
function tidyName(raw: string): string {
  const [first = "", ...rest] = raw.trim().split(/\s+/);
  const nominative = NOMINATIVE[nameKey(first)];
  const words = [nominative ?? first, ...rest].join(" ").slice(0, 120); // limit nazwy w API
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Jeden produkt: „2 kg pomidorów” → { Pomidory, „2 kg”, owoce_warzywa }. */
export function parseOne(text: string): ParsedItem | null {
  const input = text.trim().replace(/\s+/g, " ");
  if (!input) return null;
  for (const p of PATTERNS) {
    const m = p.re.exec(input);
    if (!m) continue;
    const num = m[p.num]!.replace(".", ",");
    const unit = p.unit ? unitLabel(m[p.unit]!) : null;
    const name = tidyName(m[p.name]!);
    if (!name || /^\d/.test(name)) continue; // „2 3” to nie produkt
    const quantity = (unit ? `${num} ${unit}` : num).slice(0, 40); // limit ilości w API
    return { name, quantity, category: guessCategory(name) };
  }
  const name = tidyName(input);
  return { name, quantity: null, category: guessCategory(name) };
}

/**
 * Całe pole: przecinki, średniki i nowe linie rozdzielają produkty, więc wklejona
 * lista z komunikatora („mleko, chleb, 6 jajek”) od razu staje się trzema produktami.
 */
export function parseItemInput(text: string): ParsedItem[] {
  return text
    .split(/[,;\n]+/)
    .map(parseOne)
    .filter((p): p is ParsedItem => p !== null);
}

export interface Suggestion {
  name: string;
  category: Category;
  quantity: string | null;
  uses: number;
}

/**
 * Podpowiedzi do pola „Co kupić?”.
 * - Puste pole: najczęściej kupowane produkty, których nie ma teraz na liście do kupienia.
 * - Tekst: produkty z historii, w których któreś słowo zaczyna się od wpisanego tekstu.
 */
export function suggest(query: string, history: Suggestion[], onList: string[], limit = 6): Suggestion[] {
  const taken = new Set(onList.map(nameKey));
  const fresh = history.filter((s) => !taken.has(nameKey(s.name)));
  const q = nameKey(query);
  if (!q) return fresh.slice(0, limit);
  return fresh
    .filter((s) => {
      const key = nameKey(s.name);
      return key !== q && (key.startsWith(q) || key.split(" ").some((w) => w.startsWith(q)));
    })
    .slice(0, limit);
}
