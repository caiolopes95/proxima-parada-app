"""Valida o catálogo por padrão; --apply exige autorização para a carga inicial."""

import argparse
from collections import Counter
from decimal import Decimal, InvalidOperation
from pathlib import Path
import re

from openpyxl import load_workbook
from sqlalchemy import insert, select, text

from app.database import project_engine, verify_connection
from app.models import Category, Product, ProductColor
from app.brands import normalize_brand

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "docs" / "Proxima_Parada_Catalogo_36_Produtos.xlsx"
HEADERS = (
    "SKU", "Nome", "Categoria menu", "Tipo de produto", "Descrição", "Preço (R$)",
    "Tamanho", "Capacidade", "Cores disponíveis", "Estoque", "Status",
    "Imagem (arquivo)", "Características", "Marca",
)
CATEGORIES = {"Malas": 5, "Mochilas": 5, "Almofadas": 4, "Carteiras": 5, "Acessórios": 17}
TYPES = {
    "ML": ("Mala", "Malas"), "MC": ("Mochila", "Mochilas"),
    "AL": ("Almofada", "Almofadas"), "MD": ("Máscara de dormir", "Almofadas"),
    "CT": ("Carteira", "Carteiras"), "DL": ("Doleira", "Carteiras"),
    "TG": ("Tag de mala", "Acessórios"), "NC": ("Nécessaire", "Acessórios"),
    "KV": ("Kit de viagem", "Acessórios"), "GT": ("Garrafa térmica", "Acessórios"),
    "OR": ("Organizador de mala", "Acessórios"), "PB": ("Power bank", "Acessórios"),
}


def validate_catalog(path=SOURCE):
    """Lê somente a planilha; não abre conexão nem escreve arquivos."""
    path = Path(path).resolve()
    if not path.is_relative_to(ROOT / "docs") or path.suffix.lower() != ".xlsx":
        raise ValueError("O catálogo deve ser um XLSX dentro de docs/.")
    workbook = load_workbook(path, read_only=True, data_only=False)
    products = []
    seen = set()
    brand_spellings = {}
    try:
        sheet = workbook["Catalogo"]
        rows = sheet.iter_rows()
        if tuple(cell.value for cell in next(rows)) != HEADERS:
            raise ValueError("Cabeçalho diferente do catálogo mestre aprovado.")
        for row_number, cells in enumerate(rows, start=2):
            values = [cell.value for cell in cells]
            if all(value is None for value in values):
                continue
            if len(values) != len(HEADERS) or any(cell.data_type == "f" for cell in cells):
                raise ValueError(f"Linha {row_number}: estrutura ou fórmula não permitida.")
            if any(value is None or (isinstance(value, str) and not value.strip()) for value in values):
                raise ValueError(f"Linha {row_number}: campo obrigatório ausente.")
            if any(not isinstance(values[i], str) for i in range(len(HEADERS)) if i not in (5, 9)):
                raise ValueError(f"Linha {row_number}: campo textual inválido.")
            sku, name, category, kind, description, raw_price, size, capacity, colors, stock, status, image, features, brand = values
            if normalize_brand(brand) != brand or not brand or len(brand) > 100:
                raise ValueError(f'Linha {row_number}: marca inválida.')
            if brand.lower() in brand_spellings and brand_spellings[brand.lower()] != brand:
                raise ValueError(f'Linha {row_number}: use a mesma grafia para uma marca já informada.')
            brand_spellings[brand.lower()] = brand
            if not re.fullmatch(r"[A-Z]{2}-[0-9]{3}", sku) or sku in seen:
                raise ValueError(f"Linha {row_number}: SKU inválido ou duplicado.")
            if TYPES.get(sku[:2]) != (kind, category):
                raise ValueError(f"Linha {row_number}: tipo/categoria incompatível com SKU.")
            try:
                price = Decimal(str(raw_price))
                valid_price = price.is_finite() and 0 < price < Decimal("10000000000")
                valid_price = valid_price and price == price.quantize(Decimal("0.01"))
            except (InvalidOperation, ValueError):
                valid_price = False
            if not valid_price:
                raise ValueError(f"Linha {row_number}: preço inválido.")
            if type(stock) is not int or not 0 <= stock <= 2147483647:
                raise ValueError(f"Linha {row_number}: estoque inválido.")
            options = [color.strip() for color in colors.split(";")]
            if any(not color or len(color) > 50 for color in options) or len(set(options)) != len(options):
                raise ValueError(f"Linha {row_number}: cores inválidas ou duplicadas.")
            if status != "Ativo" or image != f"{sku.lower()}.webp":
                raise ValueError(f"Linha {row_number}: status ou nome de imagem inesperado.")
            for value, limit in [(name, 200), (kind, 100), (size, 100), (capacity, 100), (image, 200)]:
                if len(value) > limit:
                    raise ValueError(f"Linha {row_number}: texto excede limite do modelo.")
            products.append({
                "sku": sku, "name": name, "brand": brand, "category": category, "product_type": kind,
                "description": description, "price": price.quantize(Decimal("0.01")),
                "size": size, "capacity": None if capacity == "—" else capacity,
                "colors": options, "stock": stock, "is_active": True,
                "image_filename": image, "characteristics": features,
            })
            seen.add(sku)
    finally:
        workbook.close()
    counts = Counter(product["category"] for product in products)
    if len(products) != 36 or counts != CATEGORIES:
        raise ValueError("O catálogo precisa conter os 36 produtos nas cinco categorias aprovadas.")
    return products


def catalog_matches(connection, products):
    """Compara todos os atributos da origem sem atualizar dados existentes."""
    categories = dict(connection.execute(select(Category.id, Category.name)).all())
    if not set(CATEGORIES).issubset(set(categories.values())):
        return False
    rows = connection.execute(select(Product.__table__).where(Product.sku.in_([p['sku'] for p in products]))).mappings().all()
    if len(rows) != len(products):
        return False
    colors = {}
    for product_id, name in connection.execute(
        select(ProductColor.product_id, ProductColor.name).order_by(ProductColor.id)
    ):
        colors.setdefault(product_id, []).append(name)
    expected = {product["sku"]: product for product in products}
    for row in rows:
        source = expected.get(row["sku"])
        if source is None:
            return False
        actual = {key: row[key] for key in source if key not in ("category", "colors")}
        actual["category"] = categories.get(row["category_id"])
        actual["colors"] = colors.get(row["id"], [])
        if actual != source:
            return False
    return True


def import_initial_catalog(products):
    """Carga transacional: catálogo idêntico é no-op; divergências nunca são sobrescritas."""
    engine = project_engine(migration=True)
    try:
        with engine.begin() as connection:
            verify_connection(connection, migration=True)
            connection.execute(text("SET LOCAL lock_timeout = '5s'"))
            # Serializa cargas concorrentes e bloqueia alterações durante a conferência.
            connection.execute(text(
                "LOCK TABLE proxima_parada.categories, proxima_parada.products, "
                "proxima_parada.product_colors IN SHARE ROW EXCLUSIVE MODE"
            ))
            has_data = any(connection.scalar(select(model.id).limit(1)) is not None
                           for model in (Category, Product, ProductColor))
            if has_data:
                if catalog_matches(connection, products):
                    return False
                raise ValueError("Catálogo existente difere da origem; operação cancelada sem sobrescrever registros.")
            category_ids = {}
            for name in CATEGORIES:
                category_ids[name] = connection.scalar(
                    insert(Category).values(name=name).returning(Category.id))
            for product in products:
                values = {k: v for k, v in product.items() if k not in ("category", "colors")}
                values["category_id"] = category_ids[product["category"]]
                product_id = connection.scalar(insert(Product).values(**values).returning(Product.id))
                connection.execute(insert(ProductColor), [
                    {"product_id": product_id, "name": color} for color in product["colors"]
                ])
            if not catalog_matches(connection, products):
                raise ValueError("Reconciliação da carga falhou; toda a transação será desfeita.")
        return True
    finally:
        engine.dispose()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Executa a carga inicial; requer autorização prévia.")
    args = parser.parse_args()
    try:
        products = validate_catalog()
        print(f"Catálogo validado: {len(products)} produtos; categorias: {dict(Counter(p['category'] for p in products))}")
        print(f"Estoque zero: {sum(p['stock'] == 0 for p in products)}; últimas unidades: {sum(1 <= p['stock'] <= 3 for p in products)}")
        if args.apply:
            created = import_initial_catalog(products)
            print("Carga inicial confirmada em uma única transação." if created else
                  "Catálogo já corresponde à planilha; nenhuma escrita ou duplicação executada.")
        else:
            print("Somente validação de arquivo. Nenhuma conexão ou importação executada.")
    except ValueError as exc:
        parser.exit(1, f"Validação recusada: {exc}\n")
    except Exception:
        # Não imprimir detalhes de conexão, parâmetros de inserts ou dados sensíveis.
        parser.exit(1, "Falha na operação; nenhuma carga parcial foi confirmada. Detalhes sensíveis omitidos.\n")


if __name__ == "__main__":
    main()
