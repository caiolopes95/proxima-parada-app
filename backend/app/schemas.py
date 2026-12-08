"""Contratos públicos do catálogo, sem campos administrativos ou credenciais."""

from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_serializer, model_validator
from pydantic_core import PydanticCustomError
from app.brands import Brand

Availability = Literal["AVAILABLE", "LOW_STOCK", "OUT_OF_STOCK"]
Sort = Literal["price_asc", "price_desc", "name_asc", "name_desc"]
Identifier = Annotated[int, Field(ge=1, le=9223372036854775807)]
FilterPrice = Annotated[Decimal, Field(
    ge=0, le=Decimal("9999999999.99"), max_digits=12,
    decimal_places=2, allow_inf_nan=False,
)]


class ProductQuery(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    q: Annotated[str | None, Field(min_length=1, max_length=200, description="Busca literal por nome, descrição ou categoria, ignorando caixa.")] = None
    category_id: Identifier | None = None
    brand: Annotated[list[Brand], Field(max_length=50)] = Field(default_factory=list)
    price_min: FilterPrice | None = None
    price_max: FilterPrice | None = None
    size: Annotated[str | None, Field(min_length=1, max_length=100, description="Tamanho cadastrado, sem correspondência parcial.")] = None
    color: Annotated[str | None, Field(min_length=1, max_length=50)] = None
    product_type: Annotated[str | None, Field(min_length=1, max_length=100)] = None
    capacity: Annotated[str | None, Field(min_length=1, max_length=100)] = None
    sort: Sort = "name_asc"
    page: Annotated[int, Field(ge=1, le=2147483647)] = 1
    page_size: Annotated[int, Field(ge=1, le=100)] = 20

    @model_validator(mode="after")
    def price_range(self):
        if self.price_min is not None and self.price_max is not None and self.price_min > self.price_max:
            raise PydanticCustomError("price_range", "price_min deve ser menor ou igual a price_max.")
        return self


class CategoryResponse(BaseModel):
    id: int
    name: str


class ProductResponse(BaseModel):
    id: int
    sku: str
    brand: str
    name: str
    category: CategoryResponse
    product_type: str
    description: str
    price: Decimal
    size: str
    capacity: str | None
    colors: list[str]
    stock: int
    availability: Availability
    image_url: str
    characteristics: str

    @field_serializer("price", return_type=str)
    def serialize_price(self, value):
        return format(value, ".2f")


class ProductPage(BaseModel):
    items: list[ProductResponse]
    total: int
    page: int
    page_size: int


class ErrorField(BaseModel):
    field: str
    message: str


class ErrorBody(BaseModel):
    code: str
    message: str
    fields: list[ErrorField] = Field(default_factory=list)


class ErrorResponse(BaseModel):
    error: ErrorBody
