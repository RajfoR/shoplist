// Eventy WebSocket — muszą odpowiadać docs/CONTRACT.md.
import type { Item, ShoppingList, User } from "./types";

interface Envelope<T extends string, D> {
  type: T;
  list_id: string;
  actor_id: string;
  ts: string;
  data: D;
}

export type ListEvent =
  | Envelope<"item.created", Item>
  | Envelope<"item.updated", Item>
  | Envelope<"item.deleted", { id: string }>
  | Envelope<"list.updated", ShoppingList>
  // „Cofnij”: produkt wrócił z kosza (ze zdjęciem i wszystkimi danymi).
  | Envelope<"item.restored", Item>
  // Właściciel wygenerował nowy link zaproszenia; stary przestał działać.
  | Envelope<"list.share_token", { share_token: string }>
  | Envelope<"list.deleted", { id: string }>
  | Envelope<"member.joined", User>
  // Właściciel odebrał tej osobie dostęp (serwer zaraz zamknie jej połączenie kodem 4404).
  | Envelope<"member.removed", { user_id: string }>
  // Obecność: kto ma teraz otwartą listę (tylko w pamięci serwera, nie w bazie).
  | Envelope<"presence.joined", User>
  | Envelope<"presence.left", User>
  // „Wyczyść kupione”: jedna zmiana zamiast N razy item.deleted.
  | Envelope<"items.cleared", { ids: string[] }>;

export type ServerMessage =
  // `online` opcjonalne: starszy serwer go nie wysyła, wtedy traktujemy jak pustą listę.
  | { type: "ready"; list_id: string; user_id: string; online?: User[] }
  | { type: "pong" }
  | ListEvent;

export const CLOSE_UNAUTHORIZED = 4401;
export const CLOSE_NOT_FOUND = 4404;
