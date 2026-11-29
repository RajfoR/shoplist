import { act, render, screen, userEvent } from "@testing-library/react-native";

import { LiveToasts, NOTICE_MS } from "../src/components/LiveToasts";
import { Members } from "../src/components/Members";

const me = { id: "u-me", display_name: "Rafał", is_guest: false };
const ania = { id: "u-ania", display_name: "Ania", is_guest: true };
const kuba = { id: "u-kuba", display_name: "Kuba Nowak", is_guest: true };

test("Members: liczba online i opis dla czytnika ekranu", async () => {
  await render(<Members members={[me, kuba, ania]} online={[me, ania]} currentUserId={me.id} />);
  expect(screen.getByText("Online: 2 z 3")).toBeOnTheScreen();
  expect(screen.getByLabelText("Online: Rafał (ty), Ania")).toBeOnTheScreen();
});

test("Members: bez połączenia nie pokazuje licznika", async () => {
  await render(<Members members={[me, ania]} online={[]} currentUserId={me.id} />);
  expect(screen.queryByText(/Online:/)).toBeNull();
  expect(screen.getByLabelText("Na liście: Rafał (ty), Ania")).toBeOnTheScreen();
});

test("LiveToasts: dotknięcie zamyka, a po czasie znika samo", async () => {
  jest.useFakeTimers();
  const onDismiss = jest.fn();
  const notices = [
    { id: 1, actor: ania, text: "Ania dodaje „Mleko”" },
    { id: 2, actor: kuba, text: "Kuba Nowak odhacza „Jajka”" },
  ];
  await render(<LiveToasts notices={notices} onDismiss={onDismiss} />);

  const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
  await user.press(screen.getByText("Ania dodaje „Mleko”"));
  expect(onDismiss).toHaveBeenCalledWith(1);

  await act(() => jest.advanceTimersByTime(NOTICE_MS));
  expect(onDismiss).toHaveBeenCalledWith(2);
  jest.useRealTimers();
});
