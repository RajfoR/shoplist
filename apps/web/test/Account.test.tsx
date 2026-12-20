import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AccountSheet } from "../src/components/AccountSheet";
import { ListsView, type ListsViewProps } from "../src/components/ListsView";
import { myLists, NOW } from "../src/fixtures";

function renderLists(props: Partial<ListsViewProps> = {}) {
  const handlers = { onCreate: jest.fn(), onLogout: jest.fn(), onSaveAccount: jest.fn() };
  render(<ListsView userName="Rafał" lists={myLists} loading={false} now={NOW} {...handlers} {...props} />);
  return { ...handlers, user: userEvent.setup() };
}

test("gość widzi zachętę do zapisania konta", async () => {
  const { onSaveAccount, user } = renderLists({ isGuest: true });
  await user.click(screen.getByRole("button", { name: "Zapisz konto" }));
  expect(onSaveAccount).toHaveBeenCalled();
});

test("gość przy wylogowaniu dostaje ostrzeżenie, a po anulowaniu zostaje", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const { onLogout, user } = renderLists({ isGuest: true });
  await user.click(screen.getByRole("button", { name: "Wyloguj" }));
  expect(confirm).toHaveBeenCalled();
  expect(onLogout).not.toHaveBeenCalled();
  confirm.mockRestore();
});

test("konto z loginem: bez zachęty i bez ostrzeżenia", async () => {
  const confirm = jest.spyOn(window, "confirm");
  const { onLogout, user } = renderLists({ isGuest: false, username: "rafal" });
  expect(screen.queryByRole("button", { name: "Zapisz konto" })).toBeNull();
  expect(screen.getByText("· @rafal")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Wyloguj" }));
  expect(confirm).not.toHaveBeenCalled();
  expect(onLogout).toHaveBeenCalled();
  confirm.mockRestore();
});

test("arkusz zapisu konta wysyła login i hasło", async () => {
  const onSave = jest.fn();
  const user = userEvent.setup();
  render(<AccountSheet onSave={onSave} onClose={jest.fn()} />);
  expect(document.activeElement).toBe(screen.getByLabelText("Login"));
  await user.type(screen.getByLabelText("Login"), "rafal");
  await user.type(screen.getByLabelText("Hasło"), "haslo-12345");
  await user.click(screen.getByRole("button", { name: "Zapisz konto" }));
  expect(onSave).toHaveBeenCalledWith("rafal", "haslo-12345");
});

test("karta listy pokazuje postęp i liczbę osób", () => {
  renderLists();
  expect(screen.getByText(/3\/7 kupione · 3 osoby/)).toBeTruthy();
  expect(screen.getByText(/12\/12 kupione · 5 osób/)).toBeTruthy();
  expect(screen.getByText(/^pusta · /)).toBeTruthy();
});
