"""Contratos administrativos; estoque e SKU não pertencem ao PATCH comercial."""

from datetime import datetime
from decimal import Decimal
from typing import Annotated
import unicodedata

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas import ProductResponse
from app.brands import Brand

Name = Annotated[str, Field(min_length=1, max_length=200)]
ShortText = Annotated[str, Field(min_length=1, max_length=100)]
Description = Annotated[str, Field(min_length=1)]
CategoryID = Annotated[int, Field(strict=True, ge=1, le=9223372036854775807)]
Price = Annotated[Decimal, Field(gt=0, le=Decimal('9999999999.99'), max_digits=12,
                                decimal_places=2, allow_inf_nan=False)]
Stock = Annotated[int, Field(strict=True, ge=0, le=2147483647)]
Color = Annotated[str, Field(min_length=1, max_length=50)]
Colors = Annotated[list[Color], Field(min_length=1)]
Image = Annotated[str, Field(max_length=200, pattern=r'^[A-Za-z0-9][A-Za-z0-9_-]*\.webp$')]


class ProductFields(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    name: Name
    brand: Brand
    category_id: CategoryID
    product_type: ShortText
    description: Description
    price: Price
    size: ShortText
    capacity: ShortText | None = None
    colors: Colors
    is_active: Annotated[bool, Field(strict=True)] = True
    image_filename: Image
    characteristics: Description

    @field_validator('colors', mode='before')
    @classmethod
    def normalize_colors(cls, value):
        if not isinstance(value, list):
            return value
        normalized = [unicodedata.normalize('NFC', item.strip()) if isinstance(item, str) else item for item in value]
        if len({item.casefold() for item in normalized if isinstance(item, str)}) != len(normalized):
            raise ValueError('Cores devem ser distintas, ignorando caixa e espaços.')
        return normalized


class ProductCreate(ProductFields):
    sku: Annotated[str, Field(pattern=r'^[A-Z]{2}-[0-9]{3}$')]
    stock: Stock


class ProductPatch(ProductFields):
    name: Name | None = None
    brand: Brand | None = None
    category_id: CategoryID | None = None
    product_type: ShortText | None = None
    description: Description | None = None
    price: Price | None = None
    size: ShortText | None = None
    colors: Colors | None = None
    is_active: Annotated[bool | None, Field(strict=True)] = None
    image_filename: Image | None = None
    characteristics: Description | None = None

    @model_validator(mode='after')
    def nonempty_patch(self):
        if not self.model_fields_set or any(
            getattr(self, key) is None for key in self.model_fields_set if key != 'capacity'
        ):
            raise ValueError('Informe alterações válidas; somente capacity aceita null.')
        return self


class StockInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    stock: Stock


class AdminProductResponse(ProductResponse):
    is_active: bool
    image_filename: str
    created_at: datetime
    updated_at: datetime


class AdminProductPage(BaseModel):
    items: list[AdminProductResponse]
    total: int
    page: int
    page_size: int
