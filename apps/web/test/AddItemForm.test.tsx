import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AddItemForm } from "../src/components/AddItemForm";

test("dodaje przycięte wartości, czyści pola i zostawia fokus w nazwie", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} />);

  const name = screen.getByRole("textbox", { name: "Co kupić?" });
  await user.type(name, "  Jabłka ");
  await user.type(screen.getByRole("textbox", { name: "Ilość" }), " 2 kg ");
  await user.keyboard("{Enter}");

  expect(onAdd).toHaveBeenCalledWith("Jabłka", "2 kg", "owoce_warzywa");
  expect(name).toHaveProperty("value", "");
  expect(document.activeElement).toBe(name);
});

test("pusta ilość to null, pusta nazwa nic nie wysyła", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} />);

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "   {Enter}");
  expect(onAdd).not.toHaveBeenCalled();

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Ser{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Ser", null, "nabial");
});

test("kategoria zgaduje się z nazwy, a ręczny wybór wygrywa", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} />);

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Mleko");
  expect(screen.getByRole("combobox", { name: "Kategoria: Nabiał i jajka" })).toBeTruthy();

  // Mleko owsiane trzymamy przy napojach: ręczny wybór nie jest nadpisywany przy pisaniu.
  await user.selectOptions(screen.getByRole("combobox"), "napoje");
  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), " owsiane{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Mleko owsiane", null, "napoje");

  // Po dodaniu formularz wraca do zgadywania.
  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Chleb");
  expect(screen.getByRole("combobox", { name: "Kategoria: Pieczywo" })).toBeTruthy();
});

test("zdjęcie dołączone przy dodawaniu idzie razem z produktem", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} allowPhoto />);

  const file = new File(["x"], "jogurt.jpg", { type: "image/jpeg" });
  await user.upload(screen.getByLabelText("Zdjęcie do nowego produktu"), file);
  // Po wyborze pliku zamiast aparatu jest miniatura, którą można odpiąć.
  expect(screen.getByRole("button", { name: "Usuń dołączone zdjęcie" })).toBeTruthy();

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Jogurt grecki{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Jogurt grecki", null, "nabial", file);
  // Formularz wraca do stanu początkowego: następny produkt już bez zdjęcia.
  expect(screen.getByRole("button", { name: "Dołącz zdjęcie" })).toBeTruthy();
});

test("odpięte zdjęcie nie jest wysyłane", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} allowPhoto />);

  await user.upload(screen.getByLabelText("Zdjęcie do nowego produktu"), new File(["x"], "a.jpg", { type: "image/jpeg" }));
  await user.click(screen.getByRole("button", { name: "Usuń dołączone zdjęcie" }));
  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Ser{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Ser", null, "nabial");
});

test("bez allowPhoto nie ma aparatu", () => {
  render(<AddItemForm onAdd={jest.fn()} />);
  expect(screen.queryByRole("button", { name: "Dołącz zdjęcie" })).toBeNull();
});
