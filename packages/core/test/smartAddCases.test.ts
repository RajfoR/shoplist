/**
 * Tabela skuteczności parsera: jak ktoś realnie wpisuje produkty na telefonie.
 * Każdy wiersz: wpis → oczekiwana nazwa, ilość, kategoria.
 */
import { parseOne, type Suggestion } from "../src/smartAdd";

type Case = [string, string, string | null, string];

const cases: Case[] = [
  // Jednostki: odstępy, kropki, przyklejone liczby, pełne słowa
  ["2 kg pomidorów", "Pomidory", "2 kg", "owoce_warzywa"],
  ["2kg pomidorów", "Pomidory", "2 kg", "owoce_warzywa"],
  ["2kg pomidorow", "Pomidory", "2 kg", "owoce_warzywa"],
  ["pomidory 2kg", "Pomidory", "2 kg", "owoce_warzywa"],
  ["pomidory 2 kg", "Pomidory", "2 kg", "owoce_warzywa"],
  ["2 kilo ziemniaków", "Ziemniaki", "2 kg", "owoce_warzywa"],
  ["kilo jabłek", "Jabłka", "1 kg", "owoce_warzywa"],
  ["pół kilo sera", "Ser", "0,5 kg", "nabial"],
  ["0,5 kg sera", "Ser", "0,5 kg", "nabial"],
  ["500g sera", "Ser", "500 g", "nabial"],
  ["500 g sera żółtego", "Ser żółty", "500 g", "nabial"],
  ["20 dag szynki", "Szynka", "20 dag", "mieso_ryby"],
  ["20dkg szynki", "Szynka", "20 dag", "mieso_ryby"],
  ["mleko 2l", "Mleko", "2 l", "nabial"],
  ["2 litry mleka", "Mleko", "2 l", "nabial"],
  ["półtora litra wody", "Woda", "1,5 l", "napoje"],
  ["1,5l wody", "Woda", "1,5 l", "napoje"],
  ["cola 0.5 l", "Cola", "0,5 l", "napoje"],
  ["330 ml coli", "Cola", "330 ml", "napoje"],
  ["iphone 1szt", "iPhone", "1 szt.", "elektronika"],
  ["iphone 1 szt.", "iPhone", "1 szt.", "elektronika"],
  ["1 szt iphone", "iPhone", "1 szt.", "elektronika"],
  ["3 sztuki bułek", "Bułki", "3 szt.", "pieczywo"],
  ["2 opakowania makaronu", "Makaron", "2 op.", "spizarnia"],
  ["2 op. makaronu", "Makaron", "2 op.", "spizarnia"],

  // Jednostki liczone: odmiana etykiety jak w polszczyźnie
  ["paczka chipsów", "Chipsy", "1 paczka", "slodycze"],
  ["2 paczki chipsów", "Chipsy", "2 paczki", "slodycze"],
  ["5 paczek chipsów", "Chipsy", "5 paczek", "slodycze"],
  ["4 butelki piwa", "Piwo", "4 butelki", "napoje"],
  ["6 butelek wody", "Woda", "6 butelek", "napoje"],
  ["puszka tuńczyka", "Tuńczyk", "1 puszka", "spizarnia"],
  ["słoik miodu", "Miód", "1 słoik", "spizarnia"],
  ["2 rolki folii", "Folia", "2 rolki", "chemia"],
  ["karton mleka", "Mleko", "1 karton", "nabial"],
  ["worek ziemniaków", "Ziemniaki", "1 worek", "owoce_warzywa"],
  ["pęczek koperku", "Koperek", "1 pęczek", "owoce_warzywa"],
  ["kostka masła", "Masło", "1 kostka", "nabial"],
  ["2 kostki masła", "Masło", "2 kostki", "nabial"],
  ["tabliczka czekolady", "Czekolada", "1 tabliczka", "slodycze"],
  ["główka czosnku", "Czosnek", "1 główka", "owoce_warzywa"],

  // Sama liczba: gramatyka liczebnika (1 i 2–4 mianownik, 5+ dopełniacz)
  ["6 jajek", "Jajka", "6", "nabial"],
  ["10 jaj", "Jaja", "10", "nabial"],
  ["2 bułki", "Bułki", "2", "pieczywo"],
  ["5 bułek", "Bułki", "5", "pieczywo"],
  ["3 piwa", "Piwa", "3", "napoje"],
  ["6 piw", "Piwa", "6", "napoje"],
  ["5 bananów", "Banany", "5", "owoce_warzywa"],
  ["12 jogurtów", "Jogurty", "12", "nabial"],
  ["22 jogurty", "Jogurty", "22", "nabial"],
  ["5 ogórków", "Ogórki", "5", "owoce_warzywa"],
  ["8 parówek", "Parówki", "8", "mieso_ryby"],
  ["piwo 6", "Piwo", "6", "napoje"],
  ["chleb 1", "Chleb", "1", "pieczywo"],

  // Liczby słowami, mnożenie, ułamki
  ["dwa mleka", "Mleko", "2", "nabial"],
  ["dwie bułki", "Bułki", "2", "pieczywo"],
  ["trzy jogurty", "Jogurty", "3", "nabial"],
  ["pięć jajek", "Jajka", "5", "nabial"],
  ["3x mleko", "Mleko", "3", "nabial"],
  ["3 x mleko", "Mleko", "3", "nabial"],
  ["mleko x2", "Mleko", "2", "nabial"],
  ["mleko x 2", "Mleko", "2", "nabial"],
  ["mleko ×2", "Mleko", "2", "nabial"],
  ["1/2 kg sera", "Ser", "0,5 kg", "nabial"],

  // Dopełniacz w liczbie pojedynczej po jednostce
  ["1 kg mąki", "Mąka", "1 kg", "spizarnia"],
  ["1 kg mąki pszennej", "Mąka pszenna", "1 kg", "spizarnia"],
  ["kilo cukru", "Cukier", "1 kg", "spizarnia"],
  ["kilo ryżu", "Ryż", "1 kg", "spizarnia"],
  ["2 kg cebuli", "Cebula", "2 kg", "owoce_warzywa"],
  ["kilo marchwi", "Marchew", "1 kg", "owoce_warzywa"],
  ["kilo mięsa mielonego", "Mięso mielone", "1 kg", "mieso_ryby"],
  ["paczka kawy", "Kawa", "1 paczka", "spizarnia"],
  ["2 kg pomidorów malinowych", "Pomidory malinowe", "2 kg", "owoce_warzywa"],
  ["litr soku pomarańczowego", "Sok pomarańczowy", "1 l", "napoje"],
  ["kilo twarogu", "Twaróg", "1 kg", "nabial"],

  // Bez ilości: nazwa jak wpisana, wielka litera, kategoria
  ["chleb", "Chleb", null, "pieczywo"],
  ["mleko 3,2%", "Mleko 3,2%", null, "nabial"],
  ["Masło Łaciate", "Masło Łaciate", null, "nabial"],
  ["papier toaletowy", "Papier toaletowy", null, "chemia"],
  ["szampon", "Szampon", null, "zdrowie"],
  ["pasta do zębów", "Pasta do zębów", null, "zdrowie"],
  ["karma dla kota", "Karma dla kota", null, "zwierzeta"],
  ["żwirek", "Żwirek", null, "zwierzeta"],
  ["ładowarka", "Ładowarka", null, "elektronika"],
  ["słuchawki", "Słuchawki", null, "elektronika"],
  ["iphone", "iPhone", null, "elektronika"],
  ["airpods", "AirPods", null, "elektronika"],
  ["witaminy", "Witaminy", null, "zdrowie"],
  ["mascarpone", "Mascarpone", null, "nabial"],

  // Odmienione marki i nowe słowa
  ["2 iphony", "iPhony", "2", "elektronika"],
  ["1 iphona", "iPhone", "1", "elektronika"],
  ["5 ładowarek", "Ładowarki", "5", "elektronika"],

  // Wtrącone „e” w dopełniaczu i nazwy z cyfrą
  ["8 mydeł", "Mydła", "8", "zdrowie"],
  ["7up", "7up", null, "napoje"],
  ["2 butelki 7up", "7up", "2 butelki", "napoje"],

  // Czasowniki na początku („kup”, „weź”)
  ["kup mleko", "Mleko", null, "nabial"],
  ["kup 2 kg jabłek", "Jabłka", "2 kg", "owoce_warzywa"],
  ["weź chleb", "Chleb", null, "pieczywo"],
];

test.each(cases)("„%s” → %s · %s · %s", (input, name, quantity, category) => {
  expect(parseOne(input)).toEqual({ name, quantity, category });
});

describe("uczenie się z historii listy", () => {
  // Wpisy po poprawce: stara forma („iphona”) wskazuje na poprawioną nazwę i kategorię.
  const history: Suggestion[] = [
    { name_key: "iphona", name: "iPhone 15", category: "elektronika", quantity: "1", uses: 1 },
    { name_key: "iphone 15", name: "iPhone 15", category: "elektronika", quantity: "1", uses: 1 },
    { name_key: "ser", name: "Ser", category: "nabial", quantity: null, uses: 3 },
    { name_key: "kubus", name: "Kubuś", category: "napoje", quantity: null, uses: 2 },
  ];

  test("poprawiona nazwa i kategoria wracają przy tym samym wpisie", () => {
    expect(parseOne("iphona", history)).toEqual({ name: "iPhone 15", quantity: null, category: "elektronika" });
  });

  test("także z ilością", () => {
    expect(parseOne("2 iphona", history)).toEqual({ name: "iPhone 15", quantity: "2", category: "elektronika" });
  });

  test("kategoria z historii wygrywa ze słownikiem", () => {
    expect(parseOne("kubus", history)?.category).toBe("napoje");
    expect(parseOne("6 kubusiów", history)).toEqual({ name: "Kubuś", quantity: "6", category: "napoje" });
  });
});
