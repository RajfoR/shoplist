from tests.conftest import h, make_guest


def test_login_is_rate_limited(client):
    body = {"username": "nikt", "password": "zle-haslo-1"}
    codes = [client.post("/auth/login", json=body).status_code for _ in range(11)]
    assert codes[:10] == [401] * 10  # 10 prób na minutę przechodzi (złe hasło)
    assert codes[10] == 429  # jedenasta odrzucona, zanim w ogóle sprawdzimy hasło

    res = client.post("/auth/login", json=body)
    assert res.json() == {"detail": "Za dużo prób. Odczekaj chwilę i spróbuj ponownie."}
    assert res.headers["Retry-After"] == "60"


def test_add_item_limit_is_per_user_not_per_ip(client, alice, shared_list):
    list_id = shared_list["id"]
    url = f"/lists/{list_id}/items"
    # Alice wyczerpuje swój limit...
    for i in range(60):
        assert client.post(url, json={"name": f"p{i}"}, headers=h(alice)).status_code == 201
    assert client.post(url, json={"name": "za dużo"}, headers=h(alice)).status_code == 429

    # ...a Bob z tego samego adresu IP (jak na wspólnym Wi-Fi) dalej może dodawać.
    bob = make_guest(client, "Bob2")
    client.post("/lists/join", json={"share_token": shared_list["share_token"]}, headers=h(bob))
    assert client.post(url, json={"name": "mleko"}, headers=h(bob)).status_code == 201
