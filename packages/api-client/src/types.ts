// Aliasy na typy wygenerowane z OpenAPI (`pnpm gen:api`). Nie edytuj schema.d.ts ręcznie.
import type { components } from "./schema";

type S = components["schemas"];
export type User = S["UserOut"];
/** Zalogowany użytkownik: jak User, plus własny login (null u gościa). */
export type Me = S["MeOut"];
export type Item = S["ItemOut"];
export type ShoppingList = S["ListOut"];
/** Lista na ekranie „Twoje listy”: z licznikami produktów i osób. */
export type ListSummary = S["ListSummary"];
export type ListDetail = S["ListDetail"];
export type TokenOut = S["TokenOut"];
export type ItemCreate = S["ItemCreate"];
export type ItemUpdate = S["ItemUpdate"];
/** Identyfikator kategorii produktu, np. "nabial". Lista i polskie nazwy: @shoplist/core. */
export type Category = Item["category"];
