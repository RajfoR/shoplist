import { render, screen, userEvent } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LoginScreen } from "../src/screens/LoginScreen";

// Nazwa musi zaczynać się od „mock”: jest.mock() jest wynoszony na górę pliku
// i może sięgać tylko do takich zmiennych (zabezpieczenie przed niezainicjowanymi wartościami).
const mockAuth = { loginAsGuest: jest.fn(), login: jest.fn(), register: jest.fn() };
jest.mock("@shoplist/core", () => ({
  ...jest.requireActual("@shoplist/core"),
  useAuth: () => mockAuth,
}));

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

async function setup() {
  Object.values(mockAuth).forEach((fn) => fn.mockReset().mockResolvedValue({}));
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <LoginScreen />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

test("gość: samo imię", async () => {
  const user = await setup();
  expect(screen.queryByLabelText("Hasło")).toBeNull();
  await user.type(screen.getByLabelText("Jak masz na imię?"), " Kasia ");
  await user.press(screen.getByRole("button", { name: "Wejdź" }));
  expect(mockAuth.loginAsGuest).toHaveBeenCalledWith("Kasia");
});

test("logowanie hasłem i komunikat przy złym haśle", async () => {
  const user = await setup();
  const { ApiError } = jest.requireActual("@shoplist/core");
  mockAuth.login.mockRejectedValueOnce(new ApiError(401, null));

  await user.press(screen.getByRole("tab", { name: "Logowanie" }));
  await user.type(screen.getByLabelText("Login"), "rafal");
  await user.type(screen.getByLabelText("Hasło"), "zle-haslo");
  await user.press(screen.getByRole("button", { name: "Zaloguj" }));

  expect(mockAuth.login).toHaveBeenCalledWith("rafal", "zle-haslo");
  expect(await screen.findByText("Nieprawidłowy login lub hasło.")).toBeOnTheScreen();
});

test("nowe konto: przycisk aktywny dopiero przy haśle z 8 znakami", async () => {
  const user = await setup();
  await user.press(screen.getByRole("tab", { name: "Nowe konto" }));
  await user.type(screen.getByLabelText("Jak masz na imię?"), "Rafał");
  await user.type(screen.getByLabelText("Login"), "rafal");
  await user.type(screen.getByLabelText("Hasło"), "krotkie");
  expect(screen.getByRole("button", { name: "Załóż konto" })).toBeDisabled();

  await user.type(screen.getByLabelText("Hasło"), "1");
  await user.press(screen.getByRole("button", { name: "Załóż konto" }));
  expect(mockAuth.register).toHaveBeenCalledWith("rafal", "krotkie1", "Rafał");
});
