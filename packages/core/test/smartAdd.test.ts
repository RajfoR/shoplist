import {
  findDuplicate,
  mergeQuantity,
  nameKey,
  normalizeQuantity,
  parseItemInput,
  parseOne,
  sameProduct,
  suggest,
  type Suggestion,
} from "../src/smartAdd";

test.each([
  ["2 kg pomidorów", "Pomidory", "2 kg", "owoce_warzywa"],
  ["2kg pomidorow", "Pomidory", "2 kg", "owoce_warzywa"],
  ["pomidory 2 kg", "Pomidory", "2 kg", "owoce_warzywa"],
  ["6 jajek", "Jajka", "6", "nabial"],
  ["3x mleko", "Mleko", "3", "nabial"],
  ["mleko x2", "Mleko", "2", "nabial"],
  ["mleko 2l", "Mleko", "2 l", "nabial"],
  ["2 litry mleka", "Mleko", "2 l", "nabial"],
  ["cola 0.5 l", "Cola", "0,5 l", "napoje"],
  ["4 butelki piwa", "Piwo", "4 butelki", "napoje"],
  ["2 opakowania makaronu", "Makaron", "2 op.", "spizarnia"],
  ["piwo 6", "Piwo", "6", "napoje"],
  ["chleb", "Chleb", null, "pieczywo"],
])("„%s” → %s · %s · %s", (input, name, quantity, category) => {
  expect(parseOne(input)).toEqual({ name, quantity, category });
});

test("procent w nazwie to nie ilość", () => {
  expect(parseOne("mleko 3,2%")).toEqual({ name: "Mleko 3,2%", quantity: null, category: "nabial" });
});

test("sama ilość to jeszcze nie produkt", () => {
  expect(parseOne("2 3")).toBeNull();
  expect(parseOne("osiem")).toBeNull();
  expect(parseOne("2 kg")).toBeNull();
  expect(parseItemInput("osiem")).toEqual([]);
});

test("wklejona lista z przecinkami i nowymi liniami to kilka produktów", () => {
  const items = parseItemInput("mleko, chleb;\n6 jajek,, ");
  expect(items.map((i) => [i.name, i.quantity])).toEqual([
    ["Mleko", null],
    ["Chleb", null],
    ["Jajka", "6"],
  ]);
});

test("nameKey: wielkość liter, spacje i polskie znaki nie mają znaczenia", () => {
  expect(nameKey("  Pomidorów ")).toBe(nameKey("pomidorow"));
});

const history: Suggestion[] = [
  { name: "Mleko", category: "nabial", quantity: "2 l", uses: 9 },
  { name: "Chleb żytni", category: "pieczywo", quantity: null, uses: 5 },
  { name: "Masło", category: "nabial", quantity: null, uses: 4 },
  { name: "Ser żółty", category: "nabial", quantity: null, uses: 2 },
];

test("puste pole: najczęstsze produkty, których nie ma teraz na liście", () => {
  expect(suggest("", history, ["mleko"]).map((s) => s.name)).toEqual(["Chleb żytni", "Masło", "Ser żółty"]);
});

test("pisanie: dopasowanie początku dowolnego słowa, bez polskich znaków", () => {
  expect(suggest("zyt", history, []).map((s) => s.name)).toEqual(["Chleb żytni"]);
  expect(suggest("ma", history, []).map((s) => s.name)).toEqual(["Masło"]);
});

test("nie podpowiada dokładnie tego, co już wpisano", () => {
  expect(suggest("masło", history, [])).toEqual([]);
});

describe("stare wpisy w historii („Iphona”, „Mydeł 8”, „2szt”) wyglądają jak nowe", () => {
  const legacy: Suggestion[] = [
    { name_key: "iphona", name: "Iphona", category: "inne", quantity: "1 szt.", uses: 3 },
    { name_key: "osiem", name: "Osiem", category: "inne", quantity: null, uses: 2 },
    { name_key: "mydel", name: "Mydeł", category: "inne", quantity: "8", uses: 2 },
    { name_key: "jablko", name: "Jabłko", category: "owoce_warzywa", quantity: "2szt", uses: 1 },
    // Poprawka użytkownika (nazwa ≠ klucz) zostaje dokładnie taka, jak ją ustawił.
    { name_key: "kubus", name: "Kubuś Marchew", category: "napoje", quantity: null, uses: 1 },
  ];

  test("nazwy, kategorie i ilości po nowemu, bez wpisów, które nie są produktem", () => {
    expect(suggest("", legacy, []).map((s) => [s.name, s.category, s.quantity])).toEqual([
      ["iPhone", "elektronika", "1 szt."],
      ["Mydła", "zdrowie", "8"],
      ["Jabłko", "owoce_warzywa", "2 szt."],
      ["Kubuś Marchew", "napoje", null],
    ]);
  });

  test("nie podpowiada produktu, który już jest na liście w innej formie", () => {
    expect(suggest("", legacy, ["Jabłka"]).map((s) => s.name)).not.toContain("Jabłko");
  });
});

test.each([
  ["2szt", "2 szt."],
  ["5 paczka", "5 paczek"],
  ["1,5 l", "1,5 l"],
  ["dużo", "dużo"],
])("normalizeQuantity(%s) → %s", (input, expected) => {
  expect(normalizeQuantity(input)).toBe(expected);
});

test.each([
  ["Piwo", "Piwa", true],
  ["Bułka", "bułki", true],
  ["Jajka", "jajko", true],
  ["Pomidory", "pomidor", true],
  ["Ser żółty", "sera żółty", true],
  ["Mleko", "Mleko 3,2%", false],
  ["Ser", "Serek", false],
  ["Piwo", "Wino", false],
])("sameProduct(%s, %s) → %s", (a, b, expected) => {
  expect(sameProduct(a, b)).toBe(expected);
});

test.each([
  ["8", "1", "9"],
  [null, null, "2"],
  ["3", null, "4"],
  ["2 kg", "1,5 kg", "3,5 kg"],
  ["2 kg", "2", "4 kg"],
  ["2 kg", null, null],
  [null, "2 kg", "2 kg"],
  ["1 paczka", "1 paczka", "2 paczki"],
  ["4 paczki", "1 paczka", "5 paczek"],
  ["4 paczki", "1", "5 paczek"],
  ["2 kg", "3 szt.", null],
  ["3", "1 kg", null],
  ["dużo", "1", null],
])("mergeQuantity(%s, %s) → %s", (a, b, expected) => {
  expect(mergeQuantity(a, b)).toBe(expected);
});

test("findDuplicate pomija kupione", () => {
  const items = [
    { id: "1", name: "Piwa", checked: true },
    { id: "2", name: "Piwa", checked: false },
  ];
  expect(findDuplicate("piwo", items)?.id).toBe("2");
  expect(findDuplicate("wino", items)).toBeUndefined();
});

test("limit: 5 przy pustym polu, 4 podczas pisania", () => {
  const many: Suggestion[] = ["Mleko", "Masło", "Makaron", "Marchew", "Majonez", "Mąka", "Miód"].map((name, i) => ({
    name,
    category: "inne",
    quantity: null,
    uses: 10 - i,
  }));
  expect(suggest("", many, [])).toHaveLength(5);
  expect(suggest("m", many, [])).toHaveLength(4);
});
