"""Contratos de checkout/pedidos; sem preços ou dados de cartão na entrada."""

from collections import defaultdict
from datetime import datetime
from decimal import Decimal
import hashlib
import json
from typing import Annotated, Literal
import unicodedata

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator, model_validator

from app.account_schemas import AddressInput
from app.cart import CartInputItem, CartQuote

PaymentMethod = Literal["PIX", "BOLETO", "CREDIT_CARD"]


class CheckoutInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    items: Annotated[list[CartInputItem], Field(min_length=1, max_length=100)]
    address: AddressInput | None = None
    address_id: Annotated[int | None, Field(strict=True, ge=1, le=9223372036854775807)] = None
    payment_method: PaymentMethod

    @field_validator("payment_method", mode="before")
    @classmethod
    def normalize_payment(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    @model_validator(mode="after")
    def address_choice(self):
        if (self.address is None) == (self.address_id is None):
            raise ValueError("Informe address ou address_id, exclusivamente.")
        return self


def normalized_address(address):
    result = {key: unicodedata.normalize("NFC", value) if isinstance(value, str) else value
              for key, value in address.model_dump().items()}
    result["complement"] = result["complement"] or None
    return result


def request_fingerprint(data):
    quantities = defaultdict(int)
    for item in data.items:
        color = unicodedata.normalize("NFC", item.color).casefold() if item.color is not None else None
        quantities[(item.product_id, color)] += item.quantity
    items = [{"product_id": id, "color": color, "quantity": amount}
             for (id, color), amount in sorted(quantities.items(), key=lambda pair: (pair[0][0], pair[0][1] or ""))]
    address = {"address_id": data.address_id} if data.address_id is not None else normalized_address(data.address)
    canonical = {"version": 1, "items": items, "address": address, "payment_method": data.payment_method}
    return hashlib.sha256(json.dumps(canonical, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


class BuyerSnapshot(BaseModel):
    first_name: str
    last_name: str
    email: str


class OrderLineResponse(BaseModel):
    id: int
    product_id: int
    sku: str
    name: str
    color: str
    size: str
    unit_price: Decimal
    quantity: int
    line_total: Decimal

    @field_serializer("unit_price", "line_total", return_type=str)
    def money(self, value):
        return format(value, ".2f")


class OrderResponse(BaseModel):
    id: int
    status: Literal["Concluído"]
    payment_method: PaymentMethod
    payment_simulated: Literal[True] = True
    currency: Literal["BRL"] = "BRL"
    subtotal: Decimal
    shipping_total: Decimal
    total: Decimal
    buyer: BuyerSnapshot
    address: AddressInput
    items: list[OrderLineResponse]
    created_at: datetime

    @field_serializer("subtotal", "shipping_total", "total", return_type=str)
    def money(self, value):
        return format(value, ".2f")


class OrderPageQuery(BaseModel):
    model_config = ConfigDict(extra="forbid")
    page: Annotated[int, Field(ge=1, le=2147483647)] = 1
    page_size: Annotated[int, Field(ge=1, le=100)] = 20


class OrderPage(BaseModel):
    items: list[OrderResponse]
    total: int
    page: int
    page_size: int


class CheckoutPreview(BaseModel):
    cart: CartQuote
    address: AddressInput
    payment_method: PaymentMethod
    payment_simulated: Literal[True] = True
    order_created: Literal[False] = False
