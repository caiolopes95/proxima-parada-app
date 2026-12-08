"""Carga aditiva da categoria Escolar aprovada; sem atualizar o catálogo existente."""
import argparse
import json
from pathlib import Path

from sqlalchemy import insert, select
from app.admin_schemas import ProductCreate
from app.database import project_engine, verify_connection
from app.models import Category, Product, ProductColor

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'docs/catalogo-escolar.json'


def apply_catalog():
    data = json.loads(SOURCE.read_text(encoding='utf-8'))
    products = data['products']
    if data['category'] != 'Escolar' or len(products) != 9 or {
        p['sku'] for p in products
    } != {f'ES-{i:03d}' for i in range(1, 10)}:
        raise ValueError('Carga diferente dos nove produtos escolares aprovados.')
    engine = project_engine(migration=True)
    try:
        with engine.begin() as connection:
            verify_connection(connection, migration=True)
            tables = [Category.__table__, Product.__table__, ProductColor.__table__]
            before = {t.name: [dict(r) for r in connection.execute(select(t).order_by(t.c.id)).mappings()] for t in tables}
            category_id = connection.scalar(select(Category.id).where(Category.name == 'Escolar'))
            if category_id is None:
                category_id = connection.scalar(insert(Category).values(name='Escolar').returning(Category.id))
            created = []
            for product in products:
                values = ProductCreate(**{k: v for k, v in product.items() if k != 'prompt'}, category_id=category_id).model_dump()
                colors = values.pop('colors')
                existing = connection.execute(select(Product.__table__).where(Product.sku == values['sku'])).mappings().first()
                if existing:
                    existing_colors = list(connection.scalars(select(ProductColor.name).where(ProductColor.product_id == existing['id']).order_by(ProductColor.id)))
                    if any(existing[k] != v for k, v in values.items()) or existing_colors != colors:
                        raise ValueError('SKU escolar já existe com dados diferentes; nenhuma atualização autorizada.')
                    continue
                product_id = connection.scalar(insert(Product).values(**values).returning(Product.id))
                connection.execute(insert(ProductColor), [{'product_id': product_id, 'name': color} for color in colors])
                created.append(values['sku'])
            # Compara integralmente todas as linhas que já existiam antes da carga.
            for table in tables:
                original_ids = [row['id'] for row in before[table.name]]
                after = [dict(r) for r in connection.execute(select(table).where(table.c.id.in_(original_ids)).order_by(table.c.id)).mappings()]
                if after != before[table.name]:
                    raise ValueError('Dados anteriores divergiram; transação cancelada.')
        return {'category_id': category_id, 'created_skus': created, 'previous_rows_preserved': True}
    finally:
        engine.dispose()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    if args.apply:
        print(json.dumps(apply_catalog()))
    else:
        print('Somente planejamento. Use --apply para executar a carga aditiva aprovada.')
