import { render, screen } from "@testing-library/react";

import { Members } from "../src/components/Members";
import { ANIA, KUBA, ME } from "../src/fixtures";

const avatars = () => screen.getByRole("img").querySelectorAll(".avatar");

test("osoby online są pierwsze, pozostałe wyszarzone", () => {
  render(<Members members={[ME, KUBA, ANIA]} online={[ME, ANIA]} currentUserId={ME.id} />);

  expect(screen.getByText("Online: 2 z 3")).toBeTruthy();
  expect(screen.getByRole("img", { name: "Online: Rafał (ty), Ania" })).toBeTruthy();
  const [first, second, third] = avatars();
  expect(first?.className).toContain("avatar--online");
  expect(second?.className).toContain("avatar--online");
  expect(third?.className).toContain("avatar--away");
  expect(third?.textContent).toBe("KN");
});

test("bez połączenia (online puste) pokazuje wszystkich bez statusu", () => {
  render(<Members members={[ME, ANIA]} online={[]} currentUserId={ME.id} />);

  expect(screen.queryByText(/Online:/)).toBeNull();
  expect(screen.getByRole("img", { name: "Na liście: Rafał (ty), Ania" })).toBeTruthy();
  for (const avatar of avatars()) expect(avatar.className).toBe("avatar");
});

test("nadmiar osób zwija się do +N", () => {
  const many = Array.from({ length: 8 }, (_, i) => ({ id: `u${i}`, display_name: `Osoba ${i}`, is_guest: true }));
  render(<Members members={many} online={many} currentUserId="u0" max={5} />);
  expect(screen.getByText("+3")).toBeTruthy();
});
