import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { LiveToasts, NOTICE_MS } from "../src/components/LiveToasts";
import { ANIA } from "../src/fixtures";

const notice = { id: 7, actor: ANIA, text: "Ania dodaje „Mleko”" };

test("pokazuje powiadomienie i zamyka je po kliknięciu", async () => {
  const onDismiss = jest.fn();
  render(<LiveToasts notices={[notice]} onDismiss={onDismiss} />);

  await userEvent.click(screen.getByRole("button", { name: /Ania dodaje „Mleko”/ }));
  expect(onDismiss).toHaveBeenCalledWith(7);
});

test("znika samo po czasie", () => {
  jest.useFakeTimers();
  const onDismiss = jest.fn();
  render(<LiveToasts notices={[notice]} onDismiss={onDismiss} />);

  act(() => jest.advanceTimersByTime(NOTICE_MS - 1));
  expect(onDismiss).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1));
  expect(onDismiss).toHaveBeenCalledWith(7);
  jest.useRealTimers();
});
