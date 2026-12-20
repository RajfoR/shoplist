import { render, screen, userEvent } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { MembersSheet } from "../src/components/MembersSheet";

const ja = { id: "u-ja", display_name: "Ja", is_guest: true };
const ania = { id: "u-ania", display_name: "Ania", is_guest: true };

async function setup(currentUserId: string) {
  const onRemove = jest.fn();
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 800 },
        insets: { top: 0, left: 0, right: 0, bottom: 0 },
      }}
    >
      <MembersSheet
        visible
        members={[ja, ania]}
        online={[ja]}
        ownerId={ja.id}
        currentUserId={currentUserId}
        onRemove={onRemove}
        onClose={jest.fn()}
      />
    </SafeAreaProvider>,
  );
  return { onRemove, user: userEvent.setup() };
}

test("właściciel usuwa osobę po potwierdzeniu w dialogu", async () => {
  // Udajemy, że użytkownik wybiera „Usuń” w systemowym dialogu.
  jest
    .spyOn(Alert, "alert")
    .mockImplementation((_t, _m, buttons?: AlertButton[]) => {
      buttons?.find((b) => b.text === "Usuń")?.onPress?.();
    });
  const { onRemove, user } = await setup(ja.id);
  expect(screen.getByText("właściciel · online")).toBeTruthy();
  await user.press(screen.getByLabelText("Usuń Ania z listy"));
  expect(onRemove).toHaveBeenCalledWith(ania.id);
});

test("członek nie widzi przycisku „Usuń”", async () => {
  await setup(ania.id);
  expect(screen.queryByLabelText("Usuń Ania z listy")).toBeNull();
  expect(screen.getByText("Ania (ty)")).toBeTruthy();
});
