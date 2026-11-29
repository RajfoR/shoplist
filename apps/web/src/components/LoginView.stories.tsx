import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { LoginView } from "./LoginView";

const meta = {
  title: "Ekrany/Logowanie",
  component: LoginView,
  args: { onGuest: fn(), onLogin: fn(), onRegister: fn(), onModeChange: fn() },
} satisfies Meta<typeof LoginView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Wejscie: Story = { name: "Wejście jako gość" };
export const ZLinkuZaproszenia: Story = { name: "Z linku zaproszenia", args: { joining: true } };
export const Logowanie: Story = { name: "Logowanie hasłem", args: { initialMode: "login" } };
export const ZlyLoginLubHaslo: Story = {
  name: "Zły login lub hasło",
  args: { initialMode: "login", error: "Nieprawidłowy login lub hasło." },
};
export const NoweKonto: Story = { name: "Nowe konto", args: { initialMode: "register" } };
export const LoginZajety: Story = {
  name: "Login zajęty",
  args: { initialMode: "register", error: "Ta nazwa użytkownika jest zajęta. Wybierz inną." },
};
export const BrakPolaczenia: Story = { name: "Brak połączenia", args: { error: "Brak połączenia z serwerem." } };
export const Wysylanie: Story = { name: "Wysyłanie", args: { submitting: true } };
