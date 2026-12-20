import { plural, relativeTime } from "../src/time";

const now = new Date("2026-11-30T12:00:00Z");
const ago = (sec: number) => new Date(now.getTime() - sec * 1000).toISOString();

test.each([
  [10, "przed chwilą"],
  [-30, "przed chwilą"], // zegar telefonu trochę się spieszy
  [60, "1 min temu"],
  [59 * 60, "59 min temu"],
  [3 * 3600, "3 godz. temu"],
  [26 * 3600, "wczoraj"],
  [5 * 86400, "5 dni temu"],
])("%i s temu → %s", (sec, expected) => {
  expect(relativeTime(ago(sec), now)).toBe(expected);
});

test.each([
  [1, "osoba"],
  [2, "osoby"],
  [4, "osoby"],
  [5, "osób"],
  [12, "osób"],
  [14, "osób"],
  [21, "osób"],
  [22, "osoby"],
  [112, "osób"],
])("plural(%i) → %s", (n, expected) => {
  expect(plural(n, "osoba", "osoby", "osób")).toBe(expected);
});
