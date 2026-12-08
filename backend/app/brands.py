"""Validação compartilhada sem lista fixa de marcas permitidas."""
import unicodedata
from typing import Annotated
from pydantic import BeforeValidator, Field


def normalize_brand(value):
    if not isinstance(value, str):
        raise ValueError('Informe uma marca textual.')
    return ' '.join(unicodedata.normalize('NFC', value).split())


Brand = Annotated[str, BeforeValidator(normalize_brand), Field(min_length=1, max_length=100)]
