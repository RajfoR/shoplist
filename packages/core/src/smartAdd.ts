// Inteligentne dodawanie: z jednego pola tekstowego robimy nazwę, ilość i kategorię.
// Czyste funkcje (bez Reacta i sieci), wspólne dla weba i mobilki, łatwe do testowania.
//
// Kolejność: liczba i jednostka → forma podstawowa nazwy (zależnie od gramatyki liczebnika)
// → poprawki z historii listy („uczenie się”) → kategoria.
import type { Category } from "@shoplist/api-client";

import { guessCategory } from "./categories";
import { plural } from "./time";

export interface ParsedItem {
  name: string;
  quantity: string | null;
  category: Category;
}

export interface Suggestion {
  /** Klucz wpisu w historii (małe litery). Stare formy po poprawce wskazują na nową nazwę. */
  name_key?: string;
  name: string;
  category: Category;
  quantity: string | null;
  uses: number;
}

// ---------------------------------------------------------------------------
// Normalizacja

// Własna tabela zamiast String.normalize("NFD"): ten sam wynik w przeglądarce i w Hermesie.
const PL: Record<string, string> = { ą: "a", ć: "c", ę: "e", ł: "l", ń: "n", ó: "o", ś: "s", ź: "z", ż: "z" };

/** „Pomidorów ” → „pomidorow”: klucz porównań, odporny na wielkość liter i polskie znaki. */
export function nameKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[ąćęłńóśźż]/g, (ch) => PL[ch] ?? ch);
}

// ---------------------------------------------------------------------------
// Liczby i jednostki

const WORD_NUMBERS: Record<string, string> = {
  jeden: "1", jedna: "1", jedno: "1", dwa: "2", dwie: "2", trzy: "3", cztery: "4", piec: "5",
  szesc: "6", siedem: "7", osiem: "8", dziewiec: "9", dziesiec: "10", dwanascie: "12",
  pol: "0,5", poltora: "1,5", poltorej: "1,5",
};

interface Unit {
  /** Formy do rozpoznania (bez polskich znaków). */
  match: RegExp;
  /** Skrót („kg”) albo trzy formy do odmiany („paczka / paczki / paczek”). */
  label: string | [string, string, string];
}

const UNITS: Unit[] = [
  { match: /^(kg|kilo|kilogram|kilogramy|kilograma|kilogramow)$/, label: "kg" },
  { match: /^(g|gr|gram|gramy|grama|gramow)$/, label: "g" },
  { match: /^(dag|dkg|deko|dekagram|dekagramy|dekagramow)$/, label: "dag" },
  { match: /^(l|litr|litry|litra|litrow)$/, label: "l" },
  { match: /^(ml|mililitr|mililitry|mililitrow)$/, label: "ml" },
  { match: /^(szt|sztuka|sztuki|sztuk)$/, label: "szt." },
  { match: /^(op|opak|opakowanie|opakowania|opakowan)$/, label: "op." },
  { match: /^(paczka|paczki|paczek)$/, label: ["paczka", "paczki", "paczek"] },
  { match: /^(but|butelka|butelki|butelek)$/, label: ["butelka", "butelki", "butelek"] },
  { match: /^(puszka|puszki|puszek)$/, label: ["puszka", "puszki", "puszek"] },
  { match: /^(sloik|sloiki|sloikow)$/, label: ["słoik", "słoiki", "słoików"] },
  { match: /^(rolka|rolki|rolek)$/, label: ["rolka", "rolki", "rolek"] },
  { match: /^(karton|kartony|kartonow)$/, label: ["karton", "kartony", "kartonów"] },
  { match: /^(worek|worki|workow)$/, label: ["worek", "worki", "worków"] },
  { match: /^(peczek|peczki|peczkow)$/, label: ["pęczek", "pęczki", "pęczków"] },
  { match: /^(kostka|kostki|kostek)$/, label: ["kostka", "kostki", "kostek"] },
  { match: /^(tabliczka|tabliczki|tabliczek)$/, label: ["tabliczka", "tabliczki", "tabliczek"] },
  { match: /^(glowka|glowki|glowek)$/, label: ["główka", "główki", "główek"] },
];

const GLUED_UNIT =
  /(\d)(kg|kilo|g|gr|dag|dkg|l|litr|litry|litra|ml|szt|sztuk|sztuki|op|opak)(?=\.|\s|$)/gi;

function findUnit(token: string): Unit | undefined {
  const key = nameKey(token).replace(/\.$/, "");
  return UNITS.find((u) => u.match.test(key));
}

function isNumber(token: string): boolean {
  return /^\d+(?:[.,]\d+)?$/.test(token);
}

function formatQuantity(num: string, unit: Unit | undefined): string {
  const n = num.replace(".", ",");
  if (!unit) return n;
  if (typeof unit.label === "string") return `${n} ${unit.label}`;
  const [one, few, many] = unit.label;
  const value = Number(num.replace(",", "."));
  // Ułamki („0,5 paczki”) jak „kilka”: dopełniacz liczby pojedynczej = forma „few”.
  const word = Number.isInteger(value) ? plural(value, one, few, many) : few;
  return `${n} ${word}`;
}

// ---------------------------------------------------------------------------
// Forma podstawowa nazwy

/**
 * Słownik form podstawowych (mianownik): sprawdzamy nim, czy kandydat z reguł odmiany
 * jest prawdziwym słowem. Dzięki temu „mleka” → „mleko”, ale „chleba” → „chleb”.
 */
const LEXICON = new Map(
  `pomidor pomidory ogórek ogórki ziemniak ziemniaki jabłko jabłka banan banany cytryna cytryny
  pomarańcza pomarańcze mandarynka mandarynki gruszka gruszki śliwka śliwki truskawka truskawki
  malina maliny borówka borówki cebula cebule marchew marchewka marchewki papryka papryki pieczarka
  pieczarki czosnek kapusta sałata brokuł brokuły kalafior awokado kiwi ananas arbuz melon winogrona
  rzodkiewka rzodkiewki burak buraki szpinak rukola cukinia bakłażan seler pietruszka koperek imbir
  limonka limonki nektarynka nektarynki brzoskwinia brzoskwinie
  chleb chleby bułka bułki rogal rogale bagietka bagietki kajzerka kajzerki rogalik rogaliki
  croissant tortilla tortille chałka grahamka
  mleko masło ser sery serek serki jogurt jogurty kefir kefiry maślanka śmietana twaróg jajko jajka
  jaja mozzarella feta skyr parmezan budyń
  mięso kurczak kurczaki filet filety pierś piersi schab karkówka wołowina wieprzowina indyk szynka
  kiełbasa kiełbaski parówka parówki boczek salami ryba ryby łosoś dorsz krewetki kabanos kabanosy
  udko udka skrzydełka pasztet kaszanka mielone
  makaron ryż kasza mąka cukier sól pieprz olej oliwa ocet konserwa kukurydza fasola ciecierzyca
  soczewica sos ketchup musztarda majonez płatki musli dżem miód kawa herbata kakao bulion
  koncentrat tuńczyk passata drożdże
  lody frytki pizza pierogi
  woda wody sok soki cola napój napoje piwo piwa wino wina energetyk energetyki lemoniada kompot
  oranżada tonik nektar
  czekolada czekolady cukierki baton batony ciastka ciastko wafelek wafelki chipsy paluszki żelki
  lizak lizaki herbatniki drożdżówka drożdżówki pączek pączki krakersy popcorn orzeszki
  papier ręcznik ręczniki płyn proszek kapsułki gąbka gąbki worki folia żarówka żarówki baterie
  świeczki zapałki ścierka ścierki
  mydło mydła szampon odżywka pasta szczoteczka dezodorant krem balsam chusteczki pieluchy podpaski
  tampony patyczki waciki plastry witaminy leki tabletki syrop maść
  karma żwirek przysmaki smycz obroża
  iphone telefon smartfon ładowarka ładowarki kabel kable słuchawki tablet laptop myszka klawiatura
  pendrive powerbank głośnik monitor telewizor pilot router konsola`
    .split(/\s+/)
    .filter(Boolean)
    .map((w): [string, string] => [nameKey(w), w]),
);

// Nieregularne (oboczności, zanik samogłoski): reguły ich nie zgadną.
const IRREGULAR: Record<string, string> = {
  cukru: "cukier", twarogu: "twaróg", jablek: "jabłka", jajek: "jajka", jaj: "jaja", ciastek: "ciastka",
  piw: "piwa", wod: "wody", marchwi: "marchew", soli: "sól", ryb: "ryby", czekolad: "czekolady",
  cytryn: "cytryny", malin: "maliny", win: "wina", kiwi: "kiwi", awokado: "awokado", mies: "mięsa",
  pieprzu: "pieprz", czosnku: "czosnek", koperku: "koperek", miodu: "miód", lodu: "lód", ogorka: "ogórek", paczkow: "pączki", lodow: "lody",
  chusteczek: "chusteczki", pieluch: "pieluchy", baterii: "baterie", zapalek: "zapałki",
  sluchawek: "słuchawki", ladowarek: "ładowarki", kabli: "kable", winogron: "winogrona",
};

// Dwuznaczne: „piwa” to liczba mnoga i dopełniacz od „piwo”. Po jednostce
// („4 butelki piwa”, „2 l wody”) chodzi o liczbę pojedynczą.
const AFTER_UNIT: Record<string, string> = { piwa: "piwo", wody: "woda", wina: "wino", soki: "sok" };

// Pisownia marek: „iphone” → „iPhone”.
const BRANDS: Record<string, string> = {
  iphone: "iPhone", ipad: "iPad", airpods: "AirPods", macbook: "MacBook", xbox: "Xbox",
  playstation: "PlayStation", "coca-cola": "Coca-Cola", pepsi: "Pepsi", samsung: "Samsung",
  nutella: "Nutella", whiskas: "Whiskas", pedigree: "Pedigree", domestos: "Domestos",
};

/** Przejście końcówki: jaki koniec zamienić na jaki (na oryginalnym słowie, z polskimi znakami). */
// „[óo]w”: działa też, gdy ktoś pisze bez polskich znaków („pomidorow”).
const RULES: [RegExp, string][] = [
  // miękkie spółgłoski: Kubusiów → Kubuś, koni → koń
  [/si[óo]w$/, "ś"],
  [/ci[óo]w$/, "ć"],
  [/ni[óo]w$/, "ń"],
  [/zi[óo]w$/, "ź"],
  [/e[łl]$/, "ła"], // mydeł → mydła (wtrącone „e” w dopełniaczu liczby mnogiej)
  [/e[łl]$/, "ło"],
  [/[óo]w$/, "y"], // pomidorów → pomidory
  [/([kg])[óo]w$/, "$1i"], // ogórków → ogórki
  [/[óo]w$/, ""], // chipsów → chips (sprawdzane słownikiem)
  [/ek$/, "ki"], // bułek → bułki
  [/ek$/, "ka"],
  [/([kg])i$/, "$1a"], // mąki → mąka
  [/y$/, "a"], // kawy → kawa
  [/i$/, "a"], // cebuli → cebula
  [/u$/, ""], // soku → sok
  [/a$/, "o"], // mleka → mleko
  [/a$/, ""], // chleba → chleb
  [/a$/, "e"], // iphona → iphone
  [/y$/, ""],
  [/i$/, ""],
];

// Pewne nawet bez słownika (nowe słowa, marki): dopełniacz liczby mnogiej.
const STRONG_RULES: [RegExp, string][] = [
  [/([kg])[óo]w$/, "$1i"],
  [/[óo]w$/, "y"],
  [/ek$/, "ki"],
];

type Grammar = "nominative" | "genitive";

function candidates(word: string): string[] {
  const out: string[] = [];
  const irregular = IRREGULAR[nameKey(word)];
  if (irregular) out.push(irregular);
  for (const [re, to] of RULES) if (re.test(word)) out.push(word.replace(re, to));
  return out;
}

/** Słowo w mianowniku: najpierw historia i słownik, potem pewne reguły (tylko po liczebniku). */
function baseForm(word: string, grammar: Grammar, known: Set<string>, afterUnit = false): { word: string; changed: boolean } {
  const key = nameKey(word);
  const single = afterUnit ? AFTER_UNIT[key] : undefined;
  if (single) return { word: single, changed: true };
  const isKnown = (w: string) => LEXICON.has(nameKey(w)) || known.has(nameKey(w));
  // Ze słownika bierzemy jego pisownię: „miod” → „miód”.
  const spelled = (w: string) => LEXICON.get(nameKey(w)) ?? w;
  const irregular = IRREGULAR[key];
  if (irregular && grammar === "genitive") return { word: irregular, changed: true };
  // Po jednostce („tabliczka czekolady”) końcówka -y/-i/-a to zwykle dopełniacz liczby
  // pojedynczej, nawet gdy to samo słowo istnieje jako liczba mnoga.
  if (afterUnit && /[yia]$/.test(word)) {
    const singular = candidates(word).find((c) => !/[yi]$/.test(c) && isKnown(c));
    if (singular) return { word: spelled(singular), changed: true };
  }
  if (isKnown(word)) return { word: spelled(word), changed: nameKey(word) !== key || spelled(word) !== word };
  const hit = candidates(word).find(isKnown);
  if (hit) return { word: spelled(hit), changed: true };
  if (grammar === "genitive") {
    for (const [re, to] of STRONG_RULES) if (re.test(word)) return { word: word.replace(re, to), changed: true };
  }
  return { word, changed: false };
}

/** Przymiotniki za rzeczownikiem w dopełniaczu: „pomidorów malinowych” → „pomidory malinowe”. */
function adjective(word: string, noun: string): string {
  if (/ych$/.test(word)) return word.replace(/ych$/, "e");
  if (/ich$/.test(word)) return word.replace(/ich$/, "ie");
  if (/ej$/.test(word)) return word.replace(/ej$/, "a");
  if (/iego$/.test(word)) return word.replace(/iego$/, "i");
  if (/ego$/.test(word)) return word.replace(/ego$/, /o$/.test(noun) ? "e" : "y");
  return word;
}

function tidyName(raw: string, grammar: Grammar, known: Set<string>, afterUnit = false): string {
  const [first = "", ...rest] = raw.trim().split(/\s+/);
  const head = baseForm(first, grammar, known, afterUnit);
  const tail = head.changed ? rest.map((w) => adjective(w, head.word)) : rest;
  const words = [head.word, ...tail].map(brandCase).join(" ").slice(0, 120);
  // Marki zachowują swoją pisownię („iPhone”), reszta zaczyna się wielką literą.
  return words !== [head.word, ...tail].join(" ").slice(0, 120) && /^[a-z]/.test(words)
    ? words
    : words.charAt(0).toUpperCase() + words.slice(1);
}

/** „iphone” → „iPhone”, także odmienione: „iphony” → „iPhony”. */
function brandCase(word: string): string {
  const key = nameKey(word);
  const exact = BRANDS[key];
  if (exact) return exact;
  for (const [brand, spelled] of Object.entries(BRANDS)) {
    const stem = brand.slice(0, -1);
    if (stem.length >= 4 && key.startsWith(stem)) return spelled.slice(0, stem.length) + word.slice(stem.length);
  }
  return word;
}

/** Gramatyka liczebnika: 1 i 2–4 (poza 12–14) łączą się z mianownikiem, reszta z dopełniaczem. */
function grammarAfter(num: string): Grammar {
  const value = Number(num.replace(",", "."));
  if (!Number.isInteger(value)) return "genitive";
  if (value === 1) return "nominative";
  const last = value % 10;
  const lastTwo = value % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "nominative" : "genitive";
}

// ---------------------------------------------------------------------------
// Rozbiór

const VERBS = /^(kup|kupic|kupcie|wez|wezcie|dokup|dokupic|potrzebne|potrzebny|potrzebna)$/;

function tokenize(text: string): string[] {
  return (
    text
      .trim()
      // „500g”, „1szt”, „1,5l” → „500 g”; tylko przed jednostką, więc „7up” zostaje
      .replace(GLUED_UNIT, "$1 $2")
      // „x2”, „2x”, „×3” → osobny znak mnożenia
      .replace(/(^|\s)[x×](\d)/gi, "$1x $2")
      .replace(/(\d)\s*[x×](\s|$)/gi, "$1 x$2")
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => WORD_NUMBERS[nameKey(t)] ?? t)
      .map((t) => (/^\d+\/\d+$/.test(t) ? String(Number(t.split("/")[0]) / Number(t.split("/")[1])) : t))
  );
}

interface Split {
  name: string;
  num: string | null;
  unit: Unit | undefined;
  grammar: Grammar;
}

function split(tokens: string[]): Split | null {
  const t = [...tokens];
  while (t.length > 1 && VERBS.test(nameKey(t[0]!))) t.shift();
  if (t.length === 0) return null;
  const join = (from: number, to = t.length) => t.slice(from, to).join(" ");
  const isX = (s: string | undefined) => s === "x" || s === "×";

  // Na początku: „2 kg pomidorów”, „3 x mleko”, „6 jajek”, „paczka chipsów” (= 1 paczka)
  if (isNumber(t[0]!) && t.length > 1) {
    const unit = findUnit(t[1]!);
    if (unit && t.length > 2) return { name: join(2), num: t[0]!, unit, grammar: "genitive" };
    if (isX(t[1]) && t.length > 2) return { name: join(2), num: t[0]!, unit: undefined, grammar: "nominative" };
    if (!unit && !isX(t[1])) return { name: join(1), num: t[0]!, unit: undefined, grammar: grammarAfter(t[0]!) };
  }
  // „kilo jabłek”, „litr mleka”, „paczka chipsów”: jednostka bez liczby = 1.
  // Tylko pełne słowa (≥ 3 litery), żeby „l” czy „g” na początku nazwy nie były jednostką.
  const leadingUnit = findUnit(t[0]!);
  if (leadingUnit && nameKey(t[0]!).replace(/\.$/, "").length >= 3 && t.length > 1) {
    return { name: join(1), num: "1", unit: leadingUnit, grammar: "genitive" };
  }

  // Na końcu: „pomidory 2 kg”, „mleko x2”, „iphone 1szt”, „piwo 6” (użytkownik pisze mianownik)
  const n = t.length;
  if (n >= 3 && isNumber(t[n - 2]!) && findUnit(t[n - 1]!)) {
    return { name: join(0, n - 2), num: t[n - 2]!, unit: findUnit(t[n - 1]!), grammar: "nominative" };
  }
  if (n >= 3 && isX(t[n - 2]) && isNumber(t[n - 1]!)) {
    return { name: join(0, n - 2), num: t[n - 1]!, unit: undefined, grammar: "nominative" };
  }
  if (n >= 2 && isNumber(t[n - 1]!)) {
    return { name: join(0, n - 1), num: t[n - 1]!, unit: undefined, grammar: "nominative" };
  }
  return { name: join(0), num: null, unit: undefined, grammar: "nominative" };
}

/** Wpis z historii pasujący do nazwy: dokładnie albo po formie podstawowej („iphona” = „iphone”). */
function fromHistory(name: string, history: Suggestion[]): Suggestion | undefined {
  const key = nameKey(name);
  const byKey = (k: string) => history.find((s) => (s.name_key ?? nameKey(s.name)) === k || nameKey(s.name) === k);
  return byKey(key) ?? (key.includes(" ") ? undefined : candidates(name).map((c) => byKey(nameKey(c))).find(Boolean));
}

/** Jeden produkt: „2 kg pomidorów” → { Pomidory, „2 kg”, owoce_warzywa }. */
export function parseOne(text: string, history: Suggestion[] = []): ParsedItem | null {
  const tokens = tokenize(text);
  // „osiem”, „2 kg”, „x3”: sama ilość to jeszcze nie produkt (czekamy na nazwę).
  if (tokens.every((t) => isNumber(t) || t === "x" || findUnit(t))) return null;
  const s = split(tokens);
  if (!s || !s.name) {
    const raw = text.trim();
    return raw ? { name: raw.charAt(0).toUpperCase() + raw.slice(1), quantity: null, category: guessCategory(raw) } : null;
  }
  const known = new Set(history.flatMap((h) => [nameKey(h.name), h.name_key ?? ""]).filter(Boolean));
  const learned = fromHistory(s.name, history);
  // Jednostka przed nazwą („2 kg pomidorów”) = dopełniacz; po nazwie („pomidory 2 kg”) = mianownik.
  const name = learned?.name ?? tidyName(s.name, s.grammar, known, s.unit !== undefined && s.grammar === "genitive");
  const quantity = s.num ? formatQuantity(s.num, s.unit).slice(0, 40) : null;
  // Historia (czyli poprawki użytkownika) wygrywa ze słownikiem.
  return { name, quantity, category: fromHistory(name, history)?.category ?? learned?.category ?? guessCategory(name) };
}

/**
 * Całe pole: przecinki, średniki i nowe linie rozdzielają produkty, więc wklejona
 * lista z komunikatora („mleko, chleb, 6 jajek”) od razu staje się trzema produktami.
 */
export function parseItemInput(text: string, history: Suggestion[] = []): ParsedItem[] {
  return text
    .split(/[,;\n]+/)
    .map((part) => parseOne(part, history))
    .filter((p): p is ParsedItem => p !== null);
}

/** „2szt” → „2 szt.”, „5 paczka” → „5 paczek”: ilość w tym samym zapisie co z parsera. */
export function normalizeQuantity(quantity: string | null): string | null {
  if (!quantity) return null;
  const t = tokenize(quantity);
  if (t.length === 1 && isNumber(t[0]!)) return formatQuantity(t[0]!, undefined);
  if (t.length === 2 && isNumber(t[0]!) && findUnit(t[1]!)) return formatQuantity(t[0]!, findUnit(t[1]!));
  return quantity.trim();
}

/**
 * Wpis z historii w aktualnym zapisie. Historia pamięta nazwy tak, jak je kiedyś wpisano
 * (np. starszym parserem: „Iphona”, „Mydeł”), a chip ma pokazać „iPhone”, „Mydła”.
 * Poprawki użytkownika (inna nazwa niż klucz) zostają nietknięte.
 */
function cleanSuggestion(s: Suggestion): Suggestion | null {
  const corrected = s.name_key !== undefined && nameKey(s.name) !== s.name_key;
  const parsed = corrected ? null : parseOne(s.name);
  if (!corrected && !parsed) return null; // np. „Osiem”: to nie był produkt
  return {
    ...s,
    name: parsed?.name ?? s.name,
    category: s.category === "inne" && parsed ? parsed.category : s.category,
    quantity: normalizeQuantity(s.quantity),
  };
}

/**
 * Podpowiedzi do pola „Co kupić?”.
 * - Puste pole: najczęściej kupowane produkty, których nie ma teraz na liście do kupienia.
 * - Tekst: produkty z historii, w których któreś słowo zaczyna się od wpisanego tekstu.
 */
export function suggest(query: string, history: Suggestion[], onList: string[], limit?: number): Suggestion[] {
  const taken = new Set(onList.map(nameKey));
  const seen = new Set<string>();
  // Po poprawce dwa wpisy (stara i nowa forma) wskazują na tę samą nazwę: pokazujemy raz.
  const fresh = history
    .map(cleanSuggestion)
    .filter((s): s is Suggestion => s !== null)
    .filter((s) => {
      const key = nameKey(s.name);
      if (taken.has(key) || seen.has(key) || onList.some((n) => sameProduct(n, s.name))) return false;
      seen.add(key);
      return true;
    });
  const q = nameKey(query);
  // Puste pole: 5 najczęstszych. Pisanie: 4 najlepiej pasujące. Więcej nikt nie przegląda.
  if (!q) return fresh.slice(0, limit ?? 5);
  return fresh
    .filter((s) => {
      const key = nameKey(s.name);
      return key !== q && (key.startsWith(q) || key.split(" ").some((w) => w.startsWith(q)));
    })
    .slice(0, limit ?? 4);
}

// ---------------------------------------------------------------------------
// Duplikaty: „piwo” to ten sam produkt co „Piwa 8” na liście

/** Klucze, pod którymi słowo może występować: ono samo i jego formy z reguł odmiany. */
function forms(word: string): Set<string> {
  return new Set([nameKey(word), ...candidates(word).map(nameKey)]);
}

/** Ta sama rzecz w innej liczbie lub przypadku: „Piwo” = „Piwa”, „Bułka” = „bułki”. */
export function sameProduct(a: string, b: string): boolean {
  if (nameKey(a) === nameKey(b)) return true;
  const [headA = "", ...restA] = nameKey(a).split(" ");
  const [headB = "", ...restB] = nameKey(b).split(" ");
  if (restA.join(" ") !== restB.join(" ") || headA.length < 3 || headB.length < 3) return false;
  const fa = forms(headA);
  return [...forms(headB)].some((f) => f.length >= 3 && fa.has(f));
}

interface Amount {
  value: number;
  unit: Unit | undefined;
}

function amount(quantity: string): Amount | null {
  const t = tokenize(quantity);
  const first = t[0] ?? "";
  if (!isNumber(first) || t.length > 2) return null;
  const unit = t[1] ? findUnit(t[1]) : undefined;
  if (t[1] && !unit) return null;
  return { value: Number(first.replace(",", ".")), unit };
}

/**
 * Nowa ilość po dołożeniu do produktu, który już jest na liście. `null` = nic nie zmieniać
 * („jabłka” przy „Jabłka 2 kg” to po prostu ten sam produkt, a nie +1).
 *
 * - „8” + „1” = „9”, „1 kg” + „1,5 kg” = „2,5 kg”, „1 paczka” + „1 paczka” = „2 paczki”
 * - liczba bez jednostki przejmuje jednostkę z listy: „2 kg” + „2” = „4 kg”
 * - na liście bez ilości: nowa ilość („Chleb” + „2 szt.” = „2 szt.”), a bez ilości obu: „2”
 * - różne jednostki (kg i szt.): nie zgadujemy przelicznika, nic nie zmieniamy
 */
export function mergeQuantity(existing: string | null, added: string | null): string | null {
  if (added === null) {
    // Bez ilości: przy liczonych sztukach to +1 („Chleb” → „2”), przy kg/l nic nie zmieniamy.
    if (existing === null) return "2";
    const current = amount(existing);
    return current && current.unit === undefined ? formatQuantity(String(current.value + 1), undefined) : null;
  }
  if (existing === null) return added;
  const a = amount(existing);
  const b = amount(added);
  if (!a || !b) return null;
  const unit = b.unit ?? a.unit;
  if (a.unit !== undefined && b.unit !== undefined && a.unit !== b.unit) return null;
  if (a.unit === undefined && b.unit !== undefined) return null;
  const sum = Math.round((a.value + b.value) * 1000) / 1000;
  return formatQuantity(String(sum), unit);
}

/** Produkt czekający na liście, który jest tym samym co nowo wpisany. */
export function findDuplicate<T extends { name: string; checked: boolean }>(name: string, items: T[]): T | undefined {
  return items.find((i) => !i.checked && sameProduct(i.name, name));
}
