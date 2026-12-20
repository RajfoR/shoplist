// Stan jednej listy: snapshot z REST + eventy z WS + zmiany optymistyczne.
// Zwykła klasa bez Reacta: łatwo ją testować, a hook `useList` to tylko
// cienka nakładka przez useSyncExternalStore.
import {
  applyEvent,
  type Category,
  CLOSE_UNAUTHORIZED,
  ListSocket,
  type Item,
  type ItemUpdate,
  type ListDetail,
  type ListEvent,
  type ListSocketOptions,
  type User,
} from "@shoplist/api-client";

import { ApiError, NetworkError, type Api, type PhotoFile } from "./api";
import { guessCategory } from "./categories";
import { nameKey, type Suggestion } from "./smartAdd";
import { applyPresence, describeEvent, MAX_NOTICES, type Notice } from "./live";
import {
  optimisticCreate,
  optimisticDelete,
  optimisticUpdate,
  rollbackCreate,
  rollbackDelete,
  rollbackUpdate,
  UNCONFIRMED_VERSION,
  withServerItem,
} from "./optimistic";

export type ListStatus = "loading" | "ready" | "not_found" | "deleted" | "error";
export type ConnectionStatus = "connecting" | "open" | "closed";

export interface ListState {
  list: ListDetail | null;
  status: ListStatus;
  /** Stan WebSocketu, np. do kropki „na żywo” w nagłówku. */
  connection: ConnectionStatus;
  /** Ostatni błąd operacji (do toasta). Czyść przez `clearError()`. */
  error: Error | null;
  /** Kto ma teraz otwartą listę (łącznie z nami). Pusta, gdy nie ma połączenia. */
  online: User[];
  /** Co zrobili inni, najnowsze na końcu (do toastów). Zamykaj przez `dismissNotice()`. */
  notices: Notice[];
  /** Id produktów, do których właśnie wysyłamy zdjęcie (do miniatury „wysyłam”). */
  uploading: string[];
  /** Historia listy (najczęściej kupowane), do podpowiedzi przy dodawaniu. */
  suggestions: Suggestion[];
}

export interface SocketLike {
  start(): void;
  stop(): void;
}

export type SocketFactory = (opts: ListSocketOptions) => SocketLike;

export interface ListStoreDeps {
  api: Api;
  listId: string;
  token: string;
  userId: string;
  wsUrl: string;
  generateId: () => string;
  createSocket?: SocketFactory;
  onUnauthorized?: () => void;
}

const defaultSocketFactory: SocketFactory = (opts) => new ListSocket(opts);

export class ListStore {
  private state: ListState = {
    list: null,
    status: "loading",
    connection: "connecting",
    error: null,
    online: [],
    notices: [],
    uploading: [],
    suggestions: [],
  };
  private readonly listeners = new Set<() => void>();
  private socket: SocketLike | null = null;
  private stopped = true;

  /** Eventy, które przyszły w trakcie pobierania snapshotu (kontrakt, pkt 6). */
  private snapshotsInFlight = 0;
  private buffered: ListEvent[] = [];

  /** Usunięte id: spóźniony `item.updated` nie może „wskrzesić” produktu. */
  private readonly tombstones = new Set<string>();

  /** Operacje na tym samym produkcie idą po kolei (np. dodaj i od razu odhacz). */
  private readonly chains = new Map<string, Promise<unknown>>();

  private noticeSeq = 0;

  constructor(private readonly deps: ListStoreDeps) {}

  // ---- integracja z useSyncExternalStore ----

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): ListState => this.state;

  // ---- cykl życia ----

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    const factory = this.deps.createSocket ?? defaultSocketFactory;
    this.socket = factory({
      baseUrl: this.deps.wsUrl,
      listId: this.deps.listId,
      token: this.deps.token,
      onReady: (online) => {
        this.set({ online });
        void this.resync();
      },
      onEvent: (event) => this.handleEvent(event),
      onFatal: (code) => this.handleFatal(code),
      // Bez połączenia nie wiemy, kto jest online: czyścimy, `ready` poda aktualny stan.
      onStatus: (connection) => this.set(connection === "open" ? { connection } : { connection, online: [] }),
    });
    this.socket.start();
    // Nie czekamy na WS: jeśli socket nie wstanie, lista i tak się załaduje.
    void this.resync();
    void this.loadSuggestions();
  }

  /** Podpowiedzi to dodatek: gdy się nie wczytają, formularz działa bez nich (bez toasta). */
  private loadSuggestions = async (): Promise<void> => {
    try {
      const suggestions = await this.deps.api.getSuggestions(this.deps.listId);
      if (!this.stopped) this.set({ suggestions });
    } catch {
      // celowo cicho
    }
  };

  /** „Wyczyść podpowiedzi”: optymistycznie od razu pusto, przy błędzie wracają. */
  clearSuggestions = async (): Promise<boolean> => {
    const before = this.state.suggestions;
    this.set({ suggestions: [] });
    try {
      await this.deps.api.clearSuggestions(this.deps.listId);
      return true;
    } catch (err) {
      this.set({ suggestions: before });
      this.fail(err);
      return false;
    }
  };

  /** Lokalnie to samo, co robi serwer (UPSERT): podpowiedzi od razu znają nowy produkt. */
  private remember(item: Item): void {
    const key = nameKey(item.name);
    const old = this.state.suggestions.find((s) => nameKey(s.name) === key);
    const entry: Suggestion = {
      name: item.name,
      category: item.category,
      quantity: item.quantity,
      uses: (old?.uses ?? 0) + 1,
    };
    const rest = this.state.suggestions.filter((s) => s !== old);
    // Ta sama kolejność co na serwerze: więcej dodań wyżej, przy remisie świeższe.
    const at = rest.findIndex((s) => s.uses <= entry.uses);
    const suggestions = at === -1 ? [...rest, entry] : [...rest.slice(0, at), entry, ...rest.slice(at)];
    this.set({ suggestions });
  }

  stop(): void {
    this.stopped = true;
    this.socket?.stop();
    this.socket = null;
  }

  // ---- synchronizacja ----

  resync = async (): Promise<void> => {
    this.snapshotsInFlight += 1;
    try {
      const snapshot = await this.deps.api.getList(this.deps.listId);
      if (this.stopped) return;
      let list: ListDetail | null = this.withoutTombstones(snapshot);
      for (const event of this.buffered) {
        if (list === null) break;
        if (!this.isTombstoned(event)) list = applyEvent(list, event);
      }
      if (list === null) this.set({ list: null, status: "deleted" });
      else this.set({ list, status: "ready" });
    } catch (err) {
      if (this.stopped) return;
      if (err instanceof ApiError && err.status === 404) {
        if (this.state.status !== "deleted") this.set({ list: null, status: "not_found" });
      } else {
        this.set({ error: asError(err), status: this.state.list ? this.state.status : "error" });
      }
    } finally {
      this.snapshotsInFlight -= 1;
      if (this.snapshotsInFlight === 0) this.buffered = [];
    }
  };

  private handleEvent(event: ListEvent): void {
    if (this.snapshotsInFlight > 0) this.buffered.push(event);
    if (event.type === "item.deleted") this.tombstones.add(event.data.id);
    // Przywrócony z kosza: zdejmujemy „nagrobek”, inaczej produkt by nie wrócił.
    if (event.type === "item.restored") this.tombstones.delete(event.data.id);
    if (event.type === "items.cleared") event.data.ids.forEach((id) => this.tombstones.add(id));
    if (this.isTombstoned(event)) return;
    this.announce(event); // przed applyEvent: potrzebny stan sprzed zmiany
    const online = applyPresence(this.state.online, event);
    if (online !== this.state.online) this.set({ online });
    this.updateList((list) => applyEvent(list, event));
  }

  private announce(event: ListEvent): void {
    const list = this.state.list;
    if (!list) return;
    const notice = describeEvent(event, list, this.deps.userId);
    if (!notice) return;
    this.noticeSeq += 1;
    const notices = [...this.state.notices, { ...notice, id: this.noticeSeq }];
    this.set({ notices: notices.slice(-MAX_NOTICES) }); // najstarsze wypadają
  }

  private handleFatal(code: number): void {
    if (code === CLOSE_UNAUTHORIZED) {
      this.deps.onUnauthorized?.();
      return;
    }
    if (this.state.status !== "deleted") this.set({ list: null, status: "not_found" });
  }

  // ---- operacje ----

  /** Bez `category` zgadujemy ją po nazwie („Mleko” → nabiał). */
  /**
   * Dodaje produkt. Opcjonalne zdjęcie idzie zaraz za nim w kolejce tego produktu:
   * id generuje klient (UUID), więc nie trzeba czekać, aż serwer je nada.
   */
  addItem = (name: string, quantity?: string | null, category?: Category, photo?: PhotoFile): Promise<boolean> => {
    const list = this.state.list;
    const trimmed = name.trim();
    if (!list || !trimmed) return Promise.resolve(false);

    const now = new Date().toISOString();
    const item: Item = {
      id: this.deps.generateId(),
      list_id: list.id,
      name: trimmed,
      quantity: quantity?.trim() || null,
      category: category ?? guessCategory(trimmed),
      photo: null,
      checked: false,
      version: UNCONFIRMED_VERSION,
      created_by: this.deps.userId,
      created_at: now,
      updated_at: now,
    };
    this.updateList((l) => optimisticCreate(l, item));
    this.remember(item);

    const created = this.enqueue(item.id, async () => {
      try {
        const saved = await this.deps.api.addItem(list.id, {
          id: item.id,
          name: item.name,
          quantity: item.quantity,
          category: item.category,
        });
        this.applyServerItem(saved);
        return true;
      } catch (err) {
        // 409 = produkt już jest na serwerze (retry po zerwanym połączeniu).
        if (err instanceof ApiError && err.status === 409) {
          void this.resync();
          return true;
        }
        this.updateList((l) => rollbackCreate(l, item.id));
        this.fail(err);
        return false;
      }
    });
    if (photo) void this.setPhoto(item.id, photo);
    return created;
  };

  updateItem = (itemId: string, patch: ItemUpdate): Promise<boolean> => {
    const previous = this.findItem(itemId);
    if (!previous) return Promise.resolve(false);
    this.updateList((l) => optimisticUpdate(l, itemId, patch));

    return this.enqueue(itemId, async () => {
      try {
        this.applyServerItem(await this.deps.api.updateItem(itemId, patch));
        return true;
      } catch (err) {
        this.updateList((l) => rollbackUpdate(l, previous));
        this.fail(err);
        return false;
      }
    });
  };

  toggleItem = (itemId: string): Promise<boolean> => {
    const item = this.findItem(itemId);
    if (!item) return Promise.resolve(false);
    return this.updateItem(itemId, { checked: !item.checked });
  };

  /**
   * Zdjęcie przy produkcie. Bez optimistic update: miniaturę pokazujemy dopiero, gdy
   * serwer przetworzy obraz (zmniejszenie, usunięcie EXIF) i nada mu adres.
   */
  setPhoto = (itemId: string, file: PhotoFile): Promise<boolean> => {
    if (!this.findItem(itemId)) return Promise.resolve(false);
    this.set({ uploading: [...this.state.uploading, itemId] });
    return this.enqueue(itemId, async () => {
      // Sprawdzamy jeszcze raz w kolejce: produkt mógł zniknąć (np. nieudane dodanie
      // cofnięte rollbackiem albo usunięcie przez kogoś innego). Wtedy nie wysyłamy.
      if (!this.findItem(itemId)) return false;
      try {
        this.applyServerItem(await this.deps.api.uploadPhoto(itemId, file));
        return true;
      } catch (err) {
        this.fail(err);
        return false;
      }
    }).finally(() => this.set({ uploading: withoutOne(this.state.uploading, itemId) }));
  };

  removePhoto = (itemId: string): Promise<boolean> => {
    const previous = this.findItem(itemId);
    if (!previous) return Promise.resolve(false);
    this.updateList((l) => ({ ...l, items: l.items.map((i) => (i.id === itemId ? { ...i, photo: null } : i)) }));
    return this.enqueue(itemId, async () => {
      try {
        this.applyServerItem(await this.deps.api.removePhoto(itemId));
        return true;
      } catch (err) {
        this.updateList((l) => rollbackUpdate(l, previous));
        this.fail(err);
        return false;
      }
    });
  };

  /** „Wyczyść kupione”: odhaczone znikają od razu, a przy błędzie wracają. */
  clearChecked = async (): Promise<boolean> => {
    const list = this.state.list;
    if (!list) return false;
    const removed = list.items.filter((i) => i.checked);
    if (removed.length === 0) return true;
    removed.forEach((i) => this.tombstones.add(i.id));
    const ids = new Set(removed.map((i) => i.id));
    this.updateList((l) => ({ ...l, items: l.items.filter((i) => !ids.has(i.id)) }));
    try {
      await this.deps.api.clearChecked(list.id);
      return true;
    } catch (err) {
      removed.forEach((i) => this.tombstones.delete(i.id));
      this.updateList((l) => removed.reduce(rollbackDelete, l));
      this.fail(err);
      return false;
    }
  };

  deleteItem = (itemId: string): Promise<boolean> => {
    const previous = this.findItem(itemId);
    if (!previous) return Promise.resolve(false);
    this.tombstones.add(itemId);
    this.updateList((l) => optimisticDelete(l, itemId));

    return this.enqueue(itemId, async () => {
      try {
        await this.deps.api.deleteItem(itemId);
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return true; // ktoś usunął pierwszy
        this.tombstones.delete(itemId);
        this.updateList((l) => rollbackDelete(l, previous));
        this.fail(err);
        return false;
      }
    });
  };

  /**
   * „Cofnij” po usunięciu: produkt wraca od razu (optymistycznie), serwer wyjmuje go z kosza
   * i rozsyła `item.restored`, więc wraca też u innych. Za późno (kosz wyczyszczony): znika
   * z powrotem i pokazujemy błąd.
   */
  restoreItem = (item: Item): Promise<boolean> => {
    this.tombstones.delete(item.id);
    this.updateList((l) => rollbackDelete(l, item));
    return this.enqueue(item.id, async () => {
      try {
        this.applyServerItem(await this.deps.api.restoreItem(item.id));
        return true;
      } catch (err) {
        this.tombstones.add(item.id);
        this.updateList((l) => optimisticDelete(l, item.id));
        this.fail(err);
        return false;
      }
    });
  };

  renameList = async (name: string): Promise<boolean> => {
    const list = this.state.list;
    const trimmed = name.trim();
    if (!list || !trimmed) return false;
    const previousName = list.name;
    this.updateList((l) => ({ ...l, name: trimmed }));
    try {
      const saved = await this.deps.api.renameList(list.id, trimmed);
      this.updateList((l) => ({ ...l, ...saved }));
      return true;
    } catch (err) {
      this.updateList((l) => (l.name === trimmed ? { ...l, name: previousName } : l));
      this.fail(err);
      return false;
    }
  };

  /**
   * Właściciel odbiera komuś dostęp. Optymistycznie: osoba znika od razu,
   * a przy błędzie serwera wraca na swoje miejsce.
   */
  removeMember = async (userId: string): Promise<boolean> => {
    const before = this.state.list?.members;
    this.updateList((l) => ({ ...l, members: l.members.filter((m) => m.id !== userId) }));
    try {
      await this.deps.api.removeMember(this.deps.listId, userId);
      return true;
    } catch (err) {
      if (before) this.updateList((l) => ({ ...l, members: before }));
      this.fail(err);
      return false;
    }
  };

  /** Nowy link zaproszenia (tylko właściciel). Nieoptymistyczne: link zna dopiero serwer. */
  resetShareToken = async (): Promise<boolean> => {
    try {
      const { share_token } = await this.deps.api.resetShareToken(this.deps.listId);
      this.updateList((l) => ({ ...l, share_token }));
      return true;
    } catch (err) {
      this.fail(err);
      return false;
    }
  };

  /** Nieoptymistyczne: operacja nieodwracalna, a nie-właściciel dostaje 403. */
  deleteList = async (): Promise<boolean> => {
    try {
      await this.deps.api.deleteList(this.deps.listId);
      this.set({ list: null, status: "deleted" });
      return true;
    } catch (err) {
      this.fail(err);
      return false;
    }
  };

  clearError = (): void => {
    if (this.state.error) this.set({ error: null });
  };

  dismissNotice = (id: number): void => {
    if (this.state.notices.some((n) => n.id === id)) {
      this.set({ notices: this.state.notices.filter((n) => n.id !== id) });
    }
  };

  // ---- pomocnicze ----

  private set(patch: Partial<ListState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private updateList(fn: (list: ListDetail) => ListDetail | null): void {
    const current = this.state.list;
    if (!current) return;
    const next = fn(current);
    if (next === null) this.set({ list: null, status: "deleted" });
    else if (next !== current) this.set({ list: next });
  }

  private applyServerItem(item: Item): void {
    if (this.tombstones.has(item.id)) return;
    this.updateList((l) => withServerItem(l, item));
  }

  private findItem(itemId: string): Item | undefined {
    return this.state.list?.items.find((i) => i.id === itemId);
  }

  private isTombstoned(event: ListEvent): boolean {
    return (
      (event.type === "item.created" || event.type === "item.updated") &&
      this.tombstones.has(event.data.id)
    );
  }

  private withoutTombstones(list: ListDetail): ListDetail {
    if (this.tombstones.size === 0) return list;
    return { ...list, items: list.items.filter((i) => !this.tombstones.has(i.id)) };
  }

  private enqueue<T>(key: string, op: () => Promise<T>): Promise<T> {
    const previous = this.chains.get(key) ?? Promise.resolve();
    const run = previous.then(op, op);
    this.chains.set(key, run);
    const cleanup = () => {
      if (this.chains.get(key) === run) this.chains.delete(key);
    };
    run.then(cleanup, cleanup);
    return run;
  }

  private fail(err: unknown): void {
    this.set({ error: asError(err) });
    // Po błędzie serwera dociągamy prawdę z serwera. Bez sieci nie ma sensu,
    // bo socket i tak zrobi resync po reconnect (onReady).
    if (!(err instanceof NetworkError)) void this.resync();
  }
}

/** Usuwa jedno wystąpienie: dwa zdjęcia wysyłane pod rząd do tego samego produktu to dwa wpisy. */
function withoutOne(ids: string[], id: string): string[] {
  const i = ids.indexOf(id);
  return i === -1 ? ids : [...ids.slice(0, i), ...ids.slice(i + 1)];
}

function asError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}
