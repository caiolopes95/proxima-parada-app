"""Checkout atômico local: idempotência, snapshots e estoque único por produto."""

from collections import defaultdict
from decimal import Decimal
import hashlib
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Path, Query, Request, Response
from sqlalchemy import Connection, func, insert, select, text, update
from sqlalchemy.exc import DBAPIError, IntegrityError

from app.account_schemas import AddressInput
from app.accounts import Principal, fail, own_address
from app.cart import CartInput, quote_cart
from app.catalog import CatalogDB
from app.database import verify_connection
from app.errors import CatalogConnectionError
from app.models import Order, OrderItem, Product, ProductColor
from app.order_schemas import (CheckoutInput, CheckoutPreview, OrderLineResponse, OrderPage,
                               OrderPageQuery, OrderResponse, normalized_address, request_fingerprint)
from app.schemas import ErrorResponse

router = APIRouter(prefix="/api/v1", tags=["Checkout e pedidos"], responses={
    401: {"model": ErrorResponse}, 404: {"model": ErrorResponse}, 409: {"model": ErrorResponse},
    422: {"model": ErrorResponse}, 503: {"model": ErrorResponse},
})
ID = Annotated[int, Path(ge=1, le=9223372036854775807)]
UNIQUE_KEY = "uq_orders_user_id_idempotency_key"


def retryable():
    fail(503, "ORDER_RETRYABLE", "Operação temporariamente indisponível. Repita com a mesma chave e conteúdo.")


def order_connection(request: Request):
    try:
        with request.app.state.catalog_engine.connect().execution_options(isolation_level="READ COMMITTED") as connection:
            with connection.begin():
                connection.execute(text("SET LOCAL lock_timeout = '5s'"))
                connection.execute(text("SET LOCAL statement_timeout = '10s'"))
                try:
                    verify_connection(connection)
                except RuntimeError as exc:
                    raise CatalogConnectionError() from exc
                if connection.scalar(text(
                    "SELECT has_database_privilege(current_user,current_database(),'CREATE') "
                    "OR has_database_privilege(current_user,current_database(),'TEMP') "
                    "OR has_schema_privilege(current_user,'public','CREATE') "
                    "OR has_schema_privilege(current_user,'proxima_parada','CREATE')"
                )):
                    raise CatalogConnectionError()
                yield connection
    except DBAPIError as exc:
        if getattr(exc.orig, "sqlstate", None) in ("55P03", "57014", "40P01", "40001"):
            retryable()
        raise


OrderDB = Annotated[Connection, Depends(order_connection, scope="function")]


def resolve_address(data, user, connection):
    if data.address is not None:
        return normalized_address(data.address)
    row = own_address(connection, user, data.address_id)
    return normalized_address(AddressInput(**{key: row[key] for key in AddressInput.model_fields}))


def checked_quote(data, connection):
    quote = quote_cart(CartInput(items=data.items), connection)
    if any(not line.size.strip() for line in quote.items):
        fail(409, "PRODUCT_UNAVAILABLE", "Produto sem tamanho cadastrado válido.")
    if quote.total > Decimal("9999999999.99"):
        fail(422, "ORDER_TOTAL_LIMIT", "Total supera o limite monetário permitido para o pedido.")
    return quote


def order_payloads(connection, rows):
    if not rows:
        return []
    lines = defaultdict(list)
    for row in connection.execute(select(OrderItem.__table__).where(
        OrderItem.order_id.in_([order["id"] for order in rows])).order_by(OrderItem.id)).mappings():
        lines[row["order_id"]].append(OrderLineResponse(**{key: row[key] for key in OrderLineResponse.model_fields}))
    return [OrderResponse(**{key: row[key] for key in (
        "id", "status", "payment_method", "subtotal", "shipping_total", "total", "created_at",
    )}, buyer=row["buyer_snapshot"], address=row["address_snapshot"], items=lines[row["id"]]) for row in rows]


def existing_order(connection, user_id, key):
    return connection.execute(select(Order.__table__).where(
        Order.user_id == user_id, Order.idempotency_key == key)).mappings().first()


def replay(connection, existing, fingerprint):
    if existing["request_fingerprint"] != fingerprint:
        fail(409, "IDEMPOTENCY_KEY_REUSED", "Chave já utilizada com outro conteúdo.")
    return order_payloads(connection, [existing])[0]


def lock_products(connection, items):
    ids = sorted({item.product_id for item in items})
    connection.execute(select(Product.id).where(Product.id.in_(ids)).order_by(Product.id).with_for_update()).all()
    # Protege cores existentes contra alteração/remoção; novos filhos também
    # precisam do lock de FK no produto, já bloqueado acima.
    connection.execute(select(ProductColor.id).where(ProductColor.product_id.in_(ids))
                       .order_by(ProductColor.id).with_for_update()).all()


def persist_order(connection, data, user, key, fingerprint):
    lock_products(connection, data.items)
    address = resolve_address(data, user, connection)
    quote = checked_quote(data, connection)
    quantities = defaultdict(int)
    for line in quote.items:
        quantities[line.product_id] += line.quantity
    for product_id, amount in sorted(quantities.items()):
        affected = connection.execute(update(Product).where(
            Product.id == product_id, Product.is_active.is_(True), Product.stock >= amount,
        ).values(stock=Product.stock - amount).returning(Product.id)).scalar_one_or_none()
        if affected is None:
            fail(409, "INSUFFICIENT_STOCK", "Estoque alterado; revise o carrinho.")
    order = connection.execute(insert(Order).values(
        user_id=user["id"], idempotency_key=key, request_fingerprint=fingerprint,
        status="Concluído", payment_method=data.payment_method,
        subtotal=quote.subtotal, shipping_total=quote.shipping_total, total=quote.total,
        buyer_snapshot={field: user[field] for field in ("first_name", "last_name", "email")},
        address_snapshot=address,
    ).returning(Order.__table__)).mappings().one()
    connection.execute(insert(OrderItem), [{
        "order_id": order["id"], "product_id": line.product_id, "sku": line.sku,
        "name": line.name, "color": line.color, "size": line.size,
        "unit_price": line.unit_price, "quantity": line.quantity, "line_total": line.line_total,
    } for line in quote.items])
    return order_payloads(connection, [order])[0]


@router.post("/checkout/preview", response_model=CheckoutPreview, summary="Revisar checkout autenticado sem reservar estoque")
def preview(data: CheckoutInput, user: Principal, connection: CatalogDB):
    return CheckoutPreview(cart=checked_quote(data, connection), address=resolve_address(data, user, connection),
                           payment_method=data.payment_method)


@router.post("/orders", response_model=OrderResponse, status_code=201, summary="Confirmar pedido simulado atomicamente",
             responses={200: {"model": OrderResponse, "description": "Replay idempotente do pedido original."}})
def create_order(data: CheckoutInput, user: Principal, connection: OrderDB, response: Response, request: Request,
                 idempotency_key: Annotated[UUID, Header(alias="Idempotency-Key")]):
    if len(request.headers.getlist("idempotency-key")) != 1:
        fail(422, "INVALID_IDEMPOTENCY_KEY", "Envie uma única Idempotency-Key UUID.")
    fingerprint = request_fingerprint(data)
    lock_key = int.from_bytes(hashlib.sha256(f"{user['id']}:{idempotency_key}".encode()).digest()[:8], "big", signed=True)
    connection.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": lock_key})
    existing = existing_order(connection, user["id"], idempotency_key)
    if existing is not None:
        result = replay(connection, existing, fingerprint)
        response.status_code = 200
    else:
        try:
            # Savepoint cobre estoque, pedido e itens, não apenas o INSERT único.
            with connection.begin_nested():
                result = persist_order(connection, data, user, idempotency_key, fingerprint)
        except IntegrityError as exc:
            if getattr(getattr(exc.orig, "diag", None), "constraint_name", None) != UNIQUE_KEY:
                raise
            existing = existing_order(connection, user["id"], idempotency_key)
            if existing is None:
                retryable()
            result = replay(connection, existing, fingerprint)
            response.status_code = 200
    response.headers["Location"] = f"/api/v1/orders/{result.id}"
    return result


@router.get("/orders", response_model=OrderPage, summary="Consultar histórico próprio")
def list_orders(user: Principal, connection: CatalogDB, query: Annotated[OrderPageQuery, Query()]):
    total = connection.scalar(select(func.count()).select_from(Order).where(Order.user_id == user["id"]))
    rows = connection.execute(select(Order.__table__).where(Order.user_id == user["id"])
        .order_by(Order.created_at.desc(), Order.id.desc()).limit(query.page_size)
        .offset((query.page - 1) * query.page_size)).mappings().all()
    return OrderPage(items=order_payloads(connection, rows), total=total, page=query.page, page_size=query.page_size)


@router.get("/orders/{id}", response_model=OrderResponse, summary="Consultar confirmação e detalhes próprios")
def order_detail(id: ID, user: Principal, connection: CatalogDB):
    row = connection.execute(select(Order.__table__).where(Order.id == id, Order.user_id == user["id"])).mappings().first()
    if row is None:
        fail(404, "ORDER_NOT_FOUND", "Pedido não encontrado.")
    return order_payloads(connection, [row])[0]
