import { nameKey, parseItemInput, parseOne, suggest, type Suggestion } from "../src/smartAdd";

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

test("same liczby to nie produkt: zostają nazwą", () => {
  expect(parseOne("2 3")?.quantity).toBeNull();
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
