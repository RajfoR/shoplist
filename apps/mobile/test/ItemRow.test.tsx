import type { Item } from "@shoplist/api-client";
import { render, screen, userEvent } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ItemRow } from "../src/components/ItemRow";

jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: "item-1",
    list_id: "list-1",
    name: "Mleko",
    quantity: "2 l",
    category: "nabial",
    photo: null,
    checked: false,
    version: 1,
    created_by: "user-1",
    created_at: "2026-11-14T10:00:00Z",
    updated_at: "2026-11-14T10:00:00Z",
    ...overrides,
  };
}

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function setup(overrides: Partial<Item> = {}) {
  const handlers = { onToggle: jest.fn(), onUpdate: jest.fn(), onDelete: jest.fn() };
  const user = userEvent.setup();
  // SafeAreaProvider: arkusz kategorii odsuwa się od dolnej krawędzi ekranu (insets).
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ItemRow item={item(overrides)} {...handlers} />
    </SafeAreaProvider>,
  );
  return { ...handlers, user };
}

test("pokazuje nazwę i ilość, a stan odhaczenia trafia do czytnika ekranu", async () => {
  await setup({ checked: true });
  const row = screen.getByRole("checkbox", { name: "Mleko, 2 l" });
  expect(row).toBeChecked();
});

test("dotknięcie wiersza odhacza produkt", async () => {
  const { onToggle, user } = await setup();
  await user.press(screen.getByRole("checkbox", { name: "Mleko, 2 l" }));
  expect(onToggle).toHaveBeenCalledWith("item-1");
});

test("przytrzymanie otwiera edycję, zapis wysyła tylko zmienione pole", async () => {
  const { onUpdate, user } = await setup();
  await user.longPress(screen.getByRole("checkbox", { name: "Mleko, 2 l" }));

  const qty = screen.getByLabelText("Ilość");
  await user.clear(qty);
  await user.type(qty, "3 l");
  await user.press(screen.getByRole("button", { name: "Zapisz" }));

  expect(onUpdate).toHaveBeenCalledWith("item-1", { quantity: "3 l" });
});

test("wyczyszczenie ilości wysyła quantity: null", async () => {
  const { onUpdate, user } = await setup();
  await user.longPress(screen.getByRole("checkbox", { name: "Mleko, 2 l" }));
  await user.clear(screen.getByLabelText("Ilość"));
  await user.press(screen.getByRole("button", { name: "Zapisz" }));
  expect(onUpdate).toHaveBeenCalledWith("item-1", { quantity: null });
});

test("zapis bez zmian nie wysyła żądania i zamyka edycję", async () => {
  const { onUpdate, user } = await setup();
  await user.longPress(screen.getByRole("checkbox", { name: "Mleko, 2 l" }));
  await user.press(screen.getByRole("button", { name: "Zapisz" }));
  expect(onUpdate).not.toHaveBeenCalled();
  expect(screen.getByRole("checkbox", { name: "Mleko, 2 l" })).toBeOnTheScreen();
});

test("Usuń w edytorze usuwa produkt", async () => {
  const { onDelete, user } = await setup();
  await user.longPress(screen.getByRole("checkbox", { name: "Mleko, 2 l" }));
  await user.press(screen.getByRole("button", { name: "Usuń" }));
  expect(onDelete).toHaveBeenCalledWith("item-1");
});
test("zmiana kategorii w edycji wysyła tylko category", async () => {
  const { onUpdate, user } = await setup();
  await user.longPress(screen.getByRole("checkbox"));
  await user.press(screen.getByRole("button", { name: "Kategoria: Nabiał i jajka" }));
  await user.press(screen.getByRole("radio", { name: /Napoje/ }));
  expect(screen.getByRole("button", { name: "Kategoria: Napoje" })).toBeOnTheScreen();
  await user.press(screen.getByRole("button", { name: "Zapisz" }));
  expect(onUpdate).toHaveBeenCalledWith("item-1", { category: "napoje" });
});

test("miniatura zdjęcia otwiera podgląd, z którego można usunąć zdjęcie", async () => {
  const onRemovePhoto = jest.fn();
  const user = userEvent.setup();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ItemRow
        item={item({ photo: "k.jpg" })}
        onToggle={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        photoUri="http://api/photos/k.jpg"
        onRemovePhoto={onRemovePhoto}
      />
    </SafeAreaProvider>,
  );
  await user.press(screen.getByLabelText("Pokaż zdjęcie: Mleko"));
  expect(screen.getByLabelText("Zdjęcie produktu Mleko")).toBeOnTheScreen();
  await user.press(screen.getByRole("button", { name: "Usuń zdjęcie" }));
  expect(onRemovePhoto).toHaveBeenCalledWith("item-1");
});

test("kto dodał: kółko z inicjałami osoby", async () => {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ItemRow
        item={item()}
        onToggle={jest.fn()}
        onUpdate={jest.fn()}
        onDelete={jest.fn()}
        author={{ id: "u-ania", display_name: "Ania Kowalska", is_guest: true }}
      />
    </SafeAreaProvider>,
  );
  expect(screen.getByText("AK")).toBeOnTheScreen();
});

test("w edycji jest przycisk zdjęcia, gdy można je dodać", async () => {
  const user = userEvent.setup();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ItemRow item={item()} onToggle={jest.fn()} onUpdate={jest.fn()} onDelete={jest.fn()} onPhoto={jest.fn()} />
    </SafeAreaProvider>,
  );
  await user.longPress(screen.getByRole("checkbox"));
  expect(screen.getByRole("button", { name: "📷 Zrób zdjęcie" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "🖼️ Z galerii" })).toBeOnTheScreen();
});

test("zdjęcie z galerii w edycji trafia do onPhoto", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: "file:///gallery/mleko.jpg", width: 800, height: 600 }],
  });
  const onPhoto = jest.fn();
  const user = userEvent.setup();
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <ItemRow item={item()} onToggle={jest.fn()} onUpdate={jest.fn()} onDelete={jest.fn()} onPhoto={onPhoto} />
    </SafeAreaProvider>,
  );
  await user.longPress(screen.getByRole("checkbox"));
  await user.press(screen.getByRole("button", { name: "🖼️ Z galerii" }));
  expect(onPhoto).toHaveBeenCalledWith("item-1", "file:///gallery/mleko.jpg");
});
