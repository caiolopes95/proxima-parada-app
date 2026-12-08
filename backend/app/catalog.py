"""API pública de consulta; todas as transações são somente de leitura."""

from pathlib import Path as FilePath
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from sqlalchemy import Connection, func, or_, select, text

from app.database import verify_connection
from app.errors import CatalogConnectionError
from app.models import Category, Product, ProductColor
from app.schemas import CategoryResponse, ErrorResponse, ProductPage, ProductQuery, ProductResponse

STATIC_ROOT = FilePath(__file__).resolve().parent / "static"
router = APIRouter(prefix="/api/v1", tags=["Catálogo público"], responses={
    422: {"model": ErrorResponse, "description": "Parâmetros inválidos."},
    503: {"model": ErrorResponse, "description": "Catálogo indisponível."},
})


def catalog_connection(request: Request):
    with request.app.state.catalog_engine.connect() as connection, connection.begin():
        # Count, página e cores veem o mesmo snapshot; nenhuma escrita é permitida.
        connection.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY"))
        connection.execute(text("SET LOCAL statement_timeout = '5s'"))
        try:
            verify_connection(connection)
        except RuntimeError as exc:
            raise CatalogConnectionError() from exc
        unsafe = connection.scalar(text(
            "SELECT has_database_privilege(current_user,current_database(),'CREATE') "
            "OR has_database_privilege(current_user,current_database(),'TEMP') "
            "OR has_schema_privilege(current_user,'public','CREATE') "
            "OR has_schema_privilege(current_user,'proxima_parada','CREATE')"
        ))
        if unsafe:
            raise CatalogConnectionError()
        yield connection


CatalogDB = Annotated[Connection, Depends(catalog_connection)]


def exact_text(column, value):
    escaped = value.replace("/", "//").replace("%", "/%").replace("_", "/_")
    return column.ilike(escaped, escape="/")


def image_url(filename):
    # A referência do banco nunca permite navegar para outro diretório.
    if FilePath(filename).name == filename and "\\" not in filename and filename.endswith(".webp"):
        if (STATIC_ROOT / "products" / filename).is_file():
            return f"/static/products/{quote(filename)}"
    return "/static/product-placeholder.svg"


def public_products(connection, rows):
    if not rows:
        return []
    colors = {}
    for product_id, name in connection.execute(
        select(ProductColor.product_id, ProductColor.name)
        .where(ProductColor.product_id.in_([row["id"] for row in rows]))
        .order_by(ProductColor.id)
    ):
        colors.setdefault(product_id, []).append(name)
    result = []
    for row in rows:
        availability = "OUT_OF_STOCK" if row["stock"] == 0 else "LOW_STOCK" if row["stock"] <= 3 else "AVAILABLE"
        result.append(ProductResponse(
            **{key: row[key] for key in (
                "id", "sku", "name", "product_type", "description", "price", "size",
                "capacity", "stock", "characteristics", "brand",
            )},
            category=CategoryResponse(id=row["category_id"], name=row["category_name"]),
            colors=colors.get(row["id"], []), availability=availability,
            image_url=image_url(row["image_filename"]),
        ))
    return result


def product_selection():
    return select(Product.__table__, Category.name.label("category_name")).join(
        Category, Category.id == Product.category_id)


@router.get("/categories", response_model=list[CategoryResponse], summary="Listar categorias")
def categories(connection: CatalogDB):
    return [dict(row) for row in connection.execute(select(Category.id, Category.name).order_by(Category.id)).mappings()]


@router.get("/products", response_model=ProductPage, summary="Consultar produtos ativos")
def products(connection: CatalogDB, query: Annotated[ProductQuery, Query()]):
    conditions = [Product.is_active.is_(True)]
    if query.brand:
        conditions.append(func.lower(Product.brand).in_([brand.lower() for brand in query.brand]))
    if query.q is not None:
        conditions.append(or_(
            Product.name.icontains(query.q, autoescape=True),
            Product.description.icontains(query.q, autoescape=True),
            Category.name.icontains(query.q, autoescape=True),
        ))
    if query.category_id is not None:
        conditions.append(Product.category_id == query.category_id)
    if query.price_min is not None:
        conditions.append(Product.price >= query.price_min)
    if query.price_max is not None:
        conditions.append(Product.price <= query.price_max)
    for column, value in ((Product.size, query.size), (Product.product_type, query.product_type), (Product.capacity, query.capacity)):
        if value is not None:
            conditions.append(exact_text(column, value))
    if query.color is not None:
        conditions.append(select(ProductColor.id).where(
            ProductColor.product_id == Product.id, exact_text(ProductColor.name, query.color)
        ).exists())
    order = {
        "price_asc": Product.price.asc(), "price_desc": Product.price.desc(),
        "name_asc": Product.name.asc(), "name_desc": Product.name.desc(),
    }[query.sort]
    total = connection.scalar(select(func.count()).select_from(Product).join(Category).where(*conditions))
    rows = connection.execute(product_selection().where(*conditions)
        .order_by(order, Product.id.asc()).limit(query.page_size)
        .offset((query.page - 1) * query.page_size)).mappings().all()
    return ProductPage(items=public_products(connection, rows), total=total, page=query.page, page_size=query.page_size)


@router.get('/brands', response_model=list[str], summary='Listar marcas dos produtos ativos')
def brands(connection: CatalogDB):
    return list(connection.scalars(select(func.min(Product.brand)).where(Product.is_active.is_(True))
        .group_by(func.lower(Product.brand)).order_by(func.lower(Product.brand))))


@router.get("/products/{id}", response_model=ProductResponse, summary="Consultar detalhes do produto",
            responses={404: {"model": ErrorResponse, "description": "Produto inexistente ou inativo."}})
def product_detail(connection: CatalogDB, id: Annotated[int, Path(ge=1, le=9223372036854775807)]):
    row = connection.execute(product_selection().where(Product.id == id, Product.is_active.is_(True))).mappings().first()
    if row is None:
        raise HTTPException(404, detail={"code": "PRODUCT_NOT_FOUND", "message": "Produto não encontrado."})
    return public_products(connection, [row])[0]
