import { ApiError, NetworkError } from "../src/api";
import { ListStore } from "../src/listStore";
import {
  deferred,
  event,
  fakeApi,
  fakeSocket,
  flush,
  item,
  LIST_ID,
  listDetail,
  ME,
} from "./fixtures";

function setup(initialItems = [item("a")]) {
  const api = fakeApi();
  api.getList.mockResolvedValue(listDetail(initialItems));
  const socket = fakeSocket();
  const onUnauthorized = jest.fn();
  let n = 0;
  const store = new ListStore({
    api,
    listId: LIST_ID,
    token: "t",
    userId: ME,
    wsUrl: "ws://test",
    generateId: () => `new-${++n}`,
    createSocket: socket.factory,
    onUnauthorized,
  });
  return { api, socket, store, onUnauthorized };
}

async function started(initialItems?: Parameters<typeof setup>[0]) {
  const ctx = setup(initialItems);
  ctx.store.start();
  await flush();
  return ctx;
}

const ids = (store: ListStore) => store.getState().list?.items.map((i) => i.id);

describe("ListStore — synchronizacja", () => {
  test("start ładuje snapshot bez czekania na WebSocket", async () => {
    const { store, socket } = await started();
    expect(store.getState().status).toBe("ready");
    expect(ids(store)).toEqual(["a"]);
    expect(socket.sockets[0]!.started).toBe(true);
  });

  test("onReady (reconnect) robi resync", async () => {
    const { store, api, socket } = await started();
    api.getList.mockResolvedValue(listDetail([item("a"), item("b")]));
    socket.current.onReady([]);
    await flush();
    expect(ids(store)).toEqual(["a", "b"]);
  });

  test("eventy z WS trafiają do stanu, a własne echo nic nie psuje", async () => {
    const { store, socket } = await started();
    socket.current.onEvent(event("item.updated", item("a", { version: 2, checked: true })));
    expect(store.getState().list!.items[0]).toMatchObject({ checked: true, version: 2 });

    socket.current.onEvent(event("item.updated", item("a", { version: 2, checked: false })));
    expect(store.getState().list!.items[0]!.checked).toBe(true);
  });

  test("eventy, które przyszły w trakcie snapshotu, są aplikowane po nim", async () => {
    const { store, api, socket } = await started();
    const snapshot = deferred<ReturnType<typeof listDetail>>();
    api.getList.mockReturnValue(snapshot.promise);

    socket.current.onReady([]);
    socket.current.onEvent(event("item.created", item("b")));
    // Snapshot został zrobiony przed utworzeniem "b", więc go nie zawiera.
    snapshot.resolve(listDetail([item("a")]));
    await flush();

    expect(ids(store)).toEqual(["a", "b"]);
  });

  test("list.deleted → status deleted", async () => {
    const { store, socket } = await started();
    socket.current.onEvent(event("list.deleted", { id: LIST_ID }));
    expect(store.getState()).toMatchObject({ status: "deleted", list: null });
  });

  test("4404 → not_found, 4401 → wylogowanie", async () => {
    const { store, socket, onUnauthorized } = await started();
    socket.current.onFatal!(4401);
    expect(onUnauthorized).toHaveBeenCalled();
    socket.current.onFatal!(4404);
    expect(store.getState().status).toBe("not_found");
  });

  test("404 przy snapshocie → not_found", async () => {
    const { store, api } = setup();
    api.getList.mockRejectedValue(new ApiError(404, null));
    store.start();
    await flush();
    expect(store.getState().status).toBe("not_found");
  });

  test("po stop() spóźniony snapshot nie zmienia stanu", async () => {
    const { store, api } = setup();
    const snapshot = deferred<ReturnType<typeof listDetail>>();
    api.getList.mockReturnValue(snapshot.promise);
    store.start();
    store.stop();
    snapshot.resolve(listDetail());
    await flush();
    expect(store.getState().status).toBe("loading");
  });
});

describe("ListStore — dodawanie", () => {
  test("produkt pojawia się od razu, a odpowiedź serwera go potwierdza", async () => {
    const { store, api } = await started([]);
    const response = deferred<ReturnType<typeof item>>();
    api.addItem.mockReturnValue(response.promise);

    const done = store.addItem("  Mleko ", "2 l");
    expect(store.getState().list!.items).toEqual([
      expect.objectContaining({
        id: "new-1", name: "Mleko", quantity: "2 l", category: "nabial", version: 0, created_by: ME,
      }),
    ]);
    await flush(); // żądanie startuje w kolejnym mikrotasku (kolejka per produkt)
    // Kategoria zgadnięta po nazwie i wysłana do serwera.
    expect(api.addItem).toHaveBeenCalledWith(LIST_ID, {
      id: "new-1", name: "Mleko", quantity: "2 l", category: "nabial",
    });

    response.resolve(item("new-1", { name: "Mleko", version: 1 }));
    await expect(done).resolves.toBe(true);
    expect(store.getState().list!.items[0]!.version).toBe(1);
  });

  test("jawna kategoria wygrywa ze zgadywaniem", async () => {
    const { store, api } = await started([]);
    api.addItem.mockResolvedValue(item("new-1", { category: "napoje" }));
    void store.addItem("Mleko owsiane", null, "napoje");
    expect(store.getState().list!.items[0]!.category).toBe("napoje");
  });

  test("zmiana kategorii jest optymistyczna", async () => {
    const { store, api } = await started([item("a", { category: "inne" })]);
    api.updateItem.mockReturnValue(new Promise(() => {})); // serwer jeszcze nie odpowiedział
    void store.updateItem("a", { category: "chemia" });
    expect(store.getState().list!.items[0]!.category).toBe("chemia");
  });

  test("event z WS przed odpowiedzią REST nie robi duplikatu", async () => {
    const { store, api, socket } = await started([]);
    const response = deferred<ReturnType<typeof item>>();
    api.addItem.mockReturnValue(response.promise);

    const done = store.addItem("Mleko");
    socket.current.onEvent(event("item.created", item("new-1", { version: 1 }), ME));
    response.resolve(item("new-1", { version: 1 }));
    await done;

    expect(ids(store)).toEqual(["new-1"]);
  });

  test("błąd serwera → rollback i error", async () => {
    const { store, api } = await started([]);
    api.addItem.mockRejectedValue(new ApiError(500, null));
    await expect(store.addItem("Mleko")).resolves.toBe(false);
    expect(ids(store)).toEqual([]);
    expect(store.getState().error).toBeInstanceOf(ApiError);
  });

  test("409 (retry, produkt już jest) → bez rollbacku, resync", async () => {
    const { store, api } = await started([]);
    api.addItem.mockRejectedValue(new ApiError(409, null));
    api.getList.mockResolvedValue(listDetail([item("new-1")]));
    await expect(store.addItem("Mleko")).resolves.toBe(true);
    await flush();
    expect(ids(store)).toEqual(["new-1"]);
    expect(store.getState().error).toBeNull();
  });

  test("puste nazwy są ignorowane", async () => {
    const { store, api } = await started([]);
    await expect(store.addItem("   ")).resolves.toBe(false);
    expect(api.addItem).not.toHaveBeenCalled();
  });

  test("odhaczenie świeżo dodanego produktu czeka na POST", async () => {
    const { store, api } = await started([]);
    const response = deferred<ReturnType<typeof item>>();
    api.addItem.mockReturnValue(response.promise);
    api.updateItem.mockResolvedValue(item("new-1", { version: 2, checked: true }));

    void store.addItem("Mleko");
    const toggled = store.toggleItem("new-1");
    expect(store.getState().list!.items[0]!.checked).toBe(true); // optymistycznie od razu
    await flush();
    expect(api.updateItem).not.toHaveBeenCalled(); // ale PATCH dopiero po POST

    response.resolve(item("new-1", { version: 1 }));
    await toggled;
    expect(api.updateItem).toHaveBeenCalledWith("new-1", { checked: true });
    expect(store.getState().list!.items[0]).toMatchObject({ checked: true, version: 2 });
  });
});

describe("ListStore — edycja i usuwanie", () => {
  test("toggle: optymistycznie, potem wersja z serwera", async () => {
    const { store, api } = await started();
    api.updateItem.mockResolvedValue(item("a", { version: 2, checked: true }));
    const done = store.toggleItem("a");
    expect(store.getState().list!.items[0]).toMatchObject({ checked: true, version: 1 });
    await done;
    expect(store.getState().list!.items[0]).toMatchObject({ checked: true, version: 2 });
  });

  test("toggle: błąd → rollback", async () => {
    const { store, api } = await started();
    api.updateItem.mockRejectedValue(new NetworkError(new Error("offline")));
    await expect(store.toggleItem("a")).resolves.toBe(false);
    expect(store.getState().list!.items[0]!.checked).toBe(false);
    expect(store.getState().error).toBeInstanceOf(NetworkError);
    expect(api.getList).toHaveBeenCalledTimes(1); // bez sieci nie próbujemy resync
  });

  test("delete: spóźniony item.updated nie wskrzesza produktu", async () => {
    const { store, api, socket } = await started();
    api.deleteItem.mockResolvedValue(undefined);
    await store.deleteItem("a");
    socket.current.onEvent(event("item.updated", item("a", { version: 5 })));
    expect(ids(store)).toEqual([]);
  });

  test("delete: 404 (ktoś usunął pierwszy) to sukces", async () => {
    const { store, api } = await started();
    api.deleteItem.mockRejectedValue(new ApiError(404, null));
    await expect(store.deleteItem("a")).resolves.toBe(true);
    expect(ids(store)).toEqual([]);
  });

  test("delete: błąd → produkt wraca", async () => {
    const { store, api } = await started();
    api.deleteItem.mockRejectedValue(new ApiError(500, null));
    await store.deleteItem("a");
    expect(ids(store)).toEqual(["a"]);
  });

  test("rename: błąd → stara nazwa", async () => {
    const { store, api } = await started();
    api.renameList.mockRejectedValue(new ApiError(500, null));
    const done = store.renameList("Lidl");
    expect(store.getState().list!.name).toBe("Lidl");
    await done;
    expect(store.getState().list!.name).toBe("Biedronka");
  });

  test("podpowiedzi: wczytane przy starcie, a dodany produkt od razu w nich jest", async () => {
    const { store, api } = await started();
    await flush();
    expect(api.getSuggestions).toHaveBeenCalled();
    await store.addItem("Kefir", "2", "nabial");
    expect(store.getState().suggestions[0]).toEqual({ name: "Kefir", category: "nabial", quantity: "2", uses: 1 });
    await store.addItem("kefir ", null, "nabial");
    expect(store.getState().suggestions.filter((s) => s.name.toLowerCase().trim() === "kefir")).toHaveLength(1);
    expect(store.getState().suggestions[0]?.uses).toBe(2);
  });

  test("clearSuggestions: pusto od razu, błąd przywraca", async () => {
    const { store, api } = await started();
    await store.addItem("Kefir");
    api.clearSuggestions.mockResolvedValueOnce(undefined);
    await expect(store.clearSuggestions()).resolves.toBe(true);
    expect(store.getState().suggestions).toEqual([]);
    await store.addItem("Kawa");
    api.clearSuggestions.mockRejectedValueOnce(new Error("offline"));
    await expect(store.clearSuggestions()).resolves.toBe(false);
    expect(store.getState().suggestions.map((s) => s.name)).toEqual(["Kawa"]);
  });

  test("restoreItem: produkt wraca od razu, a „za późno” (410) go zabiera z błędem", async () => {
    const { store, api } = await started([item("a", { name: "Mleko" })]);
    const milk = store.getState().list!.items[0]!;
    api.deleteItem.mockResolvedValue(undefined);
    await store.deleteItem(milk.id);
    expect(ids(store)).toEqual([]);

    api.restoreItem.mockResolvedValueOnce({ ...milk, version: milk.version + 2 });
    await expect(store.restoreItem(milk)).resolves.toBe(true);
    expect(ids(store)).toEqual([milk.id]);

    await store.deleteItem(milk.id);
    api.restoreItem.mockRejectedValueOnce(new ApiError(410, null));
    await expect(store.restoreItem(milk)).resolves.toBe(false);
    expect(ids(store)).toEqual([]);
    expect(store.getState().error).not.toBeNull();
  });

  test("item.restored z WebSocketa przywraca produkt usunięty wcześniej (nagrobek zdjęty)", async () => {
    const { store, socket } = await started([item("a", { name: "Mleko" })]);
    const milk = store.getState().list!.items[0]!;
    socket.current.onEvent(event("item.deleted", { id: milk.id }, "user-other"));
    expect(ids(store)).toEqual([]);
    socket.current.onEvent(event("item.restored", { ...milk, version: milk.version + 2 }, "user-other"));
    expect(ids(store)).toEqual([milk.id]);
  });

  test("resetShareToken: nowy link trafia do stanu listy", async () => {
    const { store, api } = await started();
    api.resetShareToken.mockResolvedValue({ share_token: "nowy-token" });
    await expect(store.resetShareToken()).resolves.toBe(true);
    expect(store.getState().list!.share_token).toBe("nowy-token");
  });

  test("list.share_token z WebSocketa podmienia link u innych", async () => {
    const { store, socket } = await started();
    socket.current.onEvent(event("list.share_token", { share_token: "od-ani" }, ME));
    expect(store.getState().list!.share_token).toBe("od-ani");
  });

  test("removeMember: osoba znika od razu, błąd serwera ją przywraca", async () => {
    const { store, api } = await started();
    const ania = { id: "user-other", display_name: "Ania", is_guest: true };
    const me = store.getState().list!.members[0]!;
    store["set"]({ list: { ...store.getState().list!, members: [me, ania] } });

    api.removeMember.mockResolvedValue(undefined);
    await expect(store.removeMember(ania.id)).resolves.toBe(true);
    expect(store.getState().list!.members).toEqual([me]);
    expect(api.removeMember).toHaveBeenCalledWith(store.getState().list!.id, ania.id);

    // Po błędzie store i tak dociąga stan z serwera; tam Ania nadal jest członkiem.
    const withAnia = { ...store.getState().list!, members: [me, ania] };
    store["set"]({ list: withAnia });
    api.getList.mockResolvedValue(withAnia);
    api.removeMember.mockRejectedValue(new ApiError(403, null));
    await expect(store.removeMember(ania.id)).resolves.toBe(false);
    expect(store.getState().list!.members).toEqual([me, ania]);
  });

  test("deleteList: 403 dla nie-właściciela zostawia listę", async () => {
    const { store, api } = await started();
    api.deleteList.mockRejectedValue(new ApiError(403, null));
    await expect(store.deleteList()).resolves.toBe(false);
    expect(store.getState().status).toBe("ready");
  });
});

describe("ListStore — obecność i powiadomienia", () => {
  const ania = { id: "user-other", display_name: "Ania", is_guest: true };
  const me = { id: ME, display_name: "Ja", is_guest: true };

  test("member.removed z WebSocketa usuwa osobę z członków", async () => {
    const { store, socket } = await started();
    store["set"]({ list: { ...store.getState().list!, members: [me, ania] } });
    socket.current.onEvent(event("member.removed", { user_id: ania.id }, ME));
    expect(store.getState().list!.members).toEqual([me]);
  });

  test("ready podaje, kto jest online, a presence.* to aktualizuje", async () => {
    const { store, socket } = await started();
    socket.current.onStatus!("open");
    socket.current.onReady([me]);
    expect(store.getState().online).toEqual([me]);

    socket.current.onEvent(event("presence.joined", ania));
    expect(store.getState().online).toEqual([me, ania]);

    socket.current.onEvent(event("presence.left", ania));
    expect(store.getState().online).toEqual([me]);
  });

  test("po zerwaniu połączenia lista online jest czyszczona", async () => {
    const { store, socket } = await started();
    socket.current.onReady([me, ania]);
    socket.current.onStatus!("closed");
    expect(store.getState().online).toEqual([]);
  });

  test("akcje innych dają powiadomienia, własne nie", async () => {
    const { store, socket } = await started();
    socket.current.onEvent(event("member.joined", ania));
    socket.current.onEvent(event("item.created", item("b", { name: "Chleb" })));
    socket.current.onEvent(event("item.created", item("c"), ME));

    expect(store.getState().notices.map((n) => n.text)).toEqual([
      "Ania dołącza do listy",
      "Ania dodaje „Chleb”",
    ]);
  });

  test("najwyżej 3 powiadomienia, najstarsze wypadają; dismissNotice zamyka", async () => {
    const { store, socket } = await started();
    for (const name of ["A", "B", "C", "D"]) {
      socket.current.onEvent(event("item.created", item(name, { name })));
    }
    const notices = store.getState().notices;
    expect(notices.map((n) => n.text)).toEqual(["Ktoś dodaje „B”", "Ktoś dodaje „C”", "Ktoś dodaje „D”"]);

    store.dismissNotice(notices[0]!.id);
    expect(store.getState().notices).toHaveLength(2);
  });
});

describe("ListStore — zdjęcia i czyszczenie koszyka", () => {
  test("zdjęcie: miniatura dopiero po odpowiedzi serwera", async () => {
    const { store, api } = await started();
    const response = deferred<ReturnType<typeof item>>();
    api.uploadPhoto.mockReturnValue(response.promise);

    const done = store.setPhoto("a", new Blob(["x"]));
    expect(store.getState().list!.items[0]!.photo).toBeNull(); // bez optimistic update
    response.resolve(item("a", { photo: "k.jpg", version: 2 }));
    await expect(done).resolves.toBe(true);
    expect(store.getState().list!.items[0]!.photo).toBe("k.jpg");
  });

  test("zdjęcie: w trakcie wysyłania id produktu jest w `uploading`", async () => {
    const { store, api } = await started();
    const response = deferred<ReturnType<typeof item>>();
    api.uploadPhoto.mockReturnValue(response.promise);

    const done = store.setPhoto("a", new Blob(["x"]));
    expect(store.getState().uploading).toEqual(["a"]);
    response.resolve(item("a", { photo: "k.jpg", version: 2 }));
    await done;
    expect(store.getState().uploading).toEqual([]);
  });

  test("dodanie ze zdjęciem: najpierw produkt, potem zdjęcie (ta sama kolejka)", async () => {
    const { store, api } = await started([]);
    const created = deferred<ReturnType<typeof item>>();
    api.addItem.mockReturnValue(created.promise);
    api.uploadPhoto.mockResolvedValue(item("new-1", { name: "Jogurt", photo: "k.jpg", version: 2 }));

    const photo = new Blob(["x"]);
    const done = store.addItem("Jogurt", null, undefined, photo);
    expect(ids(store)).toEqual(["new-1"]); // produkt widać od razu
    expect(store.getState().uploading).toEqual(["new-1"]); // miniatura „wysyłam”
    await flush();
    expect(api.uploadPhoto).not.toHaveBeenCalled(); // czeka, aż serwer utworzy produkt

    created.resolve(item("new-1", { name: "Jogurt" }));
    await expect(done).resolves.toBe(true);
    await flush();
    expect(api.uploadPhoto).toHaveBeenCalledWith("new-1", photo);
    expect(store.getState().list!.items[0]!.photo).toBe("k.jpg");
    expect(store.getState().uploading).toEqual([]);
  });

  test("dodanie ze zdjęciem: gdy produkt się nie zapisał, zdjęcia nie wysyłamy", async () => {
    const { store, api } = await started([]);
    api.addItem.mockRejectedValue(new ApiError(422, null));

    await expect(store.addItem("Jogurt", null, undefined, new Blob(["x"]))).resolves.toBe(false);
    await flush();
    expect(ids(store)).toEqual([]);
    expect(api.uploadPhoto).not.toHaveBeenCalled();
    expect(store.getState().uploading).toEqual([]);
  });

  test("zdjęcie: błąd serwera trafia do error", async () => {
    const { store, api } = await started();
    api.uploadPhoto.mockRejectedValue(new ApiError(422, null));
    await expect(store.setPhoto("a", new Blob(["x"]))).resolves.toBe(false);
    expect(store.getState().error).toBeInstanceOf(ApiError);
  });

  test("usunięcie zdjęcia jest optymistyczne, a błąd je przywraca", async () => {
    const { store, api } = await started([item("a", { photo: "k.jpg" })]);
    api.removePhoto.mockRejectedValue(new ApiError(500, null));
    const done = store.removePhoto("a");
    expect(store.getState().list!.items[0]!.photo).toBeNull();
    await done;
    expect(store.getState().list!.items[0]!.photo).toBe("k.jpg");
  });

  test("wyczyść kupione: odhaczone znikają od razu, błąd je przywraca", async () => {
    const { store, api } = await started([item("a"), item("b", { checked: true }), item("c", { checked: true })]);
    const response = deferred<{ deleted: string[] }>();
    api.clearChecked.mockReturnValue(response.promise);

    const done = store.clearChecked();
    expect(ids(store)).toEqual(["a"]);
    response.reject(new NetworkError(new TypeError("offline")));
    await expect(done).resolves.toBe(false);
    expect(ids(store)).toEqual(["a", "b", "c"]);
  });

  test("event items.cleared od innej osoby usuwa produkty i daje jeden toast", async () => {
    const { store, socket } = await started([item("a"), item("b", { checked: true })]);
    socket.current.onEvent(event("items.cleared", { ids: ["b"] }));
    expect(ids(store)).toEqual(["a"]);
    expect(store.getState().notices.map((n) => n.text)).toEqual(["Ktoś czyści koszyk (1)"]);
  });
});
