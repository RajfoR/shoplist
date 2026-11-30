# Produkcja: Render + Neon (0 zł)

```
                 ┌──────────────────────── Render (Frankfurt) ────────────────────────┐
telefony ─https─►│ shoplist-rajfor.onrender.com            statyczny SPA z CDN       │
        ─https──►│ shoplist-rajfor-api.onrender.com        FastAPI w Dockerze        │──SSL──► Neon (Postgres,
        ─wss────►│   (REST + WebSocket)                    (backend/Dockerfile)      │         Frankfurt)
        ─https──►│ shoplist-rajfor-storybook.onrender.com  Storybook                 │
                 └────────────────────────────────────────────────────────────────────┘
```

- **Infrastruktura jako kod:** wszystkie trzy serwisy są opisane w `render.yaml` w repo.
  Render czyta ten plik (Blueprint) i sam je tworzy.
- **CD:** po merge'u do `main` GitHub Actions robi testy, lint i build obrazów. Gdy checki
  są zielone, Render sam buduje i wdraża (`autoDeployTrigger: checksPass`). `buildFilter`
  sprawia, że zmiana samego frontu nie przebudowuje backendu i odwrotnie.
- **HTTPS i `wss://`:** Render daje certyfikat dla `*.onrender.com`. Adresy są stałe,
  więc można je wpisać w APK (`eas.json`, profil `preview`).
- **Baza:** Neon (Postgres w chmurze, darmowy plan). Połączenie zawsze po SSL.
- **Zdjęcia w bazie** (tabela `photos`): darmowy Render ma ulotny dysk, pliki znikałyby
  przy każdym restarcie i uśpieniu.

## Ograniczenia darmowego planu (i co z nimi robimy)

| Ograniczenie | Co robimy |
|---|---|
| Backend usypia po 15 min bez ruchu, budzenie trwa ok. minuty | przed prezentacją otwieramy `/health` (rozgrzewka), w trakcie ruch go nie usypia |
| Baza Neon usypia po 5 min, budzi się w ułamek sekundy | nic: `pool_pre_ping` w SQLAlchemy odnawia zerwane połączenia |
| Jedna instancja backendu | i tak wymagana: pokoje WebSocket są w pamięci procesu (`realtime.py`) |
| Dysk kontenera ulotny | zdjęcia w bazie, nic nie zapisujemy na dysk |
| Proxy Rendera gubi ramkę close wysłaną przez serwer WS (klient widzi 1006 zamiast 4401/4404) | klient i tak dostaje 401/404 z REST, zanim otworzy WebSocket; 1006 kończy się zwykłym reconnectem. `smoke.py` sprawdza WS przez wiadomość `ready`, nie kod zamknięcia |

## 1. Neon: baza

1. neon.com → zaloguj się przez GitHub → **New project**: nazwa `shoplist`, Postgres 16,
   region **AWS Europe Central 1 (Frankfurt)**.
2. **Connect** → wybierz bazę `neondb` → **wyłącz „Connection pooling”** → skopiuj
   connection string (`postgresql://…@ep-….eu-central-1.aws.neon.tech/neondb?sslmode=require…`).

   Bez poolera, bo pooler Neona (PgBouncer w trybie transakcji) psuje „prepared statements”,
   z których korzysta sterownik asyncpg. Przy naszym ruchu bezpośrednie połączenie wystarcza.
3. Ten adres to **sekret** (jest w nim hasło). Nie wklejaj go do repo ani do czatu.
   Backend sam przerabia go na format asyncpg (`app/config.py`, `asyncpg_url`).

Tabele tworzy backend przy starcie (`alembic upgrade head` w `backend/Dockerfile`).

## 2. Render: Blueprint

`render.yaml` musi być już w `main`.

1. render.com → zaloguj się przez GitHub → **New → Blueprint**.
2. Połącz konto GitHub i wybierz repo. Render pokaże trzy serwisy z `render.yaml`.
3. Zapyta o **`DATABASE_URL`**: wklej connection string z Neona.
   `JWT_SECRET` Render wylosuje sam (`generateValue: true`).
4. **Apply**. Pierwszy build backendu i frontu trwa kilka minut.

**Jeśli adres ma losową końcówkę** (np. `shoplist-rajfor-api-x1y2.onrender.com`, bo nazwa
była zajęta): popraw adresy w `render.yaml` (`CORS_ORIGINS`, `VITE_API_URL`, `VITE_WS_URL`,
CSP) i w `apps/mobile/eas.json`, potem PR i merge.

## 3. Test

```bash
python3 deploy/smoke.py https://shoplist-rajfor-api.onrender.com \
  --web https://shoplist-rajfor.onrender.com \
  --storybook https://shoplist-rajfor-storybook.onrender.com/ \
  --attempts 30
```

Sprawdza: `/health`, WebSocket przez proxy Rendera (gość + lista → wiadomość `ready`,
potem lista jest usuwana), stronę z CSP,
fallback SPA dla `/join/...`, czy front wskazuje na właściwe API i czy działa Storybook.
`--attempts 30` daje czas na obudzenie uśpionego backendu.

Potem telefon **na LTE**: `https://shoplist-rajfor.onrender.com`, wejście jako gość,
dwa telefony na jednej liście, zdjęcie produktu.

## 4. APK na prezentację

```bash
cd apps/mobile
eas build --profile preview --platform android
```

Profil `preview` w `eas.json` ma adresy produkcyjne (`EXPO_PUBLIC_API_URL`,
`EXPO_PUBLIC_WEB_URL`). To zwykła aplikacja, bez Metro i dev clienta. Link z EAS
zamieniamy na kod QR na slajd.

## Dzień prezentacji

- 5 minut przed: otwórz `https://shoplist-rajfor-api.onrender.com/health` (rozgrzewka backendu)
  i `https://shoplist-rajfor.onrender.com`.
- Na slajdzie: QR do strony i QR do APK.

## Reset danych demo

Neon → **SQL Editor** → baza `neondb`:

```sql
-- Usuwa wszystkich użytkowników, a przez ON DELETE CASCADE ich listy, produkty i zdjęcia.
TRUNCATE users, lists CASCADE;
```

Tokeny w telefonach przestaną działać (użytkownik nie istnieje), więc aplikacja pokaże logowanie.

## Logi i diagnostyka

- Render → serwis → **Logs** (na żywo) i **Events** (historia deployów).
- Render → serwis → **Manual Deploy → Deploy latest commit**: ponowny deploy bez zmian w kodzie.
- Neon → **Monitoring**: zapytania, połączenia, czas uśpienia.
