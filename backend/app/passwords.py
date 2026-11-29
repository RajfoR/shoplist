"""Hashowanie haseł algorytmem Argon2id (zwycięzca Password Hashing Competition).

Hasło nigdy nie jest zapisywane ani logowane. W bazie trzymamy tylko hash, który
zawiera w sobie sól i parametry, np. "$argon2id$v=19$m=65536,t=3,p=4$<sól>$<hash>".
"""

import asyncio

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

# Domyślne parametry biblioteki to zalecenie z RFC 9106 (64 MiB pamięci, 3 iteracje).
# Duży koszt pamięci to celowe utrudnienie dla łamania haseł na kartach graficznych.
_hasher = PasswordHasher()

# Hash nieistniejącego hasła: przy logowaniu na nieznany login i tak liczymy Argon2,
# żeby czas odpowiedzi nie zdradzał, czy taki użytkownik istnieje.
_DUMMY_HASH = _hasher.hash("brak-takiego-uzytkownika")


def _verify(password_hash: str | None, password: str) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


# Argon2 celowo zajmuje procesor przez kilkadziesiąt ms. Liczymy go w osobnym wątku
# (to_thread), bo w pętli zdarzeń asyncio zablokowałby na ten czas wszystkich innych
# użytkowników, łącznie z WebSocketami.
async def hash_password(password: str) -> str:
    return await asyncio.to_thread(_hasher.hash, password)


async def verify_password(password_hash: str | None, password: str) -> bool:
    return await asyncio.to_thread(_verify, password_hash, password)
