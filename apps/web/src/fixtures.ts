// Dane przykładowe dla Storybooka i testów. Kształt 1:1 z API (typy z OpenAPI).
import type { Item, ListDetail, ListSummary, User } from "@shoplist/api-client";
import type { Suggestion } from "@shoplist/core";

export const ME: User = { id: "u-rafal", display_name: "Rafał", is_guest: true };
export const ANIA: User = { id: "u-ania", display_name: "Ania", is_guest: true };
export const KUBA: User = { id: "u-kuba", display_name: "Kuba Nowak", is_guest: true };

let seq = 0;
export function item(name: string, overrides: Partial<Item> = {}): Item {
  seq += 1;
  return {
    id: `i-${seq}`,
    list_id: "l-1",
    name,
    quantity: null,
    category: "inne",
    photo: null,
    checked: false,
    version: 1,
    created_by: ME.id,
    created_at: "2026-11-14T09:00:00Z",
    updated_at: "2026-11-14T09:00:00Z",
    ...overrides,
  };
}

export function listDetail(items: Item[], overrides: Partial<ListDetail> = {}): ListDetail {
  return {
    id: "l-1",
    name: "Biedronka w sobotę",
    owner_id: ME.id,
    created_at: "2026-11-14T08:00:00Z",
    updated_at: "2026-11-14T09:00:00Z",
    share_token: "k3J9xQ2mTq8wZ1aB",
    members: [ME, ANIA, KUBA],
    items,
    ...overrides,
  };
}

export const groceries = (): Item[] => [
  item("Mleko", { quantity: "2 l", category: "nabial" }),
  item("Chleb żytni", { category: "pieczywo" }),
  item("Pomidory", { quantity: "1 kg", category: "owoce_warzywa", created_by: ANIA.id }),
  item("Masło", { category: "nabial", checked: true, version: 2 }),
  item("Jajka", { quantity: "10 szt.", category: "nabial", checked: true, version: 3, created_by: KUBA.id }),
];

/** Udawane zdjęcie do Storybooka i testów: kolorowy obrazek SVG jako data: URI. */
export const fakePhotoUrl = (key: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#f4d35e"/><circle cx="200" cy="150" r="80" fill="#ee964b"/><text x="200" y="285" font-size="22" text-anchor="middle" fill="#333">${key}</text></svg>`,
  );

/** Lista z kilkoma osobami i zdjęciami: pokazuje „kto dodał” i miniatury. */
export const groceriesWithPhotos = (): Item[] =>
  groceries().map((i) => (i.name === "Pomidory" || i.name === "Jajka" ? { ...i, photo: `${i.name}.jpg` } : i));

export const NOW = new Date("2026-11-14T12:00:00Z");

export const myLists: ListSummary[] = [
  { id: "l-1", name: "Biedronka w sobotę", owner_id: ME.id, created_at: "2026-11-14T08:00:00Z", updated_at: "2026-11-14T11:52:00Z", item_count: 7, checked_count: 3, member_count: 3 },
  { id: "l-2", name: "Impreza u Kuby", owner_id: KUBA.id, created_at: "2026-11-10T08:00:00Z", updated_at: "2026-11-13T19:00:00Z", item_count: 12, checked_count: 12, member_count: 5 },
  { id: "l-3", name: "Chemia do mieszkania", owner_id: ME.id, created_at: "2026-11-01T08:00:00Z", updated_at: "2026-11-09T10:00:00Z", item_count: 0, checked_count: 0, member_count: 1 },
];

/** Historia listy: to, co „często kupujesz” (chipy nad polem dodawania). */
export const suggestions: Suggestion[] = [
  { name: "Mleko", category: "nabial", quantity: "2 l", uses: 9 },
  { name: "Banany", category: "owoce_warzywa", quantity: null, uses: 7 },
  { name: "Chleb żytni", category: "pieczywo", quantity: null, uses: 6 },
  { name: "Kawa", category: "spizarnia", quantity: null, uses: 4 },
  { name: "Woda", category: "napoje", quantity: "6 but.", uses: 3 },
  // Wpisy sprzed nowego parsera: chipy pokazują je po nowemu („iPhone”, „Mydła”), „Osiem” znika.
  { name_key: "iphona", name: "Iphona", category: "inne", quantity: "1szt", uses: 2 },
  { name_key: "osiem", name: "Osiem", category: "inne", quantity: null, uses: 2 },
  { name_key: "mydel", name: "Mydeł", category: "inne", quantity: "8", uses: 1 },
];
