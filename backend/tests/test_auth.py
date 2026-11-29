from tests.conftest import h


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


def test_guest_login_and_me(client, alice):
    res = client.get("/me", headers=h(alice))
    assert res.status_code == 200
    assert res.json()["display_name"] == "Alice"
    assert res.json()["is_guest"] is True


def test_missing_token_is_401(client):
    assert client.get("/me").status_code == 401


def test_garbage_token_is_401(client):
    assert client.get("/me", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_display_name_validation(client):
    assert client.post("/auth/guest", json={"display_name": ""}).status_code == 422
    assert client.post("/auth/guest", json={"display_name": "x" * 41}).status_code == 422


def register(client, username="rafal", password="tajne-haslo-123", name="Rafał"):
    return client.post(
        "/auth/register",
        json={"username": username, "password": password, "display_name": name},
    )


def test_register_and_login(client):
    res = register(client, username="Rafal")
    assert res.status_code == 201
    body = res.json()
    assert body["user"]["is_guest"] is False
    assert body["user"]["username"] == "rafal"  # zapis małymi literami

    # Logowanie działa bez względu na wielkość liter w loginie.
    res = client.post("/auth/login", json={"username": "RAFAL", "password": "tajne-haslo-123"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    me = client.get("/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["display_name"] == "Rafał"
    assert me["username"] == "rafal"


def test_password_is_stored_as_argon2_hash(client):
    import asyncio

    from sqlalchemy import select

    from app.db import get_sessionmaker
    from app.main import app
    from app.models import User

    register(client)

    async def stored_hash() -> str:
        sessionmaker = app.dependency_overrides[get_sessionmaker]()
        async with sessionmaker() as session:
            user = await session.scalar(select(User).where(User.username == "rafal"))
            return user.password_hash

    password_hash = asyncio.run(stored_hash())
    assert password_hash.startswith("$argon2id$")
    assert "tajne-haslo-123" not in password_hash


def test_wrong_password_and_unknown_user_look_the_same(client):
    register(client)
    wrong = client.post("/auth/login", json={"username": "rafal", "password": "zle-haslo-000"})
    unknown = client.post("/auth/login", json={"username": "nikt", "password": "zle-haslo-000"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()  # ten sam komunikat: nie zdradzamy, kto ma konto


def test_username_must_be_unique_case_insensitive(client):
    assert register(client, username="rafal").status_code == 201
    res = register(client, username="RAFAL")
    assert res.status_code == 409
    assert "zajęta" in res.json()["detail"]


def test_register_validation(client):
    assert register(client, password="krotkie").status_code == 422  # < 8 znaków
    assert register(client, password="x" * 129).status_code == 422
    assert register(client, username="ab").status_code == 422  # < 3 znaki
    assert register(client, username="rafał").status_code == 422  # tylko ASCII
    assert register(client, username="a b").status_code == 422
    assert register(client, username="-.ac").status_code == 422  # musi zaczynać się literą/cyfrą
    assert register(client, username="ania.").status_code == 422  # i tak samo kończyć
    assert register(client, username="jan.kowalski").status_code == 201  # kropka w środku OK


def test_guest_upgrade_keeps_lists(client, alice):
    lst = client.post("/lists", json={"name": "Moja"}, headers=h(alice)).json()

    res = client.post(
        "/auth/upgrade", json={"username": "alice", "password": "haslo-alice-1"}, headers=h(alice)
    )
    assert res.status_code == 200
    assert res.json()["user"]["id"] == alice["_id"]  # ten sam użytkownik
    assert res.json()["user"]["is_guest"] is False

    # Logowanie hasłem (np. na innym telefonie) daje dostęp do tych samych list.
    login = client.post("/auth/login", json={"username": "alice", "password": "haslo-alice-1"})
    token = login.json()["access_token"]
    lists = client.get("/lists", headers={"Authorization": f"Bearer {token}"}).json()
    assert [x["id"] for x in lists] == [lst["id"]]

    # Drugi raz się nie da: konto ma już login.
    again = client.post(
        "/auth/upgrade", json={"username": "alice2", "password": "haslo-alice-2"}, headers=h(alice)
    )
    assert again.status_code == 409


def test_upgrade_to_taken_username_is_409(client, alice):
    register(client, username="zajety")
    res = client.post(
        "/auth/upgrade", json={"username": "Zajety", "password": "haslo-12345"}, headers=h(alice)
    )
    assert res.status_code == 409


def test_members_do_not_see_usernames(client, alice):
    owner = register(client, username="wlasciciel").json()
    headers = {"Authorization": f"Bearer {owner['access_token']}"}
    lst = client.post("/lists", json={"name": "L"}, headers=headers).json()
    client.post("/lists/join", json={"share_token": lst["share_token"]}, headers=h(alice))

    detail = client.get(f"/lists/{lst['id']}", headers=h(alice)).json()
    assert all("username" not in m for m in detail["members"])
