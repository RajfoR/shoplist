from tests.conftest import h


def add(client, list_id, user, name, quantity=None, category="inne"):
    body = {"name": name, "category": category}
    if quantity:
        body["quantity"] = quantity
    res = client.post(f"/lists/{list_id}/items", json=body, headers=h(user))
    assert res.status_code == 201
    return res.json()


def test_history_counts_and_survives_deletion(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    milk = add(client, list_id, alice, "Mleko", "2 l", "nabial")
    client.delete(f"/items/{milk['id']}", headers=h(alice))
    add(
        client, list_id, bob, "mleko ", "1 l", "nabial"
    )  # ta sama nazwa: inna wielkość liter i spacja
    add(client, list_id, alice, "Chleb", category="pieczywo")

    res = client.get(f"/lists/{list_id}/suggestions", headers=h(bob))
    assert res.status_code == 200
    first, second = res.json()
    # Mleko dodane 2 razy (choć raz usunięte), z ostatnią ilością i nazwą.
    assert first == {
        "name_key": "mleko",
        "name": "mleko",
        "category": "nabial",
        "quantity": "1 l",
        "uses": 2,
    }
    assert second["name"] == "Chleb"


def test_suggestions_are_per_list_and_members_only(client, alice, bob, shared_list):
    other = client.post("/lists", json={"name": "Inna"}, headers=h(alice)).json()
    add(client, other["id"], alice, "Kawa", category="spizarnia")
    assert client.get(f"/lists/{shared_list['id']}/suggestions", headers=h(alice)).json() == []
    # Bob nie jest członkiem drugiej listy: 404, jak wszędzie.
    assert client.get(f"/lists/{other['id']}/suggestions", headers=h(bob)).status_code == 404


def test_correction_teaches_history(client, alice, shared_list):
    """Poprawka „Iphona” → „iPhone” (elektronika): stary wpis wskazuje na poprawioną nazwę."""
    list_id = shared_list["id"]
    item = add(client, list_id, alice, "Iphona", "2")
    res = client.patch(
        f"/items/{item['id']}", json={"name": "iPhone", "category": "elektronika"}, headers=h(alice)
    )
    assert res.status_code == 200
    by_key = {
        s["name_key"]: s
        for s in client.get(f"/lists/{list_id}/suggestions", headers=h(alice)).json()
    }
    assert by_key["iphona"]["name"] == "iPhone"
    assert by_key["iphona"]["category"] == "elektronika"
    assert by_key["iphone"]["category"] == "elektronika"


def test_new_categories_are_accepted(client, alice, shared_list):
    for category in ["zdrowie", "zwierzeta", "elektronika"]:
        add(client, shared_list["id"], alice, f"Produkt {category}", category=category)


def test_clear_suggestions(client, alice, bob, shared_list):
    list_id = shared_list["id"]
    add(client, list_id, alice, "Mleko", category="nabial")
    assert client.delete(f"/lists/{list_id}/suggestions", headers=h(bob)).status_code == 204
    assert client.get(f"/lists/{list_id}/suggestions", headers=h(alice)).json() == []
    # Produkty na liście zostają.
    assert len(client.get(f"/lists/{list_id}", headers=h(alice)).json()["items"]) == 1
