"""Administração mínima com perfil validado no banco e desativação lógica."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import Connection, delete, func, insert, select, update, text
from sqlalchemy.exc import IntegrityError

from app.accounts import fail, require_admin
from app.admin_schemas import AdminProductPage, AdminProductResponse, ProductCreate, ProductPatch, StockInput
from app.catalog import CatalogDB, product_selection, public_products
from app.models import Category, Order, Product, ProductColor
from app.order_schemas import OrderPage, OrderPageQuery, OrderResponse
from app.orders import ID, order_connection, order_payloads
from app.schemas import ErrorResponse

router = APIRouter(prefix='/api/v1/admin', tags=['Administração'], responses={
    code: {'model': ErrorResponse} for code in (401,403,404,409,422,503)
})
Admin = Annotated[dict, Depends(require_admin)]


def admin_connection(request: Request):
    # Mesmos guardas de destino/role, READ COMMITTED e limites locais do checkout.
    try:
        yield from order_connection(request)
    except HTTPException as exc:
        if isinstance(exc.detail, dict) and exc.detail.get('code') == 'ORDER_RETRYABLE':
            fail(503, 'ADMIN_RETRYABLE', 'Operação temporariamente indisponível; consulte o estado antes de repetir.')
        raise


AdminDB = Annotated[Connection, Depends(admin_connection, scope='function')]


def validate_category(connection, category_id):
    if connection.scalar(select(Category.id).where(Category.id == category_id)) is None:
        fail(422, 'INVALID_CATEGORY', 'Informe uma categoria existente.')


def canonical_brand(connection, brand):
    # Mesmo lock em cadastros/edições, inclusive entre processos.
    connection.execute(text('SELECT pg_advisory_xact_lock(732401905)'))
    existing = connection.scalar(select(Product.brand).where(func.lower(Product.brand) == brand.lower()).order_by(Product.id).limit(1))
    return existing or brand


def locked_product(connection, id):
    row = connection.execute(select(Product.__table__).where(Product.id == id).with_for_update()).mappings().first()
    if row is None:
        fail(404, 'PRODUCT_NOT_FOUND', 'Produto não encontrado.')
    return row


def admin_products(connection, rows):
    public = public_products(connection, rows)
    return [AdminProductResponse(**item.model_dump(), **{key: row[key] for key in (
        'is_active', 'image_filename', 'created_at', 'updated_at'
    )}) for row,item in zip(rows, public)]


def product_response(connection, id):
    row = connection.execute(product_selection().where(Product.id == id)).mappings().one()
    return admin_products(connection, [row])[0]


@router.get('/products', response_model=AdminProductPage, summary='Listar produtos ativos e inativos (ADMIN)')
def products(user: Admin, connection: CatalogDB, query: Annotated[OrderPageQuery, Query()]):
    total = connection.scalar(select(func.count()).select_from(Product))
    rows = connection.execute(product_selection().order_by(Product.id.desc()).limit(query.page_size)
                              .offset((query.page-1)*query.page_size)).mappings().all()
    return AdminProductPage(items=admin_products(connection, rows), total=total, page=query.page, page_size=query.page_size)


@router.post('/products', response_model=AdminProductResponse, status_code=201, summary='Cadastrar produto (ADMIN)')
def create_product(data: ProductCreate, user: Admin, connection: AdminDB):
    validate_category(connection, data.category_id)
    values = data.model_dump(exclude={'colors'})
    values['brand'] = canonical_brand(connection, values['brand'])
    try:
        with connection.begin_nested():
            id = connection.scalar(insert(Product).values(**values).returning(Product.id))
            connection.execute(insert(ProductColor), [{'product_id': id, 'name': color} for color in data.colors])
    except IntegrityError as exc:
        if getattr(getattr(exc.orig, 'diag', None), 'constraint_name', None) == 'uq_products_sku':
            fail(409, 'SKU_ALREADY_EXISTS', 'SKU já cadastrado.')
        raise
    # Contrato aprovado não define GET /admin/products/{id}; listagem fornece consulta.
    return product_response(connection, id)


@router.patch('/products/{id}', response_model=AdminProductResponse,
              summary='Editar ou desativar produto logicamente (ADMIN)')
def patch_product(id: ID, data: ProductPatch, user: Admin, connection: AdminDB):
    locked_product(connection, id)
    values = data.model_dump(exclude_unset=True, exclude={'colors'})
    if 'brand' in values:
        values['brand'] = canonical_brand(connection, values['brand'])
    if 'category_id' in values:
        validate_category(connection, values['category_id'])
    # UPDATE inclusive para mudança apenas de cores, atualizando updated_at.
    connection.execute(update(Product).where(Product.id == id).values(**values, updated_at=func.now()))
    if 'colors' in data.model_fields_set:
        connection.execute(delete(ProductColor).where(ProductColor.product_id == id))
        connection.execute(insert(ProductColor), [{'product_id': id, 'name': color} for color in data.colors])
    return product_response(connection, id)


@router.patch('/products/{id}/stock', response_model=AdminProductResponse,
              summary='Definir estoque absoluto não negativo (ADMIN)')
def patch_stock(id: ID, data: StockInput, user: Admin, connection: AdminDB):
    locked_product(connection, id)
    connection.execute(update(Product).where(Product.id == id).values(stock=data.stock))
    return product_response(connection, id)


@router.get('/orders', response_model=OrderPage, summary='Consultar pedidos de todos os compradores (ADMIN)')
def orders(user: Admin, connection: CatalogDB, query: Annotated[OrderPageQuery, Query()]):
    total = connection.scalar(select(func.count()).select_from(Order))
    rows = connection.execute(select(Order.__table__).order_by(Order.created_at.desc(), Order.id.desc())
        .limit(query.page_size).offset((query.page-1)*query.page_size)).mappings().all()
    return OrderPage(items=order_payloads(connection, rows), total=total, page=query.page, page_size=query.page_size)


@router.get('/orders/{id}', response_model=OrderResponse, summary='Consultar detalhes históricos do pedido (ADMIN)')
def order_detail(id: ID, user: Admin, connection: CatalogDB):
    row = connection.execute(select(Order.__table__).where(Order.id == id)).mappings().first()
    if row is None:
        fail(404, 'ORDER_NOT_FOUND', 'Pedido não encontrado.')
    return order_payloads(connection, [row])[0]
