"""Fixtures de leitura: sem create_all, seeds, migrações ou acesso owner."""

import hashlib
import json

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select, text

from app.database import project_engine, verify_connection
from app.models import Base, Category, Product
from qa_database import require_disposable_database
from scripts.import_catalog import SOURCE, validate_catalog
from reference_catalog import reference_source


def pytest_sessionstart(session):
    try:
        require_disposable_database()
    except RuntimeError as error:
        pytest.exit(str(error), returncode=2)


@pytest.hookimpl(wrapper=True)
def pytest_runtest_makereport(item, call):
    report = yield
    if report.failed and any(name in item.nodeid for name in ("test_accounts", "test_cart", "test_orders", "test_admin")):
        # Pytest introspection pode imprimir Authorization/body de uma asserção
        # mal-sucedida. Nunca persistir esses valores no terminal ou JUnit.
        kind = call.excinfo.typename if call.excinfo else "Failure"
        report.longrepr = f"{item.nodeid}: {kind}. Detalhes de autenticação omitidos."
        report.sections = []
    return report


def snapshot():
    engine = project_engine()
    try:
        with engine.connect() as connection, connection.begin():
            connection.execute(text("SET TRANSACTION READ ONLY"))
            verify_connection(connection)
            data = {
                table.name: [dict(row) for row in connection.execute(select(table).order_by(table.c.id)).mappings()]
                for table in Base.metadata.sorted_tables
            }
            return hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()
    finally:
        engine.dispose()


@pytest.fixture(scope="session", autouse=True)
def preserve_data_and_source():
    before = snapshot()
    source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    yield
    assert snapshot() == before, "A execução alterou dados do banco."
    assert hashlib.sha256(SOURCE.read_bytes()).hexdigest() == source_hash, "A planilha foi alterada."


@pytest.fixture(scope="session")
def reference():
    source = reference_source()
    engine = project_engine()
    try:
        with engine.connect() as connection, connection.begin():
            connection.execute(text("SET TRANSACTION READ ONLY"))
            verify_connection(connection)
            ids = dict(connection.execute(select(Product.sku, Product.id)).all())
            categories = dict(connection.execute(select(Category.name, Category.id)).all())
    finally:
        engine.dispose()
    assert {p['sku'] for p in source} == set(ids)
    return [{**product, "id": ids[product["sku"]], "category_id": categories[product["category"]]} for product in source]


@pytest.fixture
def client():
    from app.main import create_app

    with TestClient(create_app(environment="development")) as test_client:
        yield test_client
