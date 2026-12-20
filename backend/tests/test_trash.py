from datetime import timedelta

from tests.conftest import h, make_guest


def new_item(client, list_id, user, name="Mleko"):
    return client.post(f"/lists/{list_id}/items", json={"name": name}, headers=h(user)).json()


def test_delete_hides_immediately_and_restore_brings_back(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    item = new_item(client, list_id, alice)
    with client.websocket_connect(f"/ws/lists/{list_id}") as ws:
        ws.send_json({"type": "auth", "token": bob["_token"]})
        ws.receive_json()  # ready

        assert client.delete(f"/items/{item['id']}", headers=h(alice)).status_code == 204
        # Bob widzi usunięcie od razu, a lista i licznik już go nie mają.
        assert ws.receive_json()["type"] == "item.deleted"
        assert client.get(f"/lists/{list_id}", headers=h(bob)).json()["items"] == []
        assert client.get("/lists", headers=h(bob)).json()[0]["item_count"] == 0
        # Produktu w koszu nie da się zmieniać.
        res = client.patch(f"/items/{item['id']}", json={"checked": True}, headers=h(bob))
        assert res.status_code == 404

        res = client.post(f"/items/{item['id']}/restore", headers=h(alice))
        assert res.status_code == 200
        restored = res.json()
        assert restored["name"] == "Mleko"
        assert restored["version"] > item["version"]
        event = ws.receive_json()
        assert event["type"] == "item.restored"
        assert event["data"]["id"] == item["id"]
    assert len(client.get(f"/lists/{list_id}", headers=h(bob)).json()["items"]) == 1


def test_restore_only_from_trash_and_for_members(client, alice, shared_list):
    list_id = shared_list["id"]
    item = new_item(client, list_id, alice)
    # Nieusunięty produkt: nie ma czego przywracać.
    assert client.post(f"/items/{item['id']}/restore", headers=h(alice)).status_code == 404
    client.delete(f"/items/{item['id']}", headers=h(alice))
    outsider = make_guest(client, "Obcy")
    assert client.post(f"/items/{item['id']}/restore", headers=h(outsider)).status_code == 404


def test_too_late_to_restore(client, alice, shared_list, monkeypatch):
    item = new_item(client, shared_list["id"], alice)
    client.delete(f"/items/{item['id']}", headers=h(alice))
    monkeypatch.setattr("app.routers.items.TRASH_TTL", timedelta(0))
    assert client.post(f"/items/{item['id']}/restore", headers=h(alice)).status_code == 410
