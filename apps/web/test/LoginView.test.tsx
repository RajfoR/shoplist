import { ApiError } from "@shoplist/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LoginView, type LoginViewProps } from "../src/components/LoginView";
import { describeAuthError } from "../src/lib/errors";

function setup(props: Partial<LoginViewProps> = {}) {
  const handlers = { onGuest: jest.fn(), onLogin: jest.fn(), onRegister: jest.fn(), onModeChange: jest.fn() };
  render(<LoginView {...handlers} {...props} />);
  return { ...handlers, user: userEvent.setup() };
}

test("domyślnie wejście jako gość: samo imię", async () => {
  const { onGuest, user } = setup();
  expect(screen.getByRole("button", { name: "Gość", pressed: true })).toBeTruthy();
  expect(screen.queryByLabelText("Hasło")).toBeNull();
  await user.type(screen.getByLabelText("Jak masz na imię?"), " Kasia {Enter}");
  expect(onGuest).toHaveBeenCalledWith("Kasia");
});

test("logowanie hasłem: login bez spacji, hasło bez zmian", async () => {
  const { onLogin, onModeChange, user } = setup();
  await user.click(screen.getByRole("button", { name: "Logowanie" }));
  expect(onModeChange).toHaveBeenCalledWith("login");
  expect(screen.queryByLabelText("Jak masz na imię?")).toBeNull();

  await user.type(screen.getByLabelText("Login"), " rafal ");
  await user.type(screen.getByLabelText("Hasło"), " tajne haslo ");
  await user.click(screen.getByRole("button", { name: "Zaloguj" }));
  expect(onLogin).toHaveBeenCalledWith("rafal", " tajne haslo ");
});

test("nowe konto: przycisk aktywny dopiero przy poprawnej długości", async () => {
  const { onRegister, user } = setup({ initialMode: "register" });
  const submit = screen.getByRole("button", { name: "Załóż konto" });
  await user.type(screen.getByLabelText("Jak masz na imię?"), "Rafał");
  await user.type(screen.getByLabelText("Login"), "rafal");
  await user.type(screen.getByLabelText("Hasło"), "krotkie");
  expect(submit).toHaveProperty("disabled", true); // 7 znaków

  await user.type(screen.getByLabelText("Hasło"), "1");
  expect(submit).toHaveProperty("disabled", false);
  expect(screen.getByLabelText("Hasło").getAttribute("autocomplete")).toBe("new-password");
  await user.click(submit);
  expect(onRegister).toHaveBeenCalledWith("rafal", "krotkie1", "Rafał");
});

test("komunikaty błędów logowania", () => {
  expect(describeAuthError(new ApiError(401, null), "login")).toBe("Nieprawidłowy login lub hasło.");
  expect(describeAuthError(new ApiError(409, { detail: "zajęta" }), "register")).toContain("zajęta");
  expect(describeAuthError(new ApiError(409, { detail: "To konto ma już login i hasło" }), "upgrade")).toBe(
    "To konto ma już login i hasło.",
  );
});
