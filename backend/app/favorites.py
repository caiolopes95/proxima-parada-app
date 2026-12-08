"""Favoritos do principal autenticado; sem movimentação ou reserva de estoque."""
from typing import Annotated
from fastapi import APIRouter, Depends, Path, Response
from sqlalchemy import delete, select, text
from sqlalchemy.dialects.postgresql import insert
from app.accounts import DB, Principal, csrf, fail
from app.catalog import product_selection, public_products
from app.models import Favorite, Product
from app.schemas import ErrorResponse, ProductResponse

router = APIRouter(prefix='/api/v1/favorites', tags=['Favoritos'], responses={
    code: {'model': ErrorResponse} for code in (401,403,404,422,503)
})
ProductID = Annotated[int, Path(ge=1, le=9223372036854775807)]


@router.get('', response_model=list[ProductResponse], summary='Listar favoritos ativos do próprio usuário')
def favorites(user: Principal, connection: DB):
    rows = connection.execute(product_selection().join(Favorite, Favorite.product_id == Product.id)
        .where(Favorite.user_id == user['id'], Product.is_active.is_(True))
        .order_by(Favorite.created_at.desc(), Favorite.id.desc())).mappings().all()
    return public_products(connection, rows)


@router.put('/{product_id}', status_code=204, dependencies=[Depends(csrf)], summary='Adicionar favorito próprio, idempotente')
def add_favorite(product_id: ProductID, user: Principal, connection: DB):
    connection.execute(text("SET LOCAL lock_timeout = '5s'"))
    product = connection.scalar(select(Product.id).where(Product.id == product_id, Product.is_active.is_(True)).with_for_update(read=True))
    if product is None:
        fail(404, 'PRODUCT_NOT_FOUND', 'Produto não encontrado ou desativado.')
    connection.execute(insert(Favorite).values(user_id=user['id'], product_id=product_id)
        .on_conflict_do_nothing(index_elements=[Favorite.user_id, Favorite.product_id]))
    return Response(status_code=204)


@router.delete('/{product_id}', status_code=204, dependencies=[Depends(csrf)], summary='Remover favorito próprio, idempotente')
def remove_favorite(product_id: ProductID, user: Principal, connection: DB):
    connection.execute(delete(Favorite).where(Favorite.user_id == user['id'], Favorite.product_id == product_id))
    return Response(status_code=204)
