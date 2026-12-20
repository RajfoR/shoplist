// Czyste funkcje dla funkcji „na żywo”: kto jest online i co pokazać w toaście.
// Bez Reacta i bez timerów, więc wspólne dla weba i mobilki i łatwe do testów.
import type { ListDetail, ListEvent, User } from "@shoplist/api-client";

/** Powiadomienie o tym, co zrobił ktoś inny (toast). */
export interface Notice {
  id: number;
  /** Kto to zrobił: do kółka z inicjałami obok tekstu. */
  actor: User;
  text: string;
}

/** Ile toastów trzymamy naraz. 30 osób na sali nie może zalać ekranu. */
export const MAX_NOTICES = 3;

export interface RosterEntry {
  user: User;
  /** true/false, gdy wiemy, kto jest online; null bez połączenia (nie wiadomo). */
  online: boolean | null;
}

export interface Roster {
  /** Najpierw osoby online, potem pozostali członkowie listy. */
  people: RosterEntry[];
  /** Czy znamy stan obecności. Gdy jesteśmy połączeni, online jesteśmy co najmniej my. */
  known: boolean;
  onlineCount: number;
}

/**
 * Członkowie listy połączeni z obecnością, gotowi do wyświetlenia (web i mobilka).
 * Unia z `online`, bo event o nowym członku może przyjść chwilę po tym,
 * jak ta osoba już otworzyła listę.
 */
export function presenceRoster(members: User[], online: User[]): Roster {
  const known = online.length > 0;
  const onlineIds = new Set(online.map((u) => u.id));
  const everyone = [...members, ...online.filter((u) => !members.some((m) => m.id === u.id))];
  const entry = (user: User): RosterEntry => ({ user, online: known ? onlineIds.has(user.id) : null });
  const people = known
    ? [...everyone.filter((u) => onlineIds.has(u.id)), ...everyone.filter((u) => !onlineIds.has(u.id))]
    : everyone;
  return { people: people.map(entry), known, onlineCount: onlineIds.size };
}

/** Lista osób online po evencie `presence.*`. Inne eventy jej nie zmieniają. */
export function applyPresence(online: User[], event: ListEvent): User[] {
  if (event.type === "presence.joined") {
    return online.some((u) => u.id === event.data.id) ? online : [...online, event.data];
  }
  if (event.type === "presence.left") {
    return online.filter((u) => u.id !== event.data.id);
  }
  return online;
}

/**
 * Tekst toasta dla eventu albo `null`, gdy nie ma czego pokazywać.
 *
 * `list` to stan PRZED zastosowaniem eventu: tylko z niego wiemy, jak nazywał się
 * usunięty produkt albo czy produkt był już odhaczony.
 *
 * Czas teraźniejszy („Ania dodaje”) zamiast przeszłego („dodała/dodał”): z pseudonimu
 * nie znamy rodzaju gramatycznego, a teraźniejszy jest neutralny.
 */
export function describeEvent(event: ListEvent, list: ListDetail, me: string): Omit<Notice, "id"> | null {
  if (event.actor_id === me) return null; // własnych akcji nie ogłaszamy

  const actor = findPerson(list, event.actor_id);
  const notice = (text: string) => ({ actor, text: `${actor.display_name} ${text}` });

  switch (event.type) {
    case "member.joined":
      return { actor: event.data, text: `${event.data.display_name} dołącza do listy` };
    case "member.removed": {
      const removed = list.members.find((m) => m.id === event.data.user_id);
      return removed ? notice(`usuwa z listy: ${removed.display_name}`) : null;
    }
    case "item.created":
      return notice(`dodaje „${event.data.name}”`);
    case "item.updated": {
      const before = list.items.find((i) => i.id === event.data.id);
      if (event.data.photo && event.data.photo !== before?.photo) {
        return notice(`dodaje zdjęcie: „${event.data.name}”`);
      }
      // Tylko odhaczenie jest warte toasta. Edycja nazwy czy ilości widać na liście.
      if (event.data.checked && before && !before.checked) return notice(`odhacza „${event.data.name}”`);
      return null;
    }
    case "item.restored":
      return notice(`przywraca „${event.data.name}”`);
    case "item.deleted": {
      const before = list.items.find((i) => i.id === event.data.id);
      return before ? notice(`usuwa „${before.name}”`) : null;
    }
    case "items.cleared": {
      const count = event.data.ids.length;
      return count > 0 ? notice(`czyści koszyk (${count})`) : null;
    }
    case "list.share_token":
      return notice("tworzy nowy link zaproszenia (stary już nie działa)");
    case "list.updated":
      return event.data.name !== list.name ? notice(`zmienia nazwę listy na „${event.data.name}”`) : null;
    default:
      // presence.* pokazujemy kółkami osób online, nie toastami: przy 30 osobach
      // wchodzących na raz byłoby 30 powiadomień.
      return null;
  }
}

function findPerson(list: ListDetail, userId: string): User {
  return (
    list.members.find((m) => m.id === userId) ?? { id: userId, display_name: "Ktoś", is_guest: true }
  );
}
