# Shoplist — współdzielone listy zakupów w czasie rzeczywistym

Użytkownicy tworzą listy, zapraszają innych linkiem, kodem albo kodem QR i razem dodają,
odhaczają, edytują i usuwają produkty. Zmiana jednej osoby pojawia się u pozostałych od razu,
bez odświeżania. Aplikacja działa w przeglądarce i jako aplikacja na Androida, a obie korzystają
z tego samego backendu.

| Co | Adres produkcyjny (Render + Neon) |
|---|---|
| Aplikacja webowa | https://shoplist-rajfor.onrender.com |
| API (Swagger pod `/docs`) | https://shoplist-rajfor-api.onrender.com |
| Storybook (katalog komponentów) | https://shoplist-rajfor-storybook.onrender.com |

> Darmowy hosting usypia backend po 15 minutach bez ruchu. Pierwsze wejście po przerwie trwa
> około minuty. Szczegóły w [`deploy/RENDER.md`](deploy/RENDER.md).

## Funkcje

- Rejestracja i logowanie (JWT), **tryb gościa** (samo imię, bez hasła).
- Listy zakupów, zaproszenia przez link i kod QR (`/join/:token`).
- Produkty: dodawanie, odhaczanie, edycja, usuwanie, ilość, kategorie, **zdjęcie produktu**
  (aparat lub galeria, przy dodawaniu i w edycji).
- **Synchronizacja na żywo przez WebSocket**, lista osób online, powiadomienia typu „Kasia dołączyła”.
- **Aktualizacje optymistyczne**: zmiana widoczna od razu, przy błędzie serwera następuje cofnięcie.
- **Skaner kodów kreskowych** w aplikacji na Androida (nazwa produktu z Open Food Facts).
- Tryb jasny i ciemny, stany ładowania (szkielety), pusty widok i błędu.

Czego świadomie nie ma: ról w liście (każdy członek ma takie same prawa), statystyk wydatków,
trwałej historii aktywności i trybu offline.

## Stack

| Warstwa | Technologia | Po co |
|---|---|---|
| Web | React 19, Vite, TypeScript, Storybook | interfejs w przeglądarce, katalog komponentów |
| Android | React Native (Expo SDK 58), TypeScript | aplikacja mobilna, aparat i skaner kodów |
| Wspólna logika | `@shoplist/core`, `@shoplist/api-client` | jeden zestaw hooków i store dla weba i Androida |
| Backend | Python 3.12, FastAPI, SQLAlchemy (async), Alembic, Pydantic | REST + WebSocket, walidacja, migracje |
| Baza | PostgreSQL 16 | użytkownicy, listy, produkty, zdjęcia |
| Bezpieczeństwo | JWT, Argon2id, slowapi, CORS, CSP | logowanie, hasła, limity zapytań |
| Testy | pytest (backend), Jest + Testing Library (web, mobile, core) | testy jednostkowe i integracyjne |
| Kontenery | Docker, Docker Compose | to samo środowisko lokalnie i na serwerze |
| CI/CD | GitHub Actions, Render (Blueprint) | lint, testy, build, automatyczny deploy |
| Hosting | Render (backend + front), Neon (baza) | publiczny HTTPS i `wss://` za 0 zł |

## Architektura

```
 Przeglądarka (React)          Android (React Native)
          \                           /
           \  REST (CRUD)  +  WebSocket (zmiany na żywo)
            \                       /
             v                     v
          Backend FastAPI  (routers · access · realtime · ratelimit)
                       |
                       v
                PostgreSQL  (users, lists, list_members, items, photos)
```

Przepływ jednej zmiany (np. odhaczenie produktu):

1. `ListStore` (`packages/core`) od razu zmienia stan lokalny, więc interfejs reaguje bez czekania.
2. Zmiana idzie do serwera przez REST, w osobnej kolejce dla każdego produktu.
3. Backend sprawdza token i członkostwo w liście (`access.py`), zapisuje do bazy
   i rozsyła zdarzenie WebSocketem do wszystkich w tym „pokoju” (`realtime.py`).
4. Pozostałe klienty nakładają zdarzenie na swój stan (`reducer.ts`). Gdy serwer odrzuci zmianę,
   klient cofa ją do stanu z serwera.

Pokoje WebSocket są trzymane w pamięci procesu, więc backend działa w **jednej instancji**.
Skalowanie na wiele instancji wymagałoby Redis pub/sub (opis w `backend/app/realtime.py`).

Kontrakt REST i protokół WebSocket: **[docs/CONTRACT.md](docs/CONTRACT.md)**.

## Struktura repozytorium

```
backend/           FastAPI: app/ (routers, modele, realtime), alembic/ (migracje), tests/
apps/web/          React + Vite + Storybook (komponenty w src/components, ekrany w src/screens)
apps/mobile/       Expo, Android (ekrany w src/screens, skaner i zdjęcia w src/components)
packages/core/     hooki React i ListStore (auth, listy, real-time, optimistic update)
packages/api-client/  typy z OpenAPI, klient WebSocket, reducer zdarzeń
deploy/            RENDER.md (produkcja), smoke.py (test wdrożenia), alternatywa VPS + Caddy
render.yaml        opis całej infrastruktury produkcyjnej (Render Blueprint)
.github/workflows/ ci.yml (lint, testy, build), deploy.yml (opcjonalny deploy na VPS)
```

## Uruchomienie od zera (lokalnie)

### Wymagania

- **Git**, **Docker** z Docker Compose, **Node.js 22** (pnpm 9.15 włącza się przez `corepack`).
- Do aplikacji na Androida: konto na [expo.dev](https://expo.dev) (darmowe) oraz telefon z Androidem
  albo emulator z Android Studio.
- Python 3.12 jest potrzebny tylko wtedy, gdy backend ma działać poza Dockerem.

### 1. Pobranie kodu i zależności

```bash
git clone https://github.com/RajfoR/shoplist.git
cd shoplist
corepack enable          # włącza pnpm w wersji z package.json
pnpm install
```

### 2. Backend i baza (Docker)

```bash
echo "JWT_SECRET=$(openssl rand -hex 32)" > .env   # sekret do podpisywania tokenów, plik poza repo
docker compose up --build -d
```

Compose uruchamia Postgresa i backend. Backend sam wykonuje migracje (`alembic upgrade head`)
przy starcie. Sprawdzenie:

```bash
curl http://localhost:8000/health        # {"status":"ok"}
```

Swagger z listą endpointów: http://localhost:8000/docs

### 3. Aplikacja webowa

```bash
pnpm --filter @shoplist/web dev          # http://localhost:5173
```

Bez dodatkowej konfiguracji web łączy się z `localhost:8000`. Inny backend ustawisz w
`apps/web/.env` (wzór: `apps/web/.env.example`). Wejdź na stronę, wybierz **tryb gościa**,
utwórz listę i dodaj produkt. Otwórz tę samą listę w drugim oknie (np. prywatnym) jako inny
gość i zobacz, jak zmiany pojawiają się na żywo.

### 4. Storybook

```bash
pnpm --filter @shoplist/web storybook    # http://localhost:6006
```

### 5. Aplikacja na Androida

Aplikacja zawiera natywne moduły (aparat, skaner, galeria), więc korzysta z **dev clienta**
zamiast Expo Go. Komendy `eas` uruchamiamy przez `npx`, bez instalacji globalnej.

**a) Konfiguracja adresu API**

```bash
cp apps/mobile/.env.example apps/mobile/.env
```

W `apps/mobile/.env` ustaw:

| Scenariusz | `EXPO_PUBLIC_API_URL` | `EXPO_PUBLIC_WEB_URL` |
|---|---|---|
| Najprościej: backend produkcyjny | `https://shoplist-rajfor-api.onrender.com` | `https://shoplist-rajfor.onrender.com` |
| Emulator Androida + lokalny backend | `http://10.0.2.2:8000` | `http://localhost:5173` |
| Telefon w tej samej sieci Wi-Fi + lokalny backend | `http://<IP komputera>:8000` | `http://<IP komputera>:5173` |

Adres w `EXPO_PUBLIC_*` trafia do kodu aplikacji, więc **nigdy nie wpisuj tam sekretów**.
`EXPO_PUBLIC_WEB_URL` służy do budowania linków zaproszeń. Na WSL2 telefon zwykle nie widzi
lokalnego backendu, więc użyj wtedy wariantu z backendem produkcyjnym.

**b) Build dev clienta (jednorazowo, około 15 minut)**

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli build --profile development --platform android
```

Zainstaluj pobrany plik `.apk` na telefonie (lub w emulatorze). Build trzeba powtórzyć dopiero
po dodaniu natywnej biblioteki.

**c) Uruchomienie aplikacji w trakcie pracy**

```bash
cd apps/mobile
npx expo start --dev-client --tunnel     # po zmianie .env dodaj -c (czyści cache)
```

Zeskanuj kod QR z terminala w zainstalowanym dev kliencie. `--tunnel` pozwala połączyć się
z telefonem spoza sieci lokalnej (Expo poprosi o doinstalowanie pakietu tunelu).

**d) Samodzielny plik APK (bez Metro, np. na prezentację)**

```bash
cd apps/mobile
npx eas-cli build --profile preview --platform android
```

Profil `preview` ma w `eas.json` wpisane adresy produkcyjne. Link z EAS można zamienić na kod QR.

### 6. Testy i kontrola jakości

Backend (potrzebuje działającej bazy z kroku 2 oraz bazy testowej `shoplist_test`, którą Compose
tworzy przy pierwszym starcie):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
pytest -q
ruff check . && ruff format --check .
alembic upgrade head && alembic check    # modele zgodne z migracjami
```

Web, Android i wspólne pakiety (z katalogu głównego):

```bash
pnpm -r typecheck && pnpm -r lint && pnpm -r test
pnpm --filter @shoplist/web build && pnpm --filter @shoplist/web build-storybook
```

To samo robi CI na każdym pull requeście (`.github/workflows/ci.yml`).

## Praca nad kodem

- **Zmiana API:** najpierw zaktualizuj `docs/CONTRACT.md`, potem uruchom backend i wykonaj
  `pnpm gen:api` (odświeża typy w `packages/api-client/src/schema.d.ts`).
- **Zmiana modeli bazy:** `alembic revision --autogenerate -m "opis"`, przejrzyj wygenerowany plik,
  potem `alembic upgrade head`. CI sprawdza `alembic check`, więc model bez migracji wywali pipeline.
- **React jest przypięty do 19.3.0** w `package.json` (`pnpm.overrides`), bo tego wymaga Expo SDK 58.
  Dwie kopie Reacta w monorepo kończą się błędem „Invalid hook call”.
- **Wspólna logika:** `@shoplist/core` udostępnia hooki (`useAuth`, `useLists`, `useList`,
  `useJoinList`). Operacje są optymistyczne, zwracają `Promise<boolean>` i nie rzucają wyjątków,
  a błąd trafia do `error` (toast) i jest czyszczony przez `clearError()`.

## Produkcja i CI/CD

Produkcja działa na **Render + Neon** (0 zł), opisana w [`render.yaml`](render.yaml).
Po merge do `main` GitHub Actions uruchamia testy i build, a gdy są zielone, Render sam wdraża
nową wersję. Instrukcja krok po kroku (Neon, Blueprint, test wdrożenia, APK, reset danych demo):
**[deploy/RENDER.md](deploy/RENDER.md)**.

Test wdrożonej aplikacji:

```bash
python3 deploy/smoke.py https://shoplist-rajfor-api.onrender.com \
  --web https://shoplist-rajfor.onrender.com --attempts 30
```

Alternatywa na własnym VPS (Caddy + obrazy w GHCR) jest w [`deploy/README.md`](deploy/README.md).
Job `deploy` w CI uruchamia się tylko po ustawieniu zmiennej repozytorium `DEPLOY_ENABLED=true`.

## Bezpieczeństwo

- Hasła hashowane Argon2id, nigdy zapisywane jawnie.
- Token JWT z czasem wygaśnięcia, sekrety wyłącznie w zmiennych środowiskowych.
- Uprawnienia sprawdzane na backendzie przy każdej operacji. Brak dostępu do cudzej listy
  zwraca `404`, żeby nie ujawniać, że lista istnieje.
- Ograniczanie liczby zapytań (slowapi) na gościu, rejestracji, logowaniu, dodawaniu produktów
  i zdjęć.
- Walidacja wejścia (Pydantic), limity długości, nagłówek CSP na froncie, CORS tylko dla adresu frontu.
- Zdjęcia są zmniejszane i pozbawiane danych EXIF (w tym lokalizacji GPS).
- Kontener backendu działa bez uprawnień roota (obraz weba oparty o Caddy tego jeszcze nie ma).

## Rozwiązywanie problemów

| Objaw | Przyczyna i rozwiązanie |
|---|---|
| `docker compose up` kończy się błędem o `JWT_SECRET` | Brak pliku `.env`. Wykonaj `echo "JWT_SECRET=$(openssl rand -hex 32)" > .env`. |
| Testy backendu nie łączą się z bazą | Uruchom `docker compose up -d db` i poczekaj na start. Baza `shoplist_test` powstaje tylko przy pierwszym starcie pustego wolumenu (`docker compose down -v` odtwarza ją). |
| Aplikacja mobilna: „Brak EXPO_PUBLIC_API_URL” | Utwórz `apps/mobile/.env` i uruchom `npx expo start -c`. |
| Telefon nie widzi lokalnego backendu | Inna sieć, firewall albo WSL2. Użyj backendu produkcyjnego lub adresu IP komputera w tej samej sieci. |
| Pierwsze wejście na produkcję trwa około minuty | Backend na darmowym Renderze był uśpiony. Otwórz `/health` przed prezentacją. |
| „Invalid hook call” | W monorepo są dwie kopie Reacta. Uruchom `pnpm install` i nie zmieniaj `pnpm.overrides`. |
