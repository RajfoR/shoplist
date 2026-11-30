import { render, screen, userEvent } from "@testing-library/react-native";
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

async function setup() {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  await render(<Form onAdd={onAdd} onScan={jest.fn()} />);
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
  await user.press(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
  await user.press(screen.getByRole("button", { name: "Pstryk" }));
  await user.press(screen.getByRole("button", { name: "Usuń dołączone zdjęcie" }));

  await user.type(screen.getByLabelText("Co kupić?"), "Ser");
  await user.press(screen.getByRole("button", { name: "Dodaj" }));
  expect(onAdd).toHaveBeenCalledWith("Ser", null, "nabial");
});
