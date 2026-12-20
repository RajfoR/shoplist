/** @jest-environment jsdom */
import { act, renderHook } from "@testing-library/react";

import { useUndoableDelete } from "../src/undo";

const mleko = { id: "1", name: "Mleko" };
const chleb = { id: "2", name: "Chleb" };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function setup() {
  const remove = jest.fn();
  const restore = jest.fn();
  const hook = renderHook(() => useUndoableDelete(remove, restore, 5000));
  return { remove, restore, ...hook };
}

test("usuwa od razu (u wszystkich), toast znika po czasie", () => {
  const { result, remove, restore } = setup();
  act(() => result.current.remove(mleko));
  expect(remove).toHaveBeenCalledWith(mleko);
  expect(result.current.pending).toBe(mleko);
  act(() => jest.advanceTimersByTime(5000));
  expect(result.current.pending).toBeNull();
  expect(restore).not.toHaveBeenCalled();
});

test("„Cofnij” przywraca dokładnie raz", () => {
  const { result, restore } = setup();
  act(() => result.current.remove(mleko));
  act(() => result.current.undo());
  act(() => result.current.undo());
  expect(restore).toHaveBeenCalledTimes(1);
  expect(restore).toHaveBeenCalledWith(mleko);
  expect(result.current.pending).toBeNull();
});

test("kolejne usunięcie podmienia toast; „Cofnij” dotyczy ostatniego", () => {
  const { result, remove, restore } = setup();
  act(() => result.current.remove(mleko));
  act(() => result.current.remove(chleb));
  expect(remove).toHaveBeenCalledTimes(2);
  act(() => result.current.undo());
  expect(restore).toHaveBeenCalledWith(chleb);
});
