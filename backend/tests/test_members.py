import asyncio

import httpx
import pytest
from starlette.websockets import WebSocketDisconnect

from app.main import app
from tests.conftest import h, make_guest


def test_owner_removes_member(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    res = client.delete(f"/lists/{list_id}/members/{bob['_id']}", headers=h(alice))
    assert res.status_code == 204

    # Dostęp = członkostwo: Bob od razu traci listę i jej produkty.
    assert client.get(f"/lists/{list_id}", headers=h(bob)).status_code == 404
    res = client.post(f"/lists/{list_id}/items", json={"name": "Mleko"}, headers=h(bob))
    assert res.status_code == 404
    members = client.get(f"/lists/{list_id}", headers=h(alice)).json()["members"]
    assert [m["id"] for m in members] == [alice["_id"]]


def test_only_owner_can_remove(client, alice, bob, shared_list):
    res = client.delete(f"/lists/{shared_list['id']}/members/{alice['_id']}", headers=h(bob))
    assert res.status_code == 403


def test_owner_cannot_remove_themselves(client, alice, shared_list):
    res = client.delete(f"/lists/{shared_list['id']}/members/{alice['_id']}", headers=h(alice))
    assert res.status_code == 400


def test_removing_non_member_is_404(client, alice, shared_list):
    carol = make_guest(client, "Carol")
    res = client.delete(f"/lists/{shared_list['id']}/members/{carol['_id']}", headers=h(alice))
    assert res.status_code == 404


def test_removed_member_is_disconnected(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    with (
        client.websocket_connect(f"/ws/lists/{list_id}") as alice_ws,
        client.websocket_connect(f"/ws/lists/{list_id}") as bob_ws,
    ):
        alice_ws.send_json({"type": "auth", "token": alice["_token"]})
        alice_ws.receive_json()  # ready
        bob_ws.send_json({"type": "auth", "token": bob["_token"]})
        bob_ws.receive_json()  # ready
        assert alice_ws.receive_json()["type"] == "presence.joined"

        client.delete(f"/lists/{list_id}/members/{bob['_id']}", headers=h(alice))

        # Bob dostaje informację o usunięciu, a potem serwer zamyka mu połączenie (4404).
        event = bob_ws.receive_json()
        assert event["type"] == "member.removed"
        assert event["data"] == {"user_id": bob["_id"]}
        with pytest.raises(WebSocketDisconnect) as exc:
            bob_ws.receive_json()
        assert exc.value.code == 4404

        # Alice widzi usunięcie i to, że Bob zniknął z osób online.
        assert alice_ws.receive_json()["type"] == "member.removed"
        assert alice_ws.receive_json()["type"] == "presence.left"


def test_concurrent_edits_get_distinct_versions(client, alice, bob, shared_list):
    """Blokada wiersza (FOR UPDATE): równoczesne zmiany idą po kolei, wersje się nie powtarzają."""
    item = client.post(
        f"/lists/{shared_list['id']}/items", json={"name": "Mleko"}, headers=h(alice)
    ).json()

    async def burst() -> list[int]:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
            responses = await asyncio.gather(
                *(
                    ac.patch(
                        f"/items/{item['id']}",
                        json={"quantity": str(n)},
                        headers=h(alice if n % 2 else bob),
                    )
                    for n in range(8)
                )
            )
        assert all(r.status_code == 200 for r in responses)
        return [r.json()["version"] for r in responses]

    versions = asyncio.run(burst())
    assert sorted(versions) == list(range(2, 10))
