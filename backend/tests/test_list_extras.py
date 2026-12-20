from tests.conftest import h, make_guest


def test_lists_have_counters(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    for name in ["Mleko", "Chleb", "Masło"]:
        client.post(f"/lists/{list_id}/items", json={"name": name}, headers=h(alice))
    item = client.get(f"/lists/{list_id}", headers=h(alice)).json()["items"][0]
    client.patch(f"/items/{item['id']}", json={"checked": True}, headers=h(bob))

    [summary] = client.get("/lists", headers=h(alice)).json()
    assert summary["item_count"] == 3
    assert summary["checked_count"] == 1
    assert summary["member_count"] == 2


def test_owner_resets_invite_link(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    old = shared_list["share_token"]
    res = client.post(f"/lists/{list_id}/share-token", headers=h(alice))
    assert res.status_code == 200
    new = res.json()["share_token"]
    assert new != old

    carol = make_guest(client, "Carol")
    # Stary link już nie działa, nowy tak. Bob (już członek) zostaje na liście.
    assert (
        client.post("/lists/join", json={"share_token": old}, headers=h(carol)).status_code == 404
    )
    assert (
        client.post("/lists/join", json={"share_token": new}, headers=h(carol)).status_code == 200
    )
    assert client.get(f"/lists/{list_id}", headers=h(bob)).status_code == 200


def test_only_owner_resets_invite_link(client, alice, bob, shared_list):
    res = client.post(f"/lists/{shared_list['id']}/share-token", headers=h(bob))
    assert res.status_code == 403


def test_reset_is_broadcast(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    with client.websocket_connect(f"/ws/lists/{list_id}") as ws:
        ws.send_json({"type": "auth", "token": bob["_token"]})
        ws.receive_json()  # ready
        new = client.post(f"/lists/{list_id}/share-token", headers=h(alice)).json()["share_token"]
        event = ws.receive_json()
        assert event["type"] == "list.share_token"
        assert event["data"] == {"share_token": new}
