import { ApiError, NetworkError } from "./api";

export type AuthAction = "guest" | "login" | "register" | "upgrade";

/** Polski komunikat dla logowania, rejestracji i zapisu konta (web i mobilka). */
export function describeAuthError(error: unknown, action: AuthAction): string {
  if (error instanceof NetworkError) return "Brak połączenia z serwerem. Sprawdź internet.";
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
    if (error.status === 429) return "Za dużo prób. Odczekaj chwilę i spróbuj ponownie.";
    if (error.status >= 500) return "Serwer ma problem. Spróbuj za chwilę.";
  }
  return "Coś poszło nie tak. Spróbuj ponownie.";
}

function isAlreadyAccount(error: ApiError): boolean {
  const detail = (error.body as { detail?: unknown } | null)?.detail;
  return typeof detail === "string" && detail.includes("już login");
}
