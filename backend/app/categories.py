"""Kategorie produktów: jedno źródło prawdy dla modelu bazy i schematów API.

Zestaw jest stały. Identyfikatory są techniczne (bez polskich znaków, nie zmieniają
się), a polskie nazwy i kolejność alei w sklepie trzyma klient (@shoplist/core).
"""

from typing import Literal, get_args

Category = Literal[
    "owoce_warzywa",
    "pieczywo",
    "nabial",
    "mieso_ryby",
    "spizarnia",
    "mrozonki",
    "napoje",
    "slodycze",
    "chemia",
    "zdrowie",
    "zwierzeta",
    "elektronika",
    "inne",
]
CATEGORIES: tuple[str, ...] = get_args(Category)
DEFAULT_CATEGORY: Category = "inne"
