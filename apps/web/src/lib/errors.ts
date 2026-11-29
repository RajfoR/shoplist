import { ApiError, NetworkError } from "@shoplist/core";

/**
 * Komunikat dla użytkownika. Operacje na liście w core robią rollback, więc
 * domyślnie dopisujemy, że zmiana wróciła. Dla logowania i tworzenia list
 * (`rolledBack: false`) nie ma czego cofać.
 */
export function describeError(error: Error, { rolledBack = true } = {}): string {
  const suffix = rolledBack ? " Zmiana została cofnięta." : "";
  if (error instanceof NetworkError) return `Brak połączenia z serwerem.${suffix}`;
  if (error instanceof ApiError) {
    if (error.status === 403) return "Tylko właściciel może usunąć tę listę.";
    if (error.status === 404) return "Tego już nie ma: ktoś usunął to przed chwilą.";
    if (error.status === 422) return "Sprawdź wpisaną nazwę: jest pusta albo za długa.";
    if (error.status >= 500) return `Serwer ma problem.${suffix}`;
  }
  return `Coś poszło nie tak.${suffix}`;
}

export type AuthAction = "guest" | "login" | "register" | "upgrade";

/** Komunikaty dla logowania, rejestracji i zapisu konta. */
export function describeAuthError(error: Error, action: AuthAction): string {
  if (error instanceof ApiError) {
    if (error.status === 401 && action === "login") return "Nieprawidłowy login lub hasło.";
    if (error.status === 409) {
      return action === "upgrade" && isAlreadyAccount(error)
        ? "To konto ma już login i hasło."
        : "Ta nazwa użytkownika jest zajęta. Wybierz inną.";
    }
    if (error.status === 422) {
      return action === "guest"
        ? "Imię jest puste albo za długie."
        : "Sprawdź dane. Login: 3–32 znaki (litery, cyfry, . _ -), na początku i końcu litera lub cyfra. Hasło: co najmniej 8 znaków.";
    }
  }
  return describeError(error, { rolledBack: false });
}

function isAlreadyAccount(error: ApiError): boolean {
  const detail = (error.body as { detail?: unknown } | null)?.detail;
  return typeof detail === "string" && detail.includes("już login");
}
