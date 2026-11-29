"""Ograniczanie liczby żądań (rate limiting) biblioteką slowapi.

Chroni logowanie przed zgadywaniem haseł (brute force), a rejestrację i dodawanie
produktów przed zalewaniem bazy przez skrypt. Liczniki są w pamięci procesu: przy jednej
instancji backendu to wystarcza, przy kilku trzeba by wspólnego magazynu (Redis).
"""

from fastapi import Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.auth import decode_token
from app.config import settings

# Limity per adres IP. Uwaga na prezentację: cała sala za NAT-em uczelni to JEDNO IP,
# dlatego wejście jako gość ma hojny limit, a logowanie hasłem (rzadkie) ostrzejszy.
GUEST_LIMIT = "60/minute"
LOGIN_LIMIT = "10/minute"
REGISTER_LIMIT = "10/minute"
# Per użytkownik (z tokenu), nie per IP: 30 osób na jednym Wi-Fi nie dzieli limitu.
ADD_ITEM_LIMIT = "60/minute"
# Zdjęcia są ciężkie (przetwarzanie obrazu), więc limit niższy niż dla produktów.
PHOTO_LIMIT = "20/minute"


def user_or_ip(request: Request) -> str:
    """Klucz limitu: id użytkownika z tokenu, a bez ważnego tokenu adres IP."""
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        user_id = decode_token(header[7:])
        if user_id is not None:
            return f"user:{user_id}"
    return get_remote_address(request)


limiter = Limiter(key_func=get_remote_address, enabled=settings.rate_limit_enabled)


async def rate_limit_exceeded(request: Request, exc: Exception) -> JSONResponse:
    """Odpowiedź 429 z polskim komunikatem (wołana dla wyjątku RateLimitExceeded)."""
    # Retry-After mówi klientowi, ile sekund odczekać (tu: najwyżej do końca okna minutowego).
    return JSONResponse(
        {"detail": "Za dużo prób. Odczekaj chwilę i spróbuj ponownie."},
        status_code=429,
        headers={"Retry-After": "60"},
    )
