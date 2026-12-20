import { render, screen, userEvent } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { Alert, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AddItemForm, type AddItemFormProps } from "../src/components/AddItemForm";
import { useColors } from "../src/theme";

// Prawdziwy aparat nie działa w testach: podmieniamy go na przycisk „Pstryk”,
// który od razu „robi zdjęcie” i oddaje lokalny plik. jest.mock() jest wynoszony
// na górę pliku, więc komponenty RN bierzemy przez require() wewnątrz fabryki.
jest.mock("../src/components/PhotoCapture", () => {
  const { Pressable, Text } = require("react-native");
  return {
    PhotoCapture: ({ visible, onTaken }: { visible: boolean; onTaken: (uri: string) => void }) =>
      visible ? (
        <Pressable onPress={() => onTaken("file:///cache/photo.jpg")} accessibilityRole="button">
          <Text>Pstryk</Text>
        </Pressable>
      ) : null,
  };
});

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function Themed(props: Omit<AddItemFormProps, "colors">) {
  return <AddItemForm colors={useColors()} {...props} />;
}

// SafeAreaProvider: arkusz kategorii odsuwa się od dolnej krawędzi ekranu (insets).
function Form(props: Omit<AddItemFormProps, "colors">) {
  return (
    <SafeAreaProvider initialMetrics={METRICS}>
      <Themed {...props} />
    </SafeAreaProvider>
  );
}

jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));

/** Symuluje wybór opcji w systemowym oknie „Zdjęcie produktu”. */
function answerAlertWith(option: "Zrób zdjęcie" | "Z galerii") {
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons?: AlertButton[]) => {
    buttons?.find((b) => b.text === option)?.onPress?.();
  });
}

afterEach(() => jest.restoreAllMocks());

async function setup(extra: Partial<AddItemFormProps> = {}) {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  await render(<Form onAdd={onAdd} onScan={jest.fn()} {...extra} />);
  return { onAdd, user };
}

test("dodaje produkt bez zdjęcia", async () => {
  const { onAdd, user } = await setup();
  await user.type(screen.getByLabelText("Co kupić?"), "Ser");
  await user.press(screen.getByRole("button", { name: "Dodaj" }));
  expect(onAdd).toHaveBeenCalledWith("Ser", null, "nabial");
});

test("zdjęcie z aparatu idzie razem z nowym produktem, potem formularz się czyści", async () => {
  const { onAdd, user } = await setup();
  answerAlertWith("Zrób zdjęcie");
  await user.press(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
  await user.press(screen.getByRole("button", { name: "Pstryk" }));
  expect(screen.getByRole("button", { name: "Usuń dołączone zdjęcie" })).toBeOnTheScreen();

  await user.type(screen.getByLabelText("Co kupić?"), "Jogurt");
  await user.press(screen.getByRole("button", { name: "Dodaj" }));
  expect(onAdd).toHaveBeenCalledWith("Jogurt", null, "nabial", "file:///cache/photo.jpg");
  expect(screen.getByRole("button", { name: "Dołącz zdjęcie" })).toBeOnTheScreen();
});

test("odpięte zdjęcie nie jest wysyłane", async () => {
  const { onAdd, user } = await setup();
  answerAlertWith("Zrób zdjęcie");
  await user.press(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
  await user.press(screen.getByRole("button", { name: "Pstryk" }));
  await user.press(screen.getByRole("button", { name: "Usuń dołączone zdjęcie" }));

  await user.type(screen.getByLabelText("Co kupić?"), "Ser");
  await user.press(screen.getByRole("button", { name: "Dodaj" }));
  expect(onAdd).toHaveBeenCalledWith("Ser", null, "nabial");
});

test("zdjęcie z galerii też można dołączyć", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: "file:///gallery/jogurt.jpg", width: 800, height: 600 }],
  });
  const { onAdd, user } = await setup();
  answerAlertWith("Z galerii");
  await user.press(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
  expect(await screen.findByRole("button", { name: "Usuń dołączone zdjęcie" })).toBeOnTheScreen();

  await user.type(screen.getByLabelText("Co kupić?"), "Jogurt");
  await user.press(screen.getByRole("button", { name: "Dodaj" }));
  expect(onAdd).toHaveBeenCalledWith("Jogurt", null, "nabial", "file:///gallery/jogurt.jpg");
});

test("anulowanie galerii niczego nie dołącza", async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  const { user } = await setup();
  answerAlertWith("Z galerii");
  await user.press(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
  expect(screen.getByRole("button", { name: "Dołącz zdjęcie" })).toBeOnTheScreen();
});

test("pigułka kategorii pokazuje, co aplikacja zgadła z nazwy", async () => {
  const { user } = await setup();
  expect(screen.getByRole("button", { name: "Kategoria: Inne" })).toBeOnTheScreen();
  await user.type(screen.getByLabelText("Co kupić?"), "Mleko");
  expect(screen.getByRole("button", { name: "Kategoria: Nabiał i jajka" })).toBeOnTheScreen();
  expect(screen.getByText("Nabiał i jajka")).toBeOnTheScreen();
});

test("„2 kg pomidorów” → Pomidory, 2 kg, warzywa (ten sam parser co web)", async () => {
  const { onAdd, user } = await setup();
  await user.type(screen.getByLabelText("Co kupić?"), "2 kg pomidorów");
  expect(screen.getByText("Pomidory · 2 kg")).toBeOnTheScreen();
  await user.press(screen.getByRole("button", { name: "Dodaj" }));
  expect(onAdd).toHaveBeenCalledWith("Pomidory", "2 kg", "owoce_warzywa");
});

test("chip „Często kupujesz” dodaje produkt jednym dotknięciem", async () => {
  const suggestions = [{ name: "Mleko", category: "nabial" as const, quantity: "2 l", uses: 5 }];
  const { onAdd, user } = await setup({ suggestions });
  await user.press(screen.getByRole("button", { name: "Dodaj Mleko, 2 l" }));
  expect(onAdd).toHaveBeenCalledWith("Mleko", "2 l", "nabial");
});

test("ten sam produkt na liście: „Dołóż” zwiększa ilość zamiast duplikatu", async () => {
  const onMerge = jest.fn();
  const items = [
    {
      id: "p1", list_id: "l", name: "Piwa", quantity: "8", category: "napoje" as const, photo: null,
      checked: false, version: 1, created_by: null, created_at: "", updated_at: "",
    },
  ];
  const { onAdd, user } = await setup({ items, onMerge });
  await user.type(screen.getByLabelText("Co kupić?"), "jedno piwo");
  expect(screen.getByText(/Już na liście: Piwa/)).toBeOnTheScreen();
  await user.press(screen.getByRole("button", { name: "Dołóż" }));
  expect(onMerge).toHaveBeenCalledWith("p1", "9");
  expect(onAdd).not.toHaveBeenCalled();
});
