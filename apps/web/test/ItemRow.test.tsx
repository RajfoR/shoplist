import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ItemRow } from "../src/components/ItemRow";
import { item } from "../src/fixtures";

function setup(overrides = {}) {
  const handlers = { onToggle: jest.fn(), onUpdate: jest.fn(), onDelete: jest.fn() };
  const it = item("Mleko", { quantity: "2 l", ...overrides });
  render(
    <ul>
      <ItemRow item={it} {...handlers} />
    </ul>,
  );
  return { it, ...handlers, user: userEvent.setup() };
}

test("klik w nazwę odhacza produkt (cały wiersz jest etykietą checkboxa)", async () => {
  const { it, onToggle, user } = setup();
  await user.click(screen.getByText("Mleko"));
  expect(onToggle).toHaveBeenCalledWith(it.id);
});

test("edycja wysyła tylko zmienione pola", async () => {
  const { it, onUpdate, user } = setup();
  await user.click(screen.getByRole("button", { name: "Edytuj: Mleko" }));
  const name = screen.getByRole("textbox", { name: "Nazwa" });
  await user.clear(name);
  await user.type(name, "Mleko owsiane");
  await user.click(screen.getByRole("button", { name: "Zapisz" }));
  expect(onUpdate).toHaveBeenCalledWith(it.id, { name: "Mleko owsiane" });
});

test("wyczyszczenie ilości wysyła quantity: null", async () => {
  const { it, onUpdate, user } = setup();
  await user.click(screen.getByRole("button", { name: "Edytuj: Mleko" }));
  await user.clear(screen.getByRole("textbox", { name: "Ilość" }));
  await user.click(screen.getByRole("button", { name: "Zapisz" }));
  expect(onUpdate).toHaveBeenCalledWith(it.id, { quantity: null });
});

test("zmiana kategorii w edycji", async () => {
  const { it, onUpdate, user } = setup();
  await user.click(screen.getByRole("button", { name: "Edytuj: Mleko" }));
  await user.selectOptions(screen.getByRole("combobox", { name: /^Kategoria/ }), "napoje");
  await user.click(screen.getByRole("button", { name: "Zapisz" }));
  expect(onUpdate).toHaveBeenCalledWith(it.id, { category: "napoje" });
});

test("zapis bez zmian nie wysyła żądania", async () => {
  const { onUpdate, user } = setup();
  await user.click(screen.getByRole("button", { name: "Edytuj: Mleko" }));
  await user.click(screen.getByRole("button", { name: "Zapisz" }));
  expect(onUpdate).not.toHaveBeenCalled();
});

test("Escape anuluje edycję, Usuń usuwa", async () => {
  const { it, onDelete, user } = setup();
  await user.click(screen.getByRole("button", { name: "Edytuj: Mleko" }));
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("textbox", { name: "Nazwa" })).toBeNull();

  await user.click(screen.getByRole("button", { name: "Edytuj: Mleko" }));
  await user.click(screen.getByRole("button", { name: "Usuń" }));
  expect(onDelete).toHaveBeenCalledWith(it.id);
});

test("miniatura zdjęcia otwiera podgląd, z którego można usunąć zdjęcie", async () => {
  const onRemovePhoto = jest.fn();
  const user = userEvent.setup();
  const it = item("Jogurt", { photo: "k.jpg" });
  render(
    <ul>
      <ItemRow
        item={it}
        onToggle={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        photoSrc="http://api/photos/k.jpg"
        onRemovePhoto={onRemovePhoto}
      />
    </ul>,
  );
  await user.click(screen.getByRole("button", { name: "Pokaż zdjęcie: Jogurt" }));
  expect(screen.getByRole("dialog", { name: "Zdjęcie: Jogurt" })).toBeTruthy();
  expect(screen.getByRole("img", { name: "Zdjęcie produktu Jogurt" }).getAttribute("src")).toBe(
    "http://api/photos/k.jpg",
  );
  await user.click(screen.getByRole("button", { name: "Usuń zdjęcie" }));
  expect(onRemovePhoto).toHaveBeenCalledWith(it.id);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("dodanie zdjęcia z edycji wysyła plik i zamyka edycję", async () => {
  const onPhoto = jest.fn();
  const user = userEvent.setup();
  const it = item("Jogurt");
  render(
    <ul>
      <ItemRow item={it} onToggle={jest.fn()} onUpdate={jest.fn()} onDelete={jest.fn()} onPhoto={onPhoto} />
    </ul>,
  );
  await user.click(screen.getByRole("button", { name: "Edytuj: Jogurt" }));
  const file = new File(["x"], "foto.jpg", { type: "image/jpeg" });
  await user.upload(screen.getByLabelText("Zdjęcie produktu"), file);

  expect(onPhoto).toHaveBeenCalledWith(it.id, file);
  expect(screen.queryByRole("textbox", { name: "Nazwa" })).toBeNull();
});

test("w trakcie wysyłania zamiast miniatury jest stan „Wysyłam zdjęcie”", () => {
  render(
    <ul>
      <ItemRow item={item("Jogurt")} onToggle={jest.fn()} onUpdate={jest.fn()} onDelete={jest.fn()} uploading />
    </ul>,
  );
  expect(screen.getByRole("status", { name: "Wysyłam zdjęcie" })).toBeTruthy();
});

test("autor produktu ma kółko z inicjałami", () => {
  render(
    <ul>
      <ItemRow
        item={item("Pomidory")}
        onToggle={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        author={{ id: "u-ania", display_name: "Ania", is_guest: true }}
      />
    </ul>,
  );
  expect(screen.getByTitle("Dodał(a): Ania").textContent).toBe("A");
});

test("na telefonie edycja ma „Zrób zdjęcie” (aparat) i „Z galerii”", async () => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
  try {
    const onPhoto = jest.fn();
    const user = userEvent.setup();
    const it = item("Jogurt");
    render(
      <ul>
        <ItemRow item={it} onToggle={jest.fn()} onUpdate={jest.fn()} onDelete={jest.fn()} onPhoto={onPhoto} />
      </ul>,
    );
    await user.click(screen.getByRole("button", { name: "Edytuj: Jogurt" }));
    expect(screen.getByRole("button", { name: "Zrób zdjęcie" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Z galerii" })).toBeTruthy();

    const camera = screen.getByLabelText("Zdjęcie produktu (aparat)");
    expect(camera.getAttribute("capture")).toBe("environment");
    const file = new File(["x"], "aparat.jpg", { type: "image/jpeg" });
    await user.upload(camera, file);
    expect(onPhoto).toHaveBeenCalledWith(it.id, file);
  } finally {
    delete (window as Partial<Window>).matchMedia;
  }
});
