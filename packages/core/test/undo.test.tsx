/** @jest-environment jsdom */
import { act, renderHook } from "@testing-library/react";

import { useUndoableDelete } from "../src/undo";

const mleko = { id: "1", name: "Mleko" };
const chleb = { id: "2", name: "Chleb" };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("usunięcie idzie do serwera dopiero po czasie na cofnięcie", () => {
  const commit = jest.fn();
  const { result } = renderHook(() => useUndoableDelete(commit, 5000));
  act(() => result.current.remove(mleko));
  expect(result.current.pending).toBe(mleko);
  expect(commit).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(5000));
  expect(commit).toHaveBeenCalledWith(mleko);
  expect(result.current.pending).toBeNull();
});

test("„Cofnij” anuluje usunięcie", () => {
  const commit = jest.fn();
  const { result } = renderHook(() => useUndoableDelete(commit, 5000));
  act(() => result.current.remove(mleko));
  act(() => result.current.undo());
  act(() => jest.advanceTimersByTime(10000));
  expect(commit).not.toHaveBeenCalled();
  expect(result.current.pending).toBeNull();
});

test("kolejne usunięcie od razu zatwierdza poprzednie", () => {
  const commit = jest.fn();
  const { result } = renderHook(() => useUndoableDelete(commit, 5000));
  act(() => result.current.remove(mleko));
  act(() => result.current.remove(chleb));
  expect(commit).toHaveBeenCalledWith(mleko);
  expect(result.current.pending).toBe(chleb);
});

test("wyjście z ekranu zatwierdza oczekujące usunięcie", () => {
  const commit = jest.fn();
  const { result, unmount } = renderHook(() => useUndoableDelete(commit, 5000));
  act(() => result.current.remove(mleko));
  unmount();
  expect(commit).toHaveBeenCalledWith(mleko);
});
