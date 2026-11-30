"""Zdjęcia przy produktach: weryfikacja i zmniejszenie. Same bajty trzymamy w bazie (tabela photos).

Każde zdjęcie przechodzi przez Pillow i jest zapisywane od nowa jako JPEG. Dzięki temu:
- odrzucamy pliki, które tylko udają obrazek (sprawdzamy zawartość, nie rozszerzenie),
- zdjęcie z telefonu (4–8 MB) zmniejsza się do ~100–200 KB,
- znika EXIF, w tym współrzędne GPS (czyli np. adres czyjegoś domu).
"""

import asyncio
import io
import re
import secrets

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB: z zapasem na zdjęcie z dobrego aparatu
MAX_PIXELS = 50_000_000  # ochrona przed „bombą dekompresyjną” (mały plik, gigantyczny obraz)
MAX_SIDE = 1280  # dłuższy bok po zmniejszeniu: ostre na telefonie i na projektorze
JPEG_QUALITY = 80

# Klucz: 32 losowe znaki hex + .jpg. Tylko taki kształt wpuszczamy przy odczycie:
# śmieci (np. „../../etc/passwd”) odrzucamy bez pytania bazy.
KEY_PATTERN = re.compile(r"^[0-9a-f]{32}\.jpg$")


class InvalidPhoto(ValueError):
    """Plik nie jest obsługiwanym obrazkiem albo jest za duży w pikselach."""


def _process(data: bytes) -> bytes:
    try:
        image = Image.open(io.BytesIO(data))
        if image.width * image.height > MAX_PIXELS:
            raise InvalidPhoto("Obraz ma za dużo pikseli")
        image.load()  # dopiero tu Pillow naprawdę dekoduje plik
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise InvalidPhoto("To nie jest obsługiwany obrazek") from exc

    # Telefony zapisują obrót w EXIF zamiast obracać piksele. Obracamy naprawdę,
    # bo za chwilę EXIF wyrzucamy i zdjęcie leżałoby na boku.
    image = ImageOps.exif_transpose(image)
    image = image.convert("RGB")  # JPEG nie ma przezroczystości (PNG z alfą)
    image.thumbnail((MAX_SIDE, MAX_SIDE))  # zachowuje proporcje, nigdy nie powiększa

    out = io.BytesIO()
    # Bez parametru exif=…: zapisany plik nie ma żadnych metadanych.
    image.save(out, "JPEG", quality=JPEG_QUALITY, optimize=True)
    return out.getvalue()


async def process_photo(data: bytes) -> bytes:
    """Weryfikuje i przetwarza zdjęcie. Zwraca gotowy JPEG (bez EXIF, max 1280 px)."""
    # Dekodowanie i kompresja obrazka to ciężka praca procesora: w osobnym wątku,
    # żeby nie zatrzymać pętli zdarzeń (WebSocketów innych osób).
    return await asyncio.to_thread(_process, data)


def new_key() -> str:
    """Losowy, niezgadywalny klucz zdjęcia (128 bitów), np. "3f2a…c9.jpg"."""
    return f"{secrets.token_hex(16)}.jpg"


def valid_key(key: str) -> bool:
    return KEY_PATTERN.fullmatch(key) is not None
