# CLAUDE.md

Shoplist: współdzielone listy zakupów z synchronizacją w czasie rzeczywistym.
Monorepo `pnpm` (pnpm 9.15, Node 22) + backend w Pythonie 3.12.
**Język:** Dokumentacja, komentarze w kodzie, komunikaty commitów oraz teksty w UI muszą być po **polsku**.

## Reguły pracy (obowiązkowe)

* **Najpierw kontrakt:** Przed zmianą w REST API lub WebSocket zaktualizuj `docs/CONTRACT.md`.
* **Migracje i typy:** Każda zmiana modeli SQLAlchemy wymaga migracji Alembic (`alembic check` musi przejść). Każda zmiana w endpointach API wymaga odświeżenia typów przez `pnpm gen:api` (przy działającym backendzie).
* **Weryfikacja przed zakończeniem zadania:**
* Przy zmianach w backendzie uruchom: `pytest -q && ruff check . && ruff format --check . && alembic check`
* Przy zmianach w TS/React uruchom: `pnpm -r typecheck && pnpm -r lint && pnpm -r test`



## Komendy

Środowisko lokalne (API `:8000`, Swagger `/docs`, tworzy też bazę `shoplist_test`):

```bash
docker compose up -d db            # sama baza Postgres
docker compose up --build          # pełny stack

```

Backend (`cd backend`, wymaga działającego Postgresa i `JWT_SECRET` ≥ 32 znaki):

```bash
alembic upgrade head && uvicorn app.main:app --reload
pytest -q                                   # wszystkie testy (baza shoplist_test)
pytest tests/test_items.py::test_name -q    # pojedynczy test
alembic revision --autogenerate -m "opis"   # sprawdź wygenerowany plik przed użyciem

```

Frontend i pakiety (z katalogu głównego):

```bash
pnpm --filter @shoplist/web dev                         # :5173
pnpm --filter @shoplist/web storybook                   # :6006
pnpm --filter @shoplist/core test -- -t "test name"     # pojedynczy test Jest (działa też dla web/mobile)
pnpm --filter mobile start                              # Expo (nazwa pakietu to `mobile`)
pnpm gen:api                                            # generuje packages/api-client/src/schema.d.ts

```

## Architektura i pułapki

### Backend (`backend/app`, FastAPI + async SQLAlchemy/asyncpg + Postgres)

* Routery w `routers/` (`auth`, `lists`, `items`, `photos`, `ws`). Sprawdzanie uprawnień przez `access.py` (brak dostępu zwraca `404`, nie `403`).
* Wzorzec mutacji: zapis → `session.commit()` → `manager.publish(list_id, event_type, data, actor_id)` (`realtime.py`). Koperta eventu: `{type, list_id, actor_id, ts, data}`.
* `ConnectionManager` trzyma pokoje WS i presence **w pamięci procesu** (tylko 1 instancja backendu).
* Zdjęcia są zapisywane **w bazie** (tabela `photos`, re-encode do JPEG ≤ 1280px bez EXIF) — hosting ma ulotny dysk.
* Rate limiting przez `slowapi` (`ratelimit.py`); testy wywołują `limiter.reset()` przed każdym testem.
* Testy (`tests/conftest.py`): fixture `client` odtwarza schemat przez `metadata.create_all` (bez migracji) z `NullPool`. Pomocniki `make_guest(client, name)` i `h(guest)` tworzą użytkownika i nagłówki auth.

### Współdzielone pakiety TS (używane jako źródło, bez kroku build)

* `packages/api-client`: generowane typy OpenAPI (`schema.d.ts` — nie edytuj ręcznie), klient WS `ListSocket` oraz czysty reducer `applyEvent`. **Zasada wersji:** przychodzący element z `version <=` obecnej jest ignorowany (filtruje własne echo).
* `packages/core`: hooki React (`useAuth`, `useLists`, `useJoinList`, `useList`) przez `ShoplistProvider`.
* `listStore.ts`: łączy snapshot REST + eventy WS + zmiany optymistyczne (`useSyncExternalStore`).
* `optimistic.ts`: zmiany optymistyczne **nie podbijają `version**` (nowe elementy mają `UNCONFIRMED_VERSION = 0`), dzięki czemu stan z serwera zawsze wygrywa. Operacje zwracają `Promise<boolean>` i nie rzucają wyjątków (przy błędzie robią rollback i ustawiają `error`).
* Logikę pisz jako czyste funkcje bez Reacta (`live.ts`, `categories.ts`), żeby była współdzielona i łatwa do testowania w Jest.



### Aplikacje

* `apps/web`: React 19 + Vite. `src/components` są czysto prezentacyjne (tylko propsy + `*.stories.tsx`), `src/screens` spinają je z hookami z `core`, `src/lib` zawiera router i obsługę błędów. Konfiguracja API z `/config.js` lub `VITE_API_URL`/`VITE_WS_URL`.
* `apps/mobile`: Expo SDK 58 (Android). Emulator łączy się z lokalnym backendem pod `10.0.2.2:8000`.
* **Wersja React jest przypięta na sztywno do `19.3.0**` w `pnpm.overrides` (wymóg Expo SDK 58). Nie zmieniaj jej w jednym pakiecie bez pozostałych — dwie kopie Reacta psują hooki.

## Deployment (tylko przy zmianach infrastruktury)

* Produkcja: **Render + Neon** (`render.yaml`, szczegóły w `deploy/RENDER.md`). Neon musi działać **bez** connection poolera (psuje prepared statements w `asyncpg`). Przy dodawaniu nowych źródeł zewnętrznych zaktualizuj nagłówki CSP w `render.yaml` oraz `deploy/caddy/Caddyfile`.
