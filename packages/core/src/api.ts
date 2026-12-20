import type {
  Item,
  ItemCreate,
  ItemUpdate,
  ListDetail,
  ListSummary,
  Me,
  ShoppingList,
  TokenOut,
} from "@shoplist/api-client";

import type { Suggestion } from "./smartAdd";

/** Serwer odpowiedział statusem błędu (4xx/5xx). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`API error ${status}`);
    this.name = "ApiError";
  }
}

/** Żądanie w ogóle nie doszło (brak sieci, DNS, CORS, timeout). */
export class NetworkError extends Error {
  constructor(readonly cause: unknown) {
    super("Network error");
    this.name = "NetworkError";
  }
}

export interface ApiOptions {
  baseUrl: string;
  getToken: () => string | null;
  /** Wołane przy 401 na żądaniu z tokenem: sesja wygasła albo token jest zły. */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Plik zdjęcia: Blob/File w przeglądarce, {uri, name, type} w React Native. */
export type PhotoFile = Blob | { uri: string; name: string; type: string };

/** Adres zdjęcia produktu na serwerze. */
export function photoUrl(apiUrl: string, key: string): string {
  return `${apiUrl}/photos/${encodeURIComponent(key)}`;
}

export function createApi(opts: ApiOptions) {
  const doFetch: typeof fetch = opts.fetch ?? ((...args) => fetch(...args));

  async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
    const token = opts.getToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    // FormData (plik) wysyłamy bez Content-Type: fetch sam ustawi multipart/form-data
    // razem z „boundary”, czyli separatorem części formularza.
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";

    let res: Response;
    try {
      res = await doFetch(opts.baseUrl + path, {
        method,
        headers,
        body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      });
    } catch (err) {
      throw new NetworkError(err);
    }

    if (res.status === 204) return undefined as T;
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      if (res.status === 401 && token) opts.onUnauthorized?.();
      throw new ApiError(res.status, data);
    }
    return data as T;
  }

  const id = encodeURIComponent;

  return {
    loginAsGuest: (display_name: string) => request<TokenOut>("POST", "/auth/guest", { display_name }),
    register: (username: string, password: string, display_name: string) =>
      request<TokenOut>("POST", "/auth/register", { username, password, display_name }),
    login: (username: string, password: string) =>
      request<TokenOut>("POST", "/auth/login", { username, password }),
    /** Gość dostaje login i hasło; listy zostają (to ten sam użytkownik). */
    upgradeAccount: (username: string, password: string) =>
      request<TokenOut>("POST", "/auth/upgrade", { username, password }),
    me: () => request<Me>("GET", "/me"),
    getLists: () => request<ListSummary[]>("GET", "/lists"),
    createList: (name: string) => request<ListDetail>("POST", "/lists", { name }),
    getList: (listId: string) => request<ListDetail>("GET", `/lists/${id(listId)}`),
    renameList: (listId: string, name: string) =>
      request<ShoppingList>("PATCH", `/lists/${id(listId)}`, { name }),
    deleteList: (listId: string) => request<void>("DELETE", `/lists/${id(listId)}`),
    restoreItem: (itemId: string) => request<Item>("POST", `/items/${id(itemId)}/restore`),
    clearSuggestions: (listId: string) => request<void>("DELETE", `/lists/${id(listId)}/suggestions`),
    getSuggestions: (listId: string) => request<Suggestion[]>("GET", `/lists/${id(listId)}/suggestions`),
    resetShareToken: (listId: string) =>
      request<{ share_token: string }>("POST", `/lists/${id(listId)}/share-token`),
    removeMember: (listId: string, userId: string) =>
      request<void>("DELETE", `/lists/${id(listId)}/members/${id(userId)}`),
    joinList: (share_token: string) => request<ListDetail>("POST", "/lists/join", { share_token }),
    addItem: (listId: string, body: ItemCreate) =>
      request<Item>("POST", `/lists/${id(listId)}/items`, body),
    updateItem: (itemId: string, patch: ItemUpdate) =>
      request<Item>("PATCH", `/items/${id(itemId)}`, patch),
    deleteItem: (itemId: string) => request<void>("DELETE", `/items/${id(itemId)}`),
    uploadPhoto: (itemId: string, file: PhotoFile) => {
      const form = new FormData();
      // React Native przyjmuje {uri, name, type} zamiast Bloba (plik z aparatu na dysku).
      form.append("file", file as Blob);
      return request<Item>("PUT", `/items/${id(itemId)}/photo`, form);
    },
    removePhoto: (itemId: string) => request<Item>("DELETE", `/items/${id(itemId)}/photo`),
    clearChecked: (listId: string) =>
      request<{ deleted: string[] }>("POST", `/lists/${id(listId)}/clear-checked`),
  };
}

export type Api = ReturnType<typeof createApi>;
