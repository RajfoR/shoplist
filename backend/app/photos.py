"""Zdjęcia przy produktach: weryfikacja, zmniejszenie i zapis na dysku.

Każde zdjęcie przechodzi przez Pillow i jest zapisywane od nowa jako JPEG. Dzięki temu:
- odrzucamy pliki, które tylko udają obrazek (sprawdzamy zawartość, nie rozszerzenie),
- zdjęcie z telefonu (4–8 MB) zmniejsza się do ~100–200 KB,
- znika EXIF, w tym współrzędne GPS (czyli np. adres czyjegoś domu).
"""

import asyncio
import io
import re
import secrets
from pathlib import Path

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings

MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB: z zapasem na zdjęcie z dobrego aparatu
MAX_PIXELS = 50_000_000  # ochrona przed „bombą dekompresyjną” (mały plik, gigantyczny obraz)
MAX_SIDE = 1280  # dłuższy bok po zmniejszeniu: ostre na telefonie i na projektorze
JPEG_QUALITY = 80

# Nazwa pliku: 32 losowe znaki hex + .jpg. Tylko taki kształt wpuszczamy przy odczycie,
# więc „../../etc/passwd” nie ma szans (ochrona przed path traversal).
KEY_PATTERN = re.compile(r"^[0-9a-f]{32}\.jpg$")


class InvalidPhoto(ValueError):
    """Plik nie jest obsługiwanym obrazkiem albo jest za duży w pikselach."""


def photos_dir() -> Path:
    path = Path(settings.photos_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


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


async def save_photo(data: bytes) -> str:
    """Przetwarza i zapisuje zdjęcie. Zwraca klucz (nazwę pliku)."""
    # Dekodowanie i kompresja obrazka to ciężka praca procesora: w osobnym wątku,
    # żeby nie zatrzymać pętli zdarzeń (WebSocketów innych osób).
    jpeg = await asyncio.to_thread(_process, data)
    key = f"{secrets.token_hex(16)}.jpg"
    await asyncio.to_thread((photos_dir() / key).write_bytes, jpeg)
    return key


def photo_path(key: str) -> Path | None:
    """Ścieżka do zdjęcia albo None, gdy klucz ma zły kształt."""
    return photos_dir() / key if KEY_PATTERN.fullmatch(key) else None


def delete_photo(key: str | None) -> None:
    if key and (path := photo_path(key)):
        path.unlink(missing_ok=True)
