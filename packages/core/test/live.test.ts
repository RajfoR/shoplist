import { applyPresence, describeEvent, presenceRoster } from "../src/live";
import { event, item, listDetail, ME, OTHER } from "./fixtures";

const me = { id: ME, display_name: "Ja", is_guest: true };
const ania = { id: OTHER, display_name: "Ania", is_guest: true };

/** Lista, na której Ania jest członkiem: wtedy znamy jej imię po actor_id. */
function listWithAnia(items = [item("a", { name: "Mleko" })]) {
  return { ...listDetail(items), members: [me, ania] };
}

describe("applyPresence", () => {
  test("presence.joined dopisuje osobę, ale bez duplikatów", () => {
    const once = applyPresence([me], event("presence.joined", ania));
    expect(once).toEqual([me, ania]);
    expect(applyPresence(once, event("presence.joined", ania))).toBe(once);
  });

  test("presence.left usuwa osobę", () => {
    expect(applyPresence([me, ania], event("presence.left", ania))).toEqual([me]);
  });

  test("inne eventy nie zmieniają listy online (ta sama referencja)", () => {
    const online = [me];
    expect(applyPresence(online, event("item.created", item("b")))).toBe(online);
  });
});

describe("describeEvent", () => {
  test("nowa osoba na liście", () => {
    const notice = describeEvent(event("member.joined", ania), listDetail(), ME);
    expect(notice).toEqual({ actor: ania, text: "Ania dołącza do listy" });
  });

  test("właściciel usuwa kogoś z listy", () => {
    const kasia = { id: "user-kasia", display_name: "Kasia", is_guest: true };
    const list = { ...listWithAnia(), members: [me, ania, kasia] };
    const notice = describeEvent(event("member.removed", { user_id: kasia.id }), list, ME);
    expect(notice?.text).toBe("Ania usuwa z listy: Kasia");
  });

  test("ktoś dodaje produkt", () => {
    const notice = describeEvent(event("item.created", item("b", { name: "Chleb" })), listWithAnia(), ME);
    expect(notice?.text).toBe("Ania dodaje „Chleb”");
    expect(notice?.actor).toEqual(ania);
  });

  test("odhaczenie tak, odznaczenie i zmiana ilości nie", () => {
    const list = listWithAnia();
    const checked = event("item.updated", item("a", { name: "Mleko", checked: true, version: 2 }));
    expect(describeEvent(checked, list, ME)?.text).toBe("Ania odhacza „Mleko”");

    const qty = event("item.updated", item("a", { name: "Mleko", quantity: "2 l", version: 2 }));
    expect(describeEvent(qty, list, ME)).toBeNull();
  });

  test("usunięcie bierze nazwę ze stanu sprzed eventu", () => {
    expect(describeEvent(event("item.deleted", { id: "a" }), listWithAnia(), ME)?.text).toBe(
      "Ania usuwa „Mleko”",
    );
  });

  test("zmiana nazwy listy", () => {
    const renamed = event("list.updated", { ...listDetail(), name: "Lidl" });
    expect(describeEvent(renamed, listWithAnia(), ME)?.text).toBe("Ania zmienia nazwę listy na „Lidl”");
  });

  test("własne akcje i obecność nie dają toastów", () => {
    expect(describeEvent(event("item.created", item("b"), ME), listWithAnia(), ME)).toBeNull();
    expect(describeEvent(event("presence.joined", ania), listWithAnia(), ME)).toBeNull();
  });

  test("nieznana osoba to „Ktoś”", () => {
    const notice = describeEvent(event("item.created", item("b", { name: "Kawa" }), "obcy"), listDetail(), ME);
    expect(notice?.text).toBe("Ktoś dodaje „Kawa”");
  });
});

describe("presenceRoster", () => {
  const kuba = { id: "user-kuba", display_name: "Kuba", is_guest: true };

  test("online najpierw, pozostali członkowie za nimi", () => {
    const roster = presenceRoster([me, kuba, ania], [me, ania]);
    expect(roster.known).toBe(true);
    expect(roster.onlineCount).toBe(2);
    expect(roster.people.map((p) => [p.user.display_name, p.online])).toEqual([
      ["Ja", true],
      ["Ania", true],
      ["Kuba", false],
    ]);
  });

  test("bez połączenia (online puste) stan nieznany: online = null", () => {
    const roster = presenceRoster([me, ania], []);
    expect(roster.known).toBe(false);
    expect(roster.people.every((p) => p.online === null)).toBe(true);
  });

  test("osoba online, której jeszcze nie ma w members, też się pokazuje", () => {
    expect(presenceRoster([me], [me, ania]).people.map((p) => p.user.id)).toEqual([ME, OTHER]);
  });
});

test("nowe zdjęcie innej osoby daje toast", () => {
  const withPhoto = event("item.updated", item("a", { name: "Mleko", photo: "k.jpg", version: 2 }));
  expect(describeEvent(withPhoto, listWithAnia(), ME)?.text).toBe("Ania dodaje zdjęcie: „Mleko”");
});
