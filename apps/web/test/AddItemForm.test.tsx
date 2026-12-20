import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AddItemForm } from "../src/components/AddItemForm";

test("ilość w nazwie, przycięte spacje, czyści pole i zostawia w nim fokus", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} />);

  const name = screen.getByRole("textbox", { name: "Co kupić?" });
  await user.type(name, "  Jabłka 2 kg {Enter}");
  // Osobnego pola na ilość już nie ma: wszystko w jednym polu.
  expect(screen.queryByRole("textbox", { name: "Ilość" })).toBeNull();

  expect(onAdd).toHaveBeenCalledWith("Jabłka", "2 kg", "owoce_warzywa");
  expect(name).toHaveProperty("value", "");
  expect(document.activeElement).toBe(name);
});

test("pusta ilość to null, pusta nazwa nic nie wysyła", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} />);

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "   {Enter}");
  expect(onAdd).not.toHaveBeenCalled();

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Ser{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Ser", null, "nabial");
});

test("kategoria zgaduje się z nazwy, a ręczny wybór wygrywa", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} />);

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Mleko");
  expect(screen.getByRole("combobox", { name: "Kategoria: Nabiał i jajka" })).toBeTruthy();

  // Mleko owsiane trzymamy przy napojach: ręczny wybór nie jest nadpisywany przy pisaniu.
  await user.selectOptions(screen.getByRole("combobox"), "napoje");
  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), " owsiane{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Mleko owsiane", null, "napoje");

  // Po dodaniu formularz wraca do zgadywania.
  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Chleb");
  expect(screen.getByRole("combobox", { name: "Kategoria: Pieczywo" })).toBeTruthy();
});

test("zdjęcie dołączone przy dodawaniu idzie razem z produktem", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} allowPhoto />);

  const file = new File(["x"], "jogurt.jpg", { type: "image/jpeg" });
  await user.upload(screen.getByLabelText("Zdjęcie do nowego produktu"), file);
  // Po wyborze pliku zamiast aparatu jest miniatura, którą można odpiąć.
  expect(screen.getByRole("button", { name: "Usuń dołączone zdjęcie" })).toBeTruthy();

  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Jogurt grecki{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Jogurt grecki", null, "nabial", file);
  // Formularz wraca do stanu początkowego: następny produkt już bez zdjęcia.
  expect(screen.getByRole("button", { name: "Dołącz zdjęcie" })).toBeTruthy();
});

test("odpięte zdjęcie nie jest wysyłane", async () => {
  const onAdd = jest.fn();
  const user = userEvent.setup();
  render(<AddItemForm onAdd={onAdd} allowPhoto />);

  await user.upload(screen.getByLabelText("Zdjęcie do nowego produktu"), new File(["x"], "a.jpg", { type: "image/jpeg" }));
  await user.click(screen.getByRole("button", { name: "Usuń dołączone zdjęcie" }));
  await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Ser{Enter}");
  expect(onAdd).toHaveBeenCalledWith("Ser", null, "nabial");
});

test("bez allowPhoto nie ma aparatu", () => {
  render(<AddItemForm onAdd={jest.fn()} />);
  expect(screen.queryByRole("button", { name: "Dołącz zdjęcie" })).toBeNull();
});

describe("na telefonie (ekran dotykowy)", () => {
  beforeEach(() => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    // jsdom nie ma matchMedia: wracamy do „laptopa”, jak w pozostałych testach.
    delete (window as Partial<Window>).matchMedia;
  });

  test("aparat pyta „Zrób zdjęcie / Z galerii”, a zdjęcie z aparatu idzie z produktem", async () => {
    const onAdd = jest.fn();
    const user = userEvent.setup();
    render(<AddItemForm onAdd={onAdd} allowPhoto />);

    await user.click(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
    expect(screen.getByRole("menuitem", { name: "Zrób zdjęcie" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Z galerii" })).toBeTruthy();

    // Input aparatu otwiera od razu tylny aparat (bez systemowego wyboru zdjęć).
    const camera = screen.getByLabelText("Zdjęcie do nowego produktu (aparat)");
    expect(camera.getAttribute("capture")).toBe("environment");
    const click = jest.spyOn(camera, "click").mockImplementation(() => undefined);
    await user.click(screen.getByRole("menuitem", { name: "Zrób zdjęcie" }));
    expect(click).toHaveBeenCalled();
    expect(screen.queryByRole("menu")).toBeNull();

    const file = new File(["x"], "aparat.jpg", { type: "image/jpeg" });
    await user.upload(camera, file);
    await user.type(screen.getByRole("textbox", { name: "Co kupić?" }), "Jogurt{Enter}");
    expect(onAdd).toHaveBeenCalledWith("Jogurt", null, "nabial", file);
  });

  test("Escape zamyka menu", async () => {
    const user = userEvent.setup();
    render(<AddItemForm onAdd={jest.fn()} allowPhoto />);
    await user.click(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

test("na laptopie aparat od razu otwiera wybór pliku, bez menu", async () => {
  const user = userEvent.setup();
  render(<AddItemForm onAdd={jest.fn()} allowPhoto />);
  const gallery = screen.getByLabelText("Zdjęcie do nowego produktu");
  const click = jest.spyOn(gallery, "click").mockImplementation(() => undefined);
  await user.click(screen.getByRole("button", { name: "Dołącz zdjęcie" }));
  expect(click).toHaveBeenCalled();
  expect(screen.queryByRole("menu")).toBeNull();
});

describe("inteligentne dodawanie", () => {
  test("„2 kg pomidorów” → Pomidory, 2 kg, warzywa", async () => {
    const onAdd = jest.fn();
    render(<AddItemForm onAdd={onAdd} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Co kupić?"), "2 kg pomidorów{Enter}");
    expect(onAdd).toHaveBeenCalledWith("Pomidory", "2 kg", "owoce_warzywa");
  });

  test("wklejona lista dodaje kilka produktów naraz", async () => {
    const onAdd = jest.fn();
    render(<AddItemForm onAdd={onAdd} />);
    const user = userEvent.setup();
    await user.click(screen.getByLabelText("Co kupić?"));
    await user.paste("mleko, chleb, 6 jajek");
    expect(screen.getByText("Dodasz 3 produkty")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Dodaj" }));
    expect(onAdd.mock.calls).toEqual([
      ["Mleko", null, "nabial"],
      ["Chleb", null, "pieczywo"],
      ["Jajka", "6", "nabial"],
    ]);
  });

  test("chip „Często kupujesz” dodaje produkt jednym kliknięciem", async () => {
    const onAdd = jest.fn();
    const suggestions = [
      { name: "Mleko", category: "nabial" as const, quantity: "2 l", uses: 5 },
      { name: "Chleb", category: "pieczywo" as const, quantity: null, uses: 3 },
    ];
    render(<AddItemForm onAdd={onAdd} suggestions={suggestions} onList={["Chleb"]} />);
    const user = userEvent.setup();
    // Chleba nie podpowiada, bo już czeka na liście.
    expect(screen.queryByRole("button", { name: /Dodaj Chleb/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Dodaj Mleko, 2 l" }));
    expect(onAdd).toHaveBeenCalledWith("Mleko", "2 l", "nabial");
  });
});

test("ten sam produkt na liście: „Dołóż” zwiększa ilość zamiast tworzyć duplikat", async () => {
  const onAdd = jest.fn();
  const onMerge = jest.fn();
  const items = [
    {
      id: "p1", list_id: "l", name: "Piwa", quantity: "8", category: "napoje" as const, photo: null,
      checked: false, version: 1, created_by: null, created_at: "", updated_at: "",
    },
  ];
  render(<AddItemForm onAdd={onAdd} items={items} onMerge={onMerge} />);
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Co kupić?"), "jedno piwo");
  expect(screen.getByText(/Już na liście: Piwa/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Dołóż" }));
  expect(onMerge).toHaveBeenCalledWith("p1", "9");
  expect(onAdd).not.toHaveBeenCalled();
});

describe("dokładanie do produktu z jednostką („Jabłka 2 kg”)", () => {
  const items = [
    {
      id: "j1", list_id: "l", name: "Jabłka", quantity: "2 kg", category: "owoce_warzywa" as const, photo: null,
      checked: false, version: 1, created_by: null, created_at: "", updated_at: "",
    },
  ];

  test("„jabłka 2” przejmuje kilogramy: 2 kg → 4 kg", async () => {
    const onMerge = jest.fn();
    render(<AddItemForm onAdd={jest.fn()} items={items} onMerge={onMerge} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Co kupić?"), "jabłka 2");
    expect(screen.getByText("2 kg → 4 kg")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Dołóż" }));
    expect(onMerge).toHaveBeenCalledWith("j1", "4 kg");
  });

  test("same „jabłka” to ten sam produkt: OK nic nie zmienia", async () => {
    const onMerge = jest.fn();
    const onAdd = jest.fn();
    render(<AddItemForm onAdd={onAdd} items={items} onMerge={onMerge} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Co kupić?"), "jabłka");
    await user.click(screen.getByRole("button", { name: "OK" }));
    expect(onMerge).not.toHaveBeenCalled();
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Co kupić?")).toHaveProperty("value", "");
  });

  test("inna jednostka („3 szt.”) to osobna pozycja", async () => {
    const onAdd = jest.fn();
    render(<AddItemForm onAdd={onAdd} items={items} onMerge={jest.fn()} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Co kupić?"), "jabłka 3 szt{Enter}");
    expect(onAdd).toHaveBeenCalledWith("Jabłka", "3 szt.", "owoce_warzywa");
  });
});
