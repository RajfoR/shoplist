import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ListView, type ListViewProps } from "../src/components/ListView";
import { ANIA, groceries, KUBA, listDetail, ME } from "../src/fixtures";

function setup(overrides: Partial<ListViewProps> = {}) {
  const props: ListViewProps = {
    list: listDetail(groceries()),
    currentUserId: ME.id,
    connection: "open",
    shareUrl: "https://example.pl/join/tok",
    onAdd: jest.fn(),
    onToggle: jest.fn(),
    onUpdate: jest.fn(),
    onDelete: jest.fn(),
    onRename: jest.fn(),
    onDeleteList: jest.fn(),
    onDismissError: jest.fn(),
    ...overrides,
  };
  render(<ListView {...props} />);
  return { props, user: userEvent.setup() };
}

test("do kupienia pogrupowane według alejek, kupione w osobnej sekcji", () => {
  setup();
  // Kolejność jak w sklepie: warzywa, pieczywo, nabiał. Potem koszyk.
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
    "Owoce i warzywa",
    "Pieczywo",
    "Nabiał i jajka",
    "W koszyku: 2",
  ]);
  const dairy = screen.getByRole("region", { name: "Nabiał i jajka" });
  expect(within(dairy).getByText("Mleko")).toBeTruthy();
  const lists = screen.getAllByRole("list");
  expect(within(lists.at(-1)!).getAllByRole("checkbox")).toHaveLength(2);
});

test("właściciel może usunąć listę po potwierdzeniu", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  const { props, user } = setup();
  await user.click(screen.getByRole("button", { name: "Usuń listę" }));
  expect(confirm).toHaveBeenCalled();
  expect(props.onDeleteList).toHaveBeenCalled();
});

test("członek, który nie jest właścicielem, nie widzi przycisku usuwania", () => {
  setup({ currentUserId: ANIA.id });
  expect(screen.queryByRole("button", { name: "Usuń listę" })).toBeNull();
});

test("zmiana nazwy listy po kliknięciu w tytuł", async () => {
  const { props, user } = setup();
  await user.click(screen.getByRole("button", { name: /Zmień nazwę listy/ }));
  const input = screen.getByRole("textbox", { name: "Nazwa listy" });
  await user.clear(input);
  await user.type(input, "Lidl{Enter}");
  expect(props.onRename).toHaveBeenCalledWith("Lidl");
});

test("toast z błędem da się zamknąć", async () => {
  const { props, user } = setup({ error: "Brak połączenia z serwerem. Zmiana została cofnięta." });
  expect(screen.getByRole("alert").textContent).toContain("Zmiana została cofnięta");
  await user.click(screen.getByRole("button", { name: "OK" }));
  expect(props.onDismissError).toHaveBeenCalled();
});

test("arkusz zaproszenia pokazuje link i kod QR", async () => {
  const { user } = setup();
  await user.click(screen.getByRole("button", { name: "Zaproś" }));
  const dialog = screen.getByRole("dialog", { name: "Zaproś do listy" });
  expect(within(dialog).getByRole("textbox", { name: "Link do listy" })).toHaveProperty(
    "value",
    "https://example.pl/join/tok",
  );
  expect(await within(dialog).findByRole("img", { name: /Kod QR/ })).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("pokazuje, kto jest online, i powiadomienia o akcjach innych", async () => {
  const { props, user } = setup({
    online: [ME, ANIA],
    notices: [{ id: 1, actor: KUBA, text: "Kuba Nowak odhacza „Jajka”" }],
    onDismissNotice: jest.fn(),
  });
  expect(screen.getByText("Online: 2 z 3")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /odhacza „Jajka”/ }));
  expect(props.onDismissNotice).toHaveBeenCalledWith(1);
});

test("Wyczyść kupione pyta o potwierdzenie i usuwa u wszystkich", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  const { props, user } = setup({ onClearChecked: jest.fn() });
  await user.click(screen.getByRole("button", { name: "Wyczyść kupione" }));
  expect(confirm).toHaveBeenCalledWith("Usunąć 2 kupione produkty z listy u wszystkich?");
  expect(props.onClearChecked).toHaveBeenCalled();
  confirm.mockRestore();
});

test("na wspólnej liście widać, kto dodał produkt", () => {
  setup();
  expect(screen.getByTitle("Dodał(a): Ania")).toBeTruthy(); // Pomidory od Ani
});

test("właściciel usuwa osobę z listy po potwierdzeniu", async () => {
  const onRemoveMember = jest.fn();
  const { user } = setup({ onRemoveMember });
  await user.click(screen.getByRole("button", { name: /Na liście|Online/ }));
  const dialog = screen.getByRole("dialog", { name: "Osoby na liście" });
  await user.click(within(dialog).getByRole("button", { name: "Usuń Ania z listy" }));
  expect(onRemoveMember).not.toHaveBeenCalled(); // najpierw potwierdzenie
  await user.click(within(dialog).getByRole("button", { name: "Usuń" }));
  expect(onRemoveMember).toHaveBeenCalledWith(ANIA.id);
});

test("członek, który nie jest właścicielem, nie widzi przycisku „Usuń”", async () => {
  const { user } = setup({ currentUserId: ANIA.id, onRemoveMember: jest.fn() });
  await user.click(screen.getByRole("button", { name: /Na liście|Online/ }));
  const dialog = screen.getByRole("dialog", { name: "Osoby na liście" });
  expect(within(dialog).queryByRole("button", { name: /^Usuń/ })).toBeNull();
});
