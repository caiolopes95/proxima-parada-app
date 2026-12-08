"""Carrinho sem estado no servidor: cotação oficial, sem reserva ou pedidos."""

from collections import defaultdict
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, field_serializer
from sqlalchemy import select

from app.accounts import Principal
from app.catalog import CatalogDB, image_url
from app.models import Product, ProductColor
from app.schemas import ErrorResponse

router = APIRouter(prefix="/api/v1/cart", tags=["Carrinho"], responses={
    409: {"model": ErrorResponse}, 422: {"model": ErrorResponse}, 503: {"model": ErrorResponse},
})


class CartInputItem(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    product_id: Annotated[int, Field(strict=True, ge=1, le=9223372036854775807)]
    color: Annotated[str | None, Field(min_length=1, max_length=50)] = None
    quantity: Annotated[int, Field(strict=True, ge=1, le=2147483647)]


class CartInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: Annotated[list[CartInputItem], Field(max_length=100)]


class CartLine(BaseModel):
    product_id: int
    sku: str
    name: str
    color: str
    size: str
    quantity: int
    stock: int
    unit_price: Decimal
    line_total: Decimal
    image_url: str

    @field_serializer("unit_price", "line_total", return_type=str)
    def money(self, value):
        return format(value, ".2f")


class CartQuote(BaseModel):
    items: list[CartLine]
    currency: str = "BRL"
    subtotal: Decimal
    shipping_total: Decimal = Decimal("0.00")
    total: Decimal
    can_proceed: bool
    stock_reserved: bool = False

    @field_serializer("subtotal", "shipping_total", "total", return_type=str)
    def money(self, value):
        return format(value, ".2f")


def invalid(code, message):
    # HTTPException é normalizada pelo handler comum; carrinho local não é apagado.
    raise HTTPException(409, detail={"code": code, "message": message})


def quote_cart(data, connection):
    if not data.items:
        return CartQuote(items=[], subtotal=Decimal("0.00"), total=Decimal("0.00"), can_proceed=False)
    ids = {item.product_id for item in data.items}
    products = {row["id"]: row for row in connection.execute(
        select(Product.__table__).where(Product.id.in_(ids))
    ).mappings()}
    colors = defaultdict(list)
    for product_id, color in connection.execute(
        select(ProductColor.product_id, ProductColor.name).where(ProductColor.product_id.in_(ids)).order_by(ProductColor.id)
    ):
        colors[product_id].append(color)
    quantities = defaultdict(int)
    lines = {}
    for item in data.items:
        product = products.get(item.product_id)
        if product is None or not product["is_active"]:
            invalid("PRODUCT_UNAVAILABLE", "Um produto não existe ou não está disponível para compra.")
        if product["stock"] == 0:
            invalid("OUT_OF_STOCK", f"Produto {product['sku']} esgotado.")
        options = colors[item.product_id]
        if item.color is None:
            if len(options) != 1:
                invalid("COLOR_REQUIRED", f"Selecione uma cor para {product['sku']}.")
            color = options[0]
        else:
            color = next((option for option in options if option.casefold() == item.color.casefold()), None)
            if color is None:
                invalid("INVALID_COLOR", f"Cor inválida para {product['sku']}.")
        quantities[item.product_id] += item.quantity
        if quantities[item.product_id] > product["stock"]:
            invalid("INSUFFICIENT_STOCK", f"Quantidade total de {product['sku']} supera o estoque disponível.")
        key = (item.product_id, color)
        if key not in lines:
            lines[key] = CartLine(product_id=product["id"], sku=product["sku"], name=product["name"],
                color=color, size=product["size"], quantity=0, stock=product["stock"],
                unit_price=product["price"], line_total=Decimal("0.00"), image_url=image_url(product["image_filename"]))
        lines[key].quantity += item.quantity
        lines[key].line_total = lines[key].unit_price * lines[key].quantity
    subtotal = sum((line.line_total for line in lines.values()), Decimal("0.00"))
    return CartQuote(items=list(lines.values()), subtotal=subtotal, total=subtotal, can_proceed=True)


@router.post("/quote", response_model=CartQuote, summary="Validar carrinho visitante e calcular preços oficiais")
def quote(data: CartInput, connection: CatalogDB, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return quote_cart(data, connection)


@router.post("/checkout-access", response_model=CartQuote, summary="Pré-validar acesso autenticado, sem executar checkout",
             responses={401: {"model": ErrorResponse}})
def checkout_access(data: CartInput, user: Principal, connection: CatalogDB, response: Response):
    if not data.items:
        invalid("EMPTY_CART", "Adicione produtos antes de prosseguir.")
    response.headers["Cache-Control"] = "no-store"
    return quote_cart(data, connection)
