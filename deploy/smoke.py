#!/usr/bin/env python3
"""Smoke test po deployu: API (/health, WebSocket przez proxy) i web (SPA, config, Storybook).

Test WS przechodzi pełną ścieżkę: TLS → proxy → Upgrade → uvicorn → aplikacja → baza.
Zakłada gościa i listę, łączy się z poprawnym tokenem i czeka na wiadomość `ready`,
potem usuwa listę. W bazie zostaje tylko gość „smoke” (czyści go reset danych demo).

Dlaczego nie zły token i kod 4401: proxy Rendera przepuszcza wiadomości, ale gubi ramkę
close wysłaną przez serwer (klient dostaje 1006 po ok. 20 s). Aplikacji to nie szkodzi,
bo 401/404 i tak przychodzą najpierw z REST, ale test oparty na 4401 zawsze by padał.

Sama biblioteka standardowa, żeby działał na czystym runnerze i na VPS.

Użycie: python3 deploy/smoke.py https://api.example.pl [--web https://example.pl] [--attempts 20]
"""

import argparse
import base64
import hashlib
import json
import os
import re
import socket
import ssl
import struct
import sys
import time
import urllib.request
from urllib.parse import urlsplit

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
OP_TEXT, OP_CLOSE = 0x1, 0x8


class SmokeError(Exception):
    pass


def check_health(base: str) -> None:
    with urllib.request.urlopen(f"{base}/health", timeout=10) as resp:  # noqa: S310
        body = json.load(resp)
    if body != {"status": "ok"}:
        raise SmokeError(f"/health zwrócił {body!r}")


def fetch(url: str) -> tuple[int, dict[str, str], str]:
    with urllib.request.urlopen(url, timeout=10) as resp:  # noqa: S310
        headers = {k.lower(): v for k, v in resp.headers.items()}
        return resp.status, headers, resp.read().decode("utf-8", "replace")


def check_web(web: str, api: str, storybook: str) -> None:
    status, headers, index = fetch(f"{web}/")
    if status != 200 or 'id="root"' not in index:
        raise SmokeError("strona główna nie zwraca aplikacji")
    if "content-security-policy" not in headers:
        raise SmokeError("brak nagłówka CSP na stronie aplikacji")
    # Deep link z QR musi dostać index.html (fallback SPA), nie 404.
    status, _, body = fetch(f"{web}/join/smoke-test")
    if status != 200 or 'id="root"' not in body:
        raise SmokeError("brak fallbacku SPA dla /join/...")
    check_api_address(web, api, index)
    status, _, body = fetch(storybook)
    if status != 200 or "storybook" not in body.lower():
        raise SmokeError(f"Storybook nie odpowiada pod {storybook}")


def check_api_address(web: str, api: str, index: str) -> None:
    """Front musi łączyć się z właściwym API.

    VPS: adres przychodzi w runtime z /config.js (generuje go kontener web).
    Render (statyczny build): Vite wkleja go do bundla JS przy buildzie.
    """
    _, _, config = fetch(f"{web}/config.js")
    if f'"{api}"' in config:
        return
    bundles = re.findall(r'src="(/assets/[^"]+\.js)"', index)
    if any(api in fetch(f"{web}{src}")[2] for src in bundles):
        return
    raise SmokeError(f"front nie wskazuje na {api} (ani /config.js, ani bundle JS)")


def api(
    base: str, method: str, path: str, body: dict | None = None, token: str | None = None
) -> dict:
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{base}{path}", data=data, headers=headers, method=method)  # noqa: S310
    with urllib.request.urlopen(req, timeout=10) as resp:  # noqa: S310
        raw = resp.read()
    return json.loads(raw) if raw else {}


class Conn:
    def __init__(self, sock: socket.socket) -> None:
        self.sock = sock
        self.buf = b""

    def read_exact(self, n: int) -> bytes:
        while len(self.buf) < n:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise SmokeError("połączenie zamknięte przed końcem odpowiedzi")
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def read_headers(self) -> bytes:
        while b"\r\n\r\n" not in self.buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise SmokeError("brak odpowiedzi na Upgrade")
            self.buf += chunk
        head, self.buf = self.buf.split(b"\r\n\r\n", 1)
        return head


def send_frame(sock: socket.socket, opcode: int, payload: bytes) -> None:
    mask = os.urandom(4)
    header = bytes([0x80 | opcode])  # FIN + opcode
    n = len(payload)
    if n < 126:
        header += bytes([0x80 | n])
    else:
        header += bytes([0x80 | 126]) + struct.pack("!H", n)
    masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
    sock.sendall(header + mask + masked)


def read_frame(conn: Conn) -> tuple[int, bytes]:
    b0, b1 = conn.read_exact(2)
    opcode, length = b0 & 0x0F, b1 & 0x7F
    if length == 126:
        (length,) = struct.unpack("!H", conn.read_exact(2))
    elif length == 127:
        (length,) = struct.unpack("!Q", conn.read_exact(8))
    return opcode, conn.read_exact(length)


def check_websocket(base: str) -> None:
    guest = api(base, "POST", "/auth/guest", {"display_name": "smoke"})
    token = guest["access_token"]
    list_id = api(base, "POST", "/lists", {"name": "smoke-test"}, token)["id"]
    try:
        expect_ready(base, list_id, token)
    finally:
        api(base, "DELETE", f"/lists/{list_id}", token=token)


def expect_ready(base: str, list_id: str, token: str) -> None:
    url = urlsplit(base)
    secure = url.scheme == "https"
    host = url.hostname or ""
    port = url.port or (443 if secure else 80)

    sock = socket.create_connection((host, port), timeout=10)
    if secure:
        # Domyślny kontekst weryfikuje certyfikat; ALPN pusty → HTTP/1.1, jak przeglądarka przy WS.
        sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
    conn = Conn(sock)
    try:
        key = base64.b64encode(os.urandom(16)).decode()
        path = f"/ws/lists/{list_id}"
        sock.sendall(
            (
                f"GET {path} HTTP/1.1\r\nHost: {url.netloc}\r\n"
                "Upgrade: websocket\r\nConnection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
            ).encode()
        )
        head = conn.read_headers().decode("latin-1")
        status = head.split("\r\n", 1)[0]
        if " 101 " not in f"{status} ":
            raise SmokeError(f"Upgrade nie przeszedł: {status!r}")
        expected = base64.b64encode(hashlib.sha1((key + WS_GUID).encode()).digest()).decode()  # noqa: S324
        if f"sec-websocket-accept: {expected.lower()}" not in head.lower():
            raise SmokeError("zły Sec-WebSocket-Accept")

        send_frame(sock, OP_TEXT, json.dumps({"type": "auth", "token": token}).encode())
        opcode, payload = read_frame(conn)
        if opcode == OP_CLOSE:
            code = struct.unpack("!H", payload[:2])[0] if len(payload) >= 2 else None
            raise SmokeError(f"serwer zamknął WebSocket (kod {code}) zamiast wysłać ready")
        msg = json.loads(payload) if opcode == OP_TEXT else {}
        if msg.get("type") != "ready":
            raise SmokeError(f"oczekiwano ready, dostałem opcode={opcode:#x} {payload[:60]!r}")
        send_frame(sock, OP_CLOSE, struct.pack("!H", 1000))  # grzecznie się żegnamy
    finally:
        sock.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("base_url", help="API, np. https://api.example.pl")
    parser.add_argument("--web", help="frontend, np. https://example.pl")
    parser.add_argument("--storybook", help="adres Storybooka (domyślnie <web>/storybook/)")
    parser.add_argument("--attempts", type=int, default=20)
    parser.add_argument("--delay", type=float, default=3.0)
    args = parser.parse_args()
    base = args.base_url.rstrip("/")

    # Ponawiamy: przy pierwszym deployu Caddy może jeszcze kończyć ACME, a darmowy
    # Render po uśpieniu wstaje ok. minuty.
    for attempt in range(1, args.attempts + 1):
        try:
            check_health(base)
            print(f"OK  {base}/health")
            check_websocket(base)
            scheme = "wss" if base.startswith("https") else "ws"
            host = urlsplit(base).netloc
            print(f"OK  {scheme}://{host}/ws/lists/<id> → ready")
            if args.web:
                web = args.web.rstrip("/")
                storybook = args.storybook or f"{web}/storybook/"
                check_web(web, base, storybook)
                print(f"OK  {web} (SPA, adres API, CSP) i Storybook {storybook}")
            return 0
        except (OSError, SmokeError, ValueError, KeyError) as exc:
            print(f"[{attempt}/{args.attempts}] {exc}", file=sys.stderr)
            if attempt < args.attempts:
                time.sleep(args.delay)
    return 1


if __name__ == "__main__":
    sys.exit(main())
