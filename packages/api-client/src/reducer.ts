// Czysta funkcja: stan listy + event → nowy stan. Wspólna dla weba i mobile'a,
// łatwa do przetestowania w Jest bez żadnego UI.
import type { ListEvent } from "./events";
import type { Item, ListDetail } from "./types";

export function upsertItem(items: Item[], incoming: Item): Item[] {
  const idx = items.findIndex((i) => i.id === incoming.id);
  if (idx === -1) return [...items, incoming];
  const current = items[idx]!;
  // Reguła wersji z kontraktu: starsze lub równe = już to mamy (np. własne echo).
  if (incoming.version <= current.version) return items;
  const next = items.slice();
  next[idx] = incoming;
  return next;
}

/** Zwraca `null`, gdy lista została usunięta: UI powinien wtedy wyjść z ekranu. */
export function applyEvent(state: ListDetail, event: ListEvent): ListDetail | null {
  if (event.list_id !== state.id) return state;
  switch (event.type) {
    case "item.created":
    case "item.updated":
    case "item.restored":
      return { ...state, items: upsertItem(state.items, event.data) };
    case "item.deleted":
      return { ...state, items: state.items.filter((i) => i.id !== event.data.id) };
    case "items.cleared": {
      const removed = new Set(event.data.ids);
      return { ...state, items: state.items.filter((i) => !removed.has(i.id)) };
    }
    case "list.updated":
      return { ...state, ...event.data };
    case "list.share_token":
      return { ...state, share_token: event.data.share_token };
    case "list.deleted":
      return null;
    case "member.joined":
      if (state.members.some((m) => m.id === event.data.id)) return state;
      return { ...state, members: [...state.members, event.data] };
    case "member.removed":
      return { ...state, members: state.members.filter((m) => m.id !== event.data.user_id) };
    case "presence.joined":
    case "presence.left":
      return state; // obecność to nie dane listy: trzyma ją ListStore (pole `online`)
    default:
      return state; // nieznane eventy ignorujemy (kontrakt, pkt "Eventy")
  }
}
