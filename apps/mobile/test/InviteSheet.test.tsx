import { render, screen, userEvent } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { InviteSheet } from "../src/components/InviteSheet";

// Kod QR rysuje SVG; w teście wystarczy zaślepka.
jest.mock("react-native-qrcode-svg", () => () => null);

const METRICS = { frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

async function setup(onResetLink?: () => void) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <InviteSheet visible listName="Biedronka" url="https://x.pl/join/abc" onResetLink={onResetLink} onClose={jest.fn()} />
    </SafeAreaProvider>,
  );
  return userEvent.setup();
}

test("właściciel generuje nowy link po potwierdzeniu", async () => {
  jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons?: AlertButton[]) => {
    buttons?.find((b) => b.text === "Utwórz nowy link")?.onPress?.();
  });
  const onResetLink = jest.fn();
  const user = await setup(onResetLink);
  await user.press(screen.getByText("Wygeneruj nowy link"));
  expect(onResetLink).toHaveBeenCalled();
});

test("bez uprawnień właściciela nie ma przycisku nowego linku", async () => {
  await setup(undefined);
  expect(screen.queryByText("Wygeneruj nowy link")).toBeNull();
});
