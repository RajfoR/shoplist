import asyncio
import io
from datetime import timedelta

from PIL import Image
from sqlalchemy import select
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from app.config import settings
from app.models import Photo
from tests.conftest import h, make_guest


def image_bytes(fmt="PNG", size=(2000, 1500), exif=None) -> bytes:
    buf = io.BytesIO()
    image = Image.new("RGB", size, (200, 40, 40))
    if exif is not None:
        image.save(buf, fmt, exif=exif)
    else:
        image.save(buf, fmt)
    return buf.getvalue()


def upload(client, item_id, data, user, filename="foto.png"):
    files = {"file": (filename, data, "application/octet-stream")}
    return client.put(f"/items/{item_id}/photo", files=files, headers=h(user))


def new_item(client, list_id, user, name="Jogurt"):
    return client.post(f"/lists/{list_id}/items", json={"name": name}, headers=h(user)).json()


def stored_photos() -> list[str]:
    """Klucze zdjęć, które są w bazie (sprawdzamy, czy nic nie zostaje osierocone)."""

    async def keys() -> list[str]:
        engine = create_async_engine(settings.database_url, poolclass=NullPool)
        async with engine.connect() as conn:
            result = (await conn.scalars(select(Photo.key))).all()
        await engine.dispose()
        return list(result)

    return asyncio.run(keys())


def test_upload_resizes_and_everyone_gets_update(client, alice, bob, shared_list):
    item = new_item(client, shared_list["id"], alice)
    with client.websocket_connect(f"/ws/lists/{shared_list['id']}") as ws:
        ws.send_json({"type": "auth", "token": bob["_token"]})
        ws.receive_json()  # ready

        res = upload(client, item["id"], image_bytes(), alice)
        assert res.status_code == 200
        key = res.json()["photo"]
        assert key.endswith(".jpg")
        assert res.json()["version"] == 2

        event = ws.receive_json()
        assert event["type"] == "item.updated"
        assert event["data"]["photo"] == key

    photo = client.get(f"/photos/{key}")
    assert photo.status_code == 200
    assert photo.headers["content-type"] == "image/jpeg"
    assert "immutable" in photo.headers["cache-control"]
    image = Image.open(io.BytesIO(photo.content))
    assert image.format == "JPEG"
    assert max(image.size) == 1280  # zmniejszone z 2000 px, proporcje zachowane
    assert image.size == (1280, 960)


def test_gps_and_other_exif_are_removed(client, alice, shared_list):
    exif = Image.Exif()
    exif[0x8825] = {2: (52.0, 13.0, 0.0), 1: "N"}  # GPSInfo: szerokość geograficzna
    exif[0x010F] = "Aparat Rafała"  # Make: producent aparatu
    item = new_item(client, shared_list["id"], alice)
    res = upload(client, item["id"], image_bytes("JPEG", exif=exif), alice, "foto.jpg")
    key = res.json()["photo"]

    saved = Image.open(io.BytesIO(client.get(f"/photos/{key}").content))
    assert dict(saved.getexif()) == {}


def test_not_an_image_is_rejected(client, alice, shared_list):
    item = new_item(client, shared_list["id"], alice)
    # Rozszerzenie .jpg nic nie daje: liczy się zawartość pliku.
    res = upload(client, item["id"], b"<script>alert(1)</script>", alice, "zlosliwy.jpg")
    assert res.status_code == 422
    assert stored_photos() == []


def test_too_large_file_is_rejected(client, alice, shared_list):
    item = new_item(client, shared_list["id"], alice)
    res = upload(client, item["id"], b"\0" * (10 * 1024 * 1024 + 1), alice)
    assert res.status_code == 413


def test_outsider_cannot_upload(client, alice, shared_list):
    eve = make_guest(client, "Eve")
    item = new_item(client, shared_list["id"], alice)
    assert upload(client, item["id"], image_bytes(), eve).status_code == 404


def test_replacing_and_removing_photo_cleans_up(client, alice, shared_list):
    item = new_item(client, shared_list["id"], alice)
    first = upload(client, item["id"], image_bytes(), alice).json()["photo"]
    second = upload(client, item["id"], image_bytes(), alice).json()["photo"]
    assert first != second
    assert stored_photos() == [second]  # stare zdjęcie usunięte

    res = client.delete(f"/items/{item['id']}/photo", headers=h(alice))
    assert res.json()["photo"] is None
    assert stored_photos() == []


def test_deleted_item_keeps_photo_until_trash_expires(client, alice, shared_list, monkeypatch):
    item = new_item(client, shared_list["id"], alice)
    upload(client, item["id"], image_bytes(), alice)
    client.delete(f"/items/{item['id']}", headers=h(alice))
    # W koszu: zdjęcie czeka na ewentualne „Cofnij”.
    assert len(stored_photos()) == 1
    # Po czasie kosz się czyści (przy następnym usunięciu na tej liście) razem ze zdjęciem.
    monkeypatch.setattr("app.routers.items.TRASH_TTL", timedelta(0))
    other = new_item(client, shared_list["id"], alice, "Inny")
    client.delete(f"/items/{other['id']}", headers=h(alice))
    assert stored_photos() == []


def test_deleting_list_deletes_photos(client, alice, shared_list):
    item = new_item(client, shared_list["id"], alice)
    upload(client, item["id"], image_bytes(), alice)
    assert len(stored_photos()) == 1
    client.delete(f"/lists/{shared_list['id']}", headers=h(alice))
    assert stored_photos() == []  # lista → produkty → zdjęcia (ON DELETE CASCADE)


def test_bad_photo_keys_are_404(client):
    for key in ["../../etc/passwd", "abc.jpg", "0" * 32 + ".png", "0" * 32 + ".jpg"]:
        assert client.get(f"/photos/{key}").status_code == 404


def test_clear_checked_removes_only_checked_and_notifies(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    milk = new_item(client, list_id, alice, "Mleko")
    bread = new_item(client, list_id, alice, "Chleb")
    eggs = new_item(client, list_id, alice, "Jajka")
    upload(client, eggs["id"], image_bytes(), alice)
    for item in (milk, eggs):
        client.patch(f"/items/{item['id']}", json={"checked": True}, headers=h(alice))

    with client.websocket_connect(f"/ws/lists/{list_id}") as ws:
        ws.send_json({"type": "auth", "token": alice["_token"]})
        ws.receive_json()  # ready

        res = client.post(f"/lists/{list_id}/clear-checked", headers=h(bob))
        assert res.status_code == 200
        assert sorted(res.json()["deleted"]) == sorted([milk["id"], eggs["id"]])

        event = ws.receive_json()
        assert event["type"] == "items.cleared"
        assert event["actor_id"] == bob["_id"]
        assert sorted(event["data"]["ids"]) == sorted([milk["id"], eggs["id"]])

    detail = client.get(f"/lists/{list_id}", headers=h(alice)).json()
    assert [i["name"] for i in detail["items"]] == ["Chleb"]
    assert bread["id"] == detail["items"][0]["id"]
    assert stored_photos() == []  # zdjęcie usuniętych jajek też zniknęło


def test_clear_checked_with_nothing_checked(client, alice, shared_list):
    new_item(client, shared_list["id"], alice)
    res = client.post(f"/lists/{shared_list['id']}/clear-checked", headers=h(alice))
    assert res.json() == {"deleted": []}


def test_outsider_cannot_clear(client, shared_list):
    eve = make_guest(client, "Eve")
    res = client.post(f"/lists/{shared_list['id']}/clear-checked", headers=h(eve))
    assert res.status_code == 404


def test_decompression_bomb_is_rejected(client, alice, shared_list):
    """Mały plik, gigantyczny obraz: odrzucony, zanim Pillow go zdekoduje do pamięci."""
    item = new_item(client, shared_list["id"], alice)
    buf = io.BytesIO()
    Image.new("1", (8000, 8000)).save(buf, "PNG")  # 64 Mpx > limit 50 Mpx, plik ~ kilka kB
    assert len(buf.getvalue()) < 100_000
    res = upload(client, item["id"], buf.getvalue(), alice)
    assert res.status_code == 422
    assert stored_photos() == []
