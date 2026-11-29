import { ApiError, NetworkError } from "../src/api";
import { describeAuthError } from "../src/authErrors";

test.each([
  [new ApiError(401, null), "login", "Nieprawidłowy login lub hasło."],
  [
    new ApiError(409, { detail: "Ta nazwa użytkownika jest zajęta" }),
    "register",
    "Ta nazwa użytkownika jest zajęta. Wybierz inną.",
  ],
  [new ApiError(409, { detail: "To konto ma już login i hasło" }), "upgrade", "To konto ma już login i hasło."],
  [new ApiError(422, null), "guest", "Imię jest puste albo za długie."],
  [new ApiError(429, null), "login", "Za dużo prób. Odczekaj chwilę i spróbuj ponownie."],
  [new NetworkError(new TypeError("offline")), "login", "Brak połączenia z serwerem. Sprawdź internet."],
] as const)("%s (%s) → %s", (error, action, expected) => {
  expect(describeAuthError(error, action)).toBe(expected);
});
