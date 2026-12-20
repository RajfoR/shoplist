import { CATEGORIES, categoryInfo, groupByCategory, guessCategory } from "../src/categories";
import { item } from "./fixtures";

describe("guessCategory", () => {
  test.each([
    ["Mleko 3,2%", "nabial"],
    ["maslo", "nabial"], // bez polskich znaków
    ["Masło Łaciate", "nabial"],
    ["Jajka", "nabial"],
    ["Chleb żytni", "pieczywo"],
    ["Pomidory", "owoce_warzywa"],
    ["Winogrona", "owoce_warzywa"], // nie napoje (wino)
    ["Wino czerwone", "napoje"],
    ["Serwetki", "chemia"], // nie nabiał (ser)
    ["Ser żółty", "nabial"],
    ["Makaron penne", "spizarnia"],
    ["Proszek do pieczenia", "spizarnia"], // dłuższe dopasowanie niż „proszek” (chemia)
    ["Proszek do prania", "chemia"],
    ["Pierś z kurczaka", "mieso_ryby"],
    ["Lody waniliowe", "mrozonki"],
    ["Coca-Cola", "napoje"],
    ["Żelki", "slodycze"],
    ["Papier toaletowy", "chemia"],
    ["Bateria AA", "chemia"],
    ["Gwoździe", "inne"],
  ])("%s → %s", (name, expected) => {
    expect(guessCategory(name)).toBe(expected);
  });
});

describe("groupByCategory", () => {
  test("grupy w kolejności alejek, bez pustych, kolejność w grupie zachowana", () => {
    const items = [
      item("a", { category: "chemia" }),
      item("b", { category: "nabial" }),
      item("c", { category: "owoce_warzywa" }),
      item("d", { category: "nabial" }),
    ];
    const groups = groupByCategory(items);
    expect(groups.map((g) => g.category.id)).toEqual(["owoce_warzywa", "nabial", "chemia"]);
    expect(groups[1]!.items.map((i) => i.id)).toEqual(["b", "d"]);
  });

  test("nieznana kategoria (np. ze starszego serwera) trafia do „Inne”", () => {
    const groups = groupByCategory([item("a", { category: "samochody" as never })]);
    expect(groups.map((g) => g.category.id)).toEqual(["inne"]);
  });
});

test("każda kategoria ma polską nazwę i własny kolor; „Inne” na końcu", () => {
  expect(CATEGORIES).toHaveLength(13);
  expect(new Set(CATEGORIES.map((c) => c.color)).size).toBe(CATEGORIES.length);
  for (const c of CATEGORIES) expect(c.color).toMatch(/^#[0-9a-f]{6}$/);
  expect(CATEGORIES.at(-1)!.id).toBe("inne");
  expect(categoryInfo("nabial").label).toBe("Nabiał i jajka");
});
