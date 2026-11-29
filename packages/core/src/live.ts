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
    case "item.created":
      return notice(`dodaje „${event.data.name}”`);
    case "item.updated": {
      const before = list.items.find((i) => i.id === event.data.id);
      // Tylko odhaczenie jest warte toasta. Edycja nazwy czy ilości widać na liście.
      if (event.data.checked && before && !before.checked) return notice(`odhacza „${event.data.name}”`);
      return null;
    }
    case "item.deleted": {
      const before = list.items.find((i) => i.id === event.data.id);
      return before ? notice(`usuwa „${before.name}”`) : null;
    }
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
