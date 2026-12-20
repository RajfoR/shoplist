## WebSocket

`ws(s)://<host>/ws/lists/{list_id}`

### Handshake

Token **nie** idzie w URL-u, bo URL-e lądują w logach proxy i historii.
Zamiast tego pierwsza wiadomość po połączeniu musi być autoryzacją:

```
client → {"type": "auth", "token": "<jwt>"}
server → {"type": "ready", "list_id": "...", "user_id": "...", "online": [User, ...]}
```

`online` to osoby, które mają teraz otwartą tę listę (każda raz, także ty).
Dalsze zmiany przychodzą jako `presence.joined` / `presence.left`.

Brak `auth` w ciągu 5 s albo zły token → zamknięcie z kodem **4401**.
Użytkownik nie jest członkiem listy → **4404**.

### Keepalive

```
client → {"type": "ping"}
server → {"type": "pong"}
```

Klient wysyła ping co ~25 s, bo reverse proxy zabija bezczynne połączenia.
Serwer zamyka połączenie kodem **4408**, gdy przez 90 s nie dostanie żadnej
wiadomości (martwe połączenie, np. telefon stracił zasięg). Klient robi reconnect.

### Eventy (server → client)

Wspólna koperta:

```json
{
  "type": "item.updated",
  "list_id": "uuid",
  "actor_id": "uuid",
  "ts": "2026-11-08T12:00:00Z",
  "data": { }
}
```

| `type` | `data` |
|---|---|
| `item.created` | `Item` |
| `item.updated` | `Item` |
| `item.deleted` | `{id}` |
| `list.updated` | `List` |
| `list.deleted` | `{id}` — klient wychodzi z ekranu listy |
| `member.joined` | `User` — nowa osoba na liście (dołączyła kodem) |
| `member.removed` | `{user_id}` — właściciel odebrał tej osobie dostęp; jej połączenie serwer zamyka kodem 4404 |
| `presence.joined` | `User` — ktoś otworzył listę (pierwsze połączenie tej osoby) |
| `presence.left` | `User` — ktoś zamknął listę (ostatnie połączenie tej osoby) |
| `items.cleared` | `{ids: [...]}` — „Wyczyść kupione”: te produkty zostały usunięte |

`member.*` dotyczy członkostwa (zapisane w bazie), `presence.*` tego, kto jest
teraz online (tylko w pamięci serwera). Osoba z telefonem i laptopem naraz
jest online raz: `presence.left` przychodzi dopiero po zamknięciu obu.

Zasada dla klienta: eventy, których nie zna, ignoruje (pozwala to dodawać nowe
typy bez łamania starszych buildów APK).

## Kody zamknięcia WS

| Kod | Znaczenie | Reakcja klienta |
|---|---|---|
| 1000 | normalne zamknięcie | nic |
| 4401 | brak/zły token | wyloguj, nie reconnectuj |
| 4404 | brak dostępu do listy | wróć do listy list, nie reconnectuj |
| 4408 | brak wiadomości przez 90 s | reconnect (jak „inne”) |
| inne | sieć, restart serwera | reconnect z backoffem (1 s, 2 s, 4 s… max 30 s) |
## Kategorie produktów

Każdy produkt ma pole `category` (zawsze ustawione). Dozwolone wartości:

| `category` | Nazwa w aplikacji |
|---|---|
| `owoce_warzywa` | Owoce i warzywa |
| `pieczywo` | Pieczywo |
| `nabial` | Nabiał i jajka |
| `mieso_ryby` | Mięso i ryby |
| `spizarnia` | Spiżarnia (makarony, kasze, przyprawy, konserwy) |
| `mrozonki` | Mrożonki |
| `napoje` | Napoje |
| `slodycze` | Słodycze i przekąski |
| `chemia` | Chemia i dom |
| `inne` | Inne (domyślna) |

- `POST /lists/{id}/items`: `category` opcjonalne, brak → `inne`.
- `PATCH /items/{id}`: `category` pominięte lub `null` → bez zmian.
- Nieznana wartość → **422**. Baza ma też własny `CHECK`, więc nie da się jej
  wpisać z pominięciem API.

Identyfikatory są stałe i techniczne. Polskie nazwy i kolejność (jak alejki w sklepie)
są w kliencie, w `@shoplist/core`. Starszy klient, który nie zna pola `category`,
dalej działa: nie wysyła go (serwer wstawia `inne`) i ignoruje je w odpowiedziach.

## Konta i logowanie

Dwa sposoby wejścia, oba kończą się tym samym `TokenOut` (JWT ważny 30 dni):

| Endpoint | Body | Wynik |
|---|---|---|
| `POST /auth/guest` | `{display_name}` | 201, gość bez hasła (tryb na prezentację) |
| `POST /auth/register` | `{username, password, display_name}` | 201 albo **409** (login zajęty) |
| `POST /auth/login` | `{username, password}` | 200 albo **401** |
| `POST /auth/upgrade` | `{username, password}` + token gościa | 200: gość dostaje login i hasło, **zachowuje listy**; 409, gdy login zajęty albo konto już ma hasło |

- Login: 3–32 znaki `[A-Za-z0-9_.-]`, wielkość liter bez znaczenia (zapis małymi).
- Hasło: 8–128 znaków, w bazie tylko hash **Argon2id**.
- Zły login i złe hasło dają ten sam komunikat 401 i podobny czas odpowiedzi,
  żeby nie dało się sprawdzić, kto ma konto.
- `username` widzi tylko jego właściciel (`/me`, `TokenOut.user`). Członkowie listy
  i osoby online dostają `User` bez loginu.

## Limity żądań (rate limiting)

| Endpoint | Limit | Klucz |
|---|---|---|
| `POST /auth/guest` | 60 / min | adres IP |
| `POST /auth/login` | 10 / min | adres IP |
| `POST /auth/register`, `POST /auth/upgrade` | 10 / min | adres IP |
| `POST /lists/{id}/items` | 60 / min | użytkownik (z tokenu) |

Po przekroczeniu: **429** `{"detail": "Za dużo prób…"}` i nagłówek `Retry-After: 60`.
Za reverse proxy adres IP bierzemy z `X-Forwarded-For` (uvicorn `--proxy-headers`),
inaczej wszyscy mieliby IP Caddy'ego. Na prezentacji cała sala za NAT-em to jedno IP,
dlatego wejście gościa ma wyższy limit, a dodawanie produktów liczy się per osoba.

## Zdjęcia produktów

| Endpoint | Co robi |
|---|---|
| `PUT /items/{id}/photo` | multipart, pole `file`; zapisuje zdjęcie i rozsyła `item.updated` |
| `DELETE /items/{id}/photo` | usuwa zdjęcie i rozsyła `item.updated` |
| `GET /photos/{photo}` | plik JPEG (bez logowania, adres nie do zgadnięcia) |

- `Item.photo`: klucz zdjęcia albo `null`. Adres obrazka: `{API_URL}/photos/{photo}`.
- Zdjęcia są w bazie (tabela `photos`, `ON DELETE CASCADE` od produktu), nie na dysku serwera:
  hosting z ulotnym dyskiem (Render free) gubiłby pliki przy restarcie.
- Serwer przyjmuje JPEG, PNG, WebP i inne formaty obsługiwane przez Pillow, do 10 MB.
  Zawsze zapisuje od nowa jako JPEG, dłuższy bok max 1280 px, **bez EXIF** (w tym bez GPS).
- Nie obrazek → **422**, za duży plik → **413**, limit 20 wysłań na minutę na osobę.

## Wyczyść kupione

`POST /lists/{id}/clear-checked` → `{deleted: [id, ...]}`. Usuwa wszystkie odhaczone
produkty jednym zapytaniem (razem ze zdjęciami) i rozsyła **jeden** event `items.cleared`.

## Odbieranie dostępu

`DELETE /lists/{list_id}/members/{user_id}` → `204`. Tylko właściciel (`403` dla innych),
właściciel nie może usunąć siebie (`400`), osoba spoza listy → `404`.
Po usunięciu serwer wysyła `member.removed` do wszystkich, potem zamyka połączenia tej osoby
(4404) i ogłasza `presence.left`. Jej kolejne zapytania o listę dostają `404`.
Osoba z linkiem zaproszenia może dołączyć ponownie (link działa dla każdego, kto go ma).

## Równoczesne zmiany produktu

`PATCH /items/{id}`, `DELETE /items/{id}` i zdjęcia blokują wiersz produktu (`SELECT … FOR UPDATE`)
do końca transakcji, więc `version` rośnie o 1 przy każdej zmianie i nigdy się nie powtarza.
Przy tym samym polu wygrywa ostatni zapis; pola pominięte w PATCH zostają bez zmian.

## Liczniki na liście list

`GET /lists` zwraca `ListSummary`: pola `ListOut` oraz `item_count`, `checked_count`, `member_count`
(liczone w bazie jednym zapytaniem).

## Nowy link zaproszenia

`POST /lists/{list_id}/share-token` → `{share_token}`. Tylko właściciel (`403` dla innych).
Stary link i kod QR od razu przestają działać (`/lists/join` → `404`), członkowie zostają.
Serwer wysyła `list.share_token` z `{share_token}`, żeby u wszystkich arkusz „Zaproś” pokazywał nowy link.


## Historia i podpowiedzi

Każde `POST /lists/{id}/items` zapisuje produkt w `item_history` (UPSERT po `lower(trim(name))`:
`uses + 1`, nazwa, kategoria i ilość z ostatniego dodania). Usuwanie i „Wyczyść kupione” historii nie ruszają.
`GET /lists/{id}/suggestions` → `SuggestionOut[]` (`name`, `category`, `quantity`, `uses`), najwyżej 40,
posortowane po `uses` malejąco, potem po świeżości. Tylko członkowie (inni: `404`).
Rozbiór tekstu („2 kg pomidorów” → nazwa, ilość, kategoria) robi klient (`@shoplist/core`, `smartAdd.ts`).

## Kategorie (od migracji c3d9e1f47a20)

`owoce_warzywa`, `pieczywo`, `nabial`, `mieso_ryby`, `spizarnia`, `mrozonki`, `napoje`, `slodycze`,
`chemia`, `zdrowie`, `zwierzeta`, `elektronika`, `inne`. Baza pilnuje listy (`ck_items_category`).

## Uczenie się na poprawkach

`PATCH /items/{id}` ze zmianą `name` lub `category` aktualizuje historię: wpis starej nazwy
wskazuje na nową nazwę i kategorię, nowa nazwa też trafia do historii. `SuggestionOut` ma `name_key`,
po którym klient rozpoznaje stare (np. odmienione) formy.

## Czyszczenie podpowiedzi

`DELETE /lists/{id}/suggestions` → `204`, dowolny członek. Usuwa historię listy; produkty zostają.
Dokładanie do istniejącego produktu („piwo” przy „Piwa 8”) to zwykły `PATCH /items/{id}` z nową
`quantity`, liczony po stronie klienta (`mergeQuantity` w `@shoplist/core`).

## Kosz i „Cofnij”

`DELETE /items/{id}` nie kasuje wiersza, tylko ustawia `deleted_at` (produkt znika ze wszystkich
odpowiedzi i liczników, serwer wysyła `item.deleted`). `POST /items/{id}/restore` → `ItemOut`
w ciągu 10 minut (`TRASH_TTL`), później `410`. Serwer wysyła `item.restored` z całym produktem,
a klient zdejmuje „nagrobek” tego id. Starsze wpisy kosza (i ich zdjęcia) znikają przy kolejnym
usunięciu na tej liście.
