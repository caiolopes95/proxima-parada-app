from decimal import Decimal
import unicodedata

from fastapi import Request
from fastapi.testclient import TestClient
import pytest
import sqlalchemy as sa

from app import catalog
from app.main import create_app
from app.database import database_url
from reference_catalog import reference_source

pytestmark = pytest.mark.integration
LEGACY_SKUS = (
    "ML-001 ML-002 ML-003 ML-004 ML-005 MC-001 MC-002 MC-003 MC-004 MC-005 "
    "AL-001 AL-002 MD-001 MD-002 CT-001 CT-002 CT-003 CT-004 DL-001 TG-001 TG-002 "
    "NC-001 NC-002 NC-003 KV-001 GT-001 GT-002 GT-003 GT-004 GT-005 OR-001 OR-002 "
    "OR-003 PB-001 PB-002 PB-003"
).split()
SKUS = [product['sku'] for product in reference_source()]


def result(client, **params):
    response = client.get("/api/v1/products", params={"page_size": 100, **params})
    assert response.status_code == 200, response.text
    return response.json()


def assert_skus(page, expected):
    assert page["total"] == len(expected)
    assert {item["sku"] for item in page["items"]} == set(expected)
    assert len(page["items"]) == len(expected)


def name_key(product):
    # Oráculo independente para os nomes portugueses deste catálogo, sem ordenar
    # pela resposta da API ou reutilizar suas expressões SQL.
    return "".join(c for c in unicodedata.normalize("NFKD", product["name"].casefold()) if not unicodedata.combining(c))


def test_categories(client, reference):
    response = client.get("/api/v1/categories")
    assert response.status_code == 200
    categories = response.json()
    assert len(categories) == len({p['category'] for p in reference})
    assert {c["name"] for c in categories} == {p["category"] for p in reference}
    assert categories == sorted(categories, key=lambda c: c["id"])
    assert all(set(c) == {"id", "name"} for c in categories)


def test_default_page(client, reference):
    response = client.get("/api/v1/products")
    assert response.status_code == 200
    page = response.json()
    assert set(page) == {"items", "total", "page", "page_size"}
    assert (page["total"], page["page"], page["page_size"], len(page["items"])) == (len(reference), 1, 20, min(20, len(reference)))
    assert [p["sku"] for p in page["items"]] == [p["sku"] for p in sorted(reference, key=name_key)[:20]]


@pytest.mark.parametrize("size,page", [(1, 1), (100, 1), (20, 2), (20, 3), (100, 2147483647)])
def test_page_boundaries(client, reference, size, page):
    expected = min(size, max(0, len(reference) - (page - 1) * size))
    data = result(client, page_size=size, page=page)
    assert data["total"] == len(reference)
    assert data["page"] == page and data["page_size"] == size
    assert len(data["items"]) == expected


def test_pages_are_complete_stable_and_disjoint(client):
    seen = []
    for number in range(1, (len(SKUS) + 6) // 7 + 1):
        first = result(client, page_size=7, page=number, sort="price_asc")
        assert first == result(client, page_size=7, page=number, sort="price_asc")
        seen.extend(p["sku"] for p in first["items"])
    assert len(seen) == len(set(seen)) == len(SKUS)
    assert set(seen) == set(SKUS)


@pytest.mark.parametrize("order", ["price_asc", "price_desc", "name_asc", "name_desc"])
def test_sorting(client, reference, order):
    if order.startswith("price"):
        expected = sorted(reference, key=lambda p: ((-p["price"] if order == "price_desc" else p["price"]), p["id"]))
    else:
        expected = sorted(reference, key=name_key, reverse=order == "name_desc")
    page = result(client, sort=order)
    assert [p["sku"] for p in page["items"]] == [p["sku"] for p in expected]


@pytest.mark.parametrize("sku", SKUS)
def test_details_match_every_source_attribute(client, reference, sku):
    source = next(p for p in reference if p["sku"] == sku)
    response = client.get(f"/api/v1/products/{source['id']}")
    assert response.status_code == 200
    product = response.json()
    assert set(product) == {"id", "sku", "name", "brand", "category", "product_type", "description", "price", "size", "capacity", "colors", "stock", "availability", "image_url", "characteristics"}
    for field in ("id", "sku", "name", "brand", "product_type", "description", "size", "capacity", "colors", "stock", "characteristics"):
        assert product[field] == source[field]
    assert product["price"] == format(source["price"], ".2f")
    assert product["category"] == {"id": source["category_id"], "name": source["category"]}
    assert product["availability"] == ("OUT_OF_STOCK" if source["stock"] == 0 else "LOW_STOCK" if source["stock"] <= 3 else "AVAILABLE")
    assert product["image_url"] == "/static/product-placeholder.svg"


def test_list_and_details_have_same_contract(client):
    for product in result(client)["items"]:
        assert client.get(f"/api/v1/products/{product['id']}").json() == product


@pytest.mark.parametrize("query,expected", [
    ("APOIAR O PESCOÇO", ["AL-001"]), ("  apoiar o pescoço  ", ["AL-001"]),
    ("MÁSCARA", ["MD-001", "MD-002"]),
    ("compacta dobrável", ["MC-005"]), ("sem correspondencia inexistente", []),
    ("%", []), ("_", []), ("' OR 1=1 --", []), ("/", []),
])
def test_search_is_literal_and_case_insensitive(client, query, expected):
    assert_skus(result(client, q=query), expected)


@pytest.mark.parametrize("query", ["mala", "MALA", "MaLa"])
def test_search_matches_name_description_and_category(client, reference, query):
    expected = [p["sku"] for p in reference if "mala" in (p["name"] + " " + p["description"] + " " + p["category"]).lower()]
    assert_skus(result(client, q=query), expected)


def test_search_category_contract(client, reference):
    assert_skus(result(client, q="ACESSÓRIOS"), [p["sku"] for p in reference if p["category"] == "Acessórios"])


@pytest.mark.parametrize('category,count', sorted(__import__('collections').Counter(p['category'] for p in reference_source()).items()))
def test_each_category(client, reference, category, count):
    category_id = next(p["category_id"] for p in reference if p["category"] == category)
    page = result(client, category_id=category_id)
    assert page["total"] == count
    assert all(p["category"] == {"id": category_id, "name": category} for p in page["items"])


@pytest.mark.parametrize("params,expected", [
    ({"price_min": "19.90", "price_max": "19.90"}, ["TG-001"]),
    ({"price_min": "749.90", "price_max": "749.90"}, ["ML-005"]),
    ({"price_min": "0", "price_max": "0"}, []),
    ({"price_min": "750"}, []),
    ({"price_max": "19.89"}, []),
    ({"category_id": 9223372036854775807}, []),
    ({"size": "inexistente"}, []),
    ({"capacity": "500 mL"}, ["GT-001"]),
    ({"capacity": "500 ml"}, ["GT-001"]),
    ({"capacity": "%"}, []),
    ({"color": "%"}, []),
    ({"product_type": "máscara de dormir"}, ["MD-001", "MD-002"]),
])
def test_filter_boundaries(client, params, expected):
    assert_skus(result(client, **params), expected)


@pytest.mark.parametrize("key,value,source_key", [("color", "azul", "colors"), ("size", "ÚNICO", "size"), ("product_type", "MALA", "product_type")])
def test_exact_attribute_filters(client, reference, key, value, source_key):
    expected = [p["sku"] for p in reference if (value.casefold() in [c.casefold() for c in p["colors"]] if source_key == "colors" else value.casefold() == p[source_key].casefold())]
    assert_skus(result(client, **{key: value}), expected)


def test_all_filters_combine_and_keep_pagination(client, reference):
    malas = next(p["category_id"] for p in reference if p["category"] == "Malas")
    params = dict(category_id=malas, q="viagens", price_min="200", price_max="600", size="grande", color="azul", product_type="mala", capacity="90 l", sort="price_desc", page_size=1)
    assert_skus(result(client, **params), ["ML-004"])
    assert result(client, **params, page=2)["items"] == []
    assert_skus(result(client, **{**params, "color": "rosa"}), [])


def test_out_of_stock_and_low_stock_remain_public(client, reference):
    items = result(client)["items"]
    assert {p["sku"] for p in items if p["availability"] == "OUT_OF_STOCK"} == {"MC-005", "CT-004", "TG-002", "GT-005"}
    assert {p["sku"] for p in items if p["availability"] == "LOW_STOCK"} == {"ML-005", "MC-004", "MD-001", "CT-003", "GT-003", "OR-003", "PB-003"}
    assert sum(p["stock"] for p in items) == sum(p['stock'] for p in reference)


@pytest.mark.parametrize("params", [
    {"page": 0}, {"page": -1}, {"page": "abc"}, {"page": 2147483648},
    {"page_size": 0}, {"page_size": 101}, {"page_size": "1.5"},
    {"category_id": 0}, {"category_id": -1}, {"category_id": "abc"}, {"category_id": 9223372036854775808},
    {"price_min": "-0.01"}, {"price_max": "-1"}, {"price_min": "abc"},
    {"price_min": "NaN"}, {"price_max": "Infinity"}, {"price_min": "0.001"},
    {"price_max": "10000000000"}, {"price_min": "200", "price_max": "100"},
    {"sort": "stock_desc"}, {"q": ""}, {"q": "   "}, {"q": "x" * 201},
    {"size": ""}, {"size": "x" * 101}, {"color": "x" * 51},
    {"capacity": "x" * 101}, {"product_type": "x" * 101}, {"unexpected": "not-echoed"},
])
def test_invalid_queries_return_uniform_errors(client, params):
    response = client.get("/api/v1/products", params=params)
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert error["fields"]
    assert all(set(field) == {"field", "message"} for field in error["fields"])
    assert "not-echoed" not in response.text and "postgresql" not in response.text


@pytest.mark.parametrize("product_id", ["0", "-1", "abc", "9223372036854775808"])
def test_invalid_detail_id(client, product_id):
    response = client.get(f"/api/v1/products/{product_id}")
    assert response.status_code == 422
    assert response.json()["error"]["fields"][0]["field"] == "id"


def test_nonexistent_product(client):
    response = client.get("/api/v1/products/9223372036854775807")
    assert response.status_code == 404
    assert response.json() == {"error": {"code": "PRODUCT_NOT_FOUND", "message": "Produto não encontrado.", "fields": []}}


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_catalog_does_not_accept_writes(client, method):
    response = getattr(client, method)("/api/v1/products")
    assert response.status_code == 405
    assert response.json()["error"]["code"] == "HTTP_405"


def test_swagger_openapi_and_placeholder(client):
    assert client.get("/docs").status_code == 200
    response = client.get("/openapi.json")
    assert response.status_code == 200
    schema = response.json()
    assert {"/api/v1/categories", "/api/v1/products", "/api/v1/products/{id}"} <= set(schema["paths"])
    params = {p["name"] for p in schema["paths"]["/api/v1/products"]["get"]["parameters"]}
    assert params == {"q", "category_id", "price_min", "price_max", "size", "color", "product_type", "capacity", "brand", "sort", "page", "page_size"}
    assert "422" in schema["paths"]["/api/v1/products"]["get"]["responses"]
    assert "MIGRATION_DATABASE_URL" not in response.text
    placeholder = client.get("/static/product-placeholder.svg")
    assert placeholder.status_code == 200 and "image/svg+xml" in placeholder.headers["content-type"]
    assert client.get("/redoc").status_code == 404


def test_docs_disabled_outside_development(monkeypatch):
    monkeypatch.setenv('AUTH_ALLOWED_ORIGINS', 'https://localhost:5173,https://localhost:8000')
    with TestClient(create_app(environment="production")) as client:
        for path in ("/docs", "/openapi.json", "/redoc"):
            assert client.get(path).status_code == 404
        assert client.get("/api/v1/categories").status_code == 200


def test_invalid_environment_fails_closed():
    with pytest.raises(ValueError, match="APP_ENV"):
        create_app(environment="invalid")


def test_requests_use_app_and_readonly_transactions(client):
    observed = {}

    def inspect_connection(request: Request):
        generator = catalog.catalog_connection(request)
        connection = next(generator)
        try:
            observed["identity"] = connection.execute(sa.text(
                "SELECT current_user, current_database(), current_schema(), current_setting('transaction_read_only')"
            )).one()
            yield connection
        finally:
            generator.close()

    client.app.dependency_overrides[catalog.catalog_connection] = inspect_connection
    assert client.get("/api/v1/categories").status_code == 200
    url = database_url()
    assert tuple(observed["identity"]) == (url.username, url.database, "proxima_parada", "on")


def test_database_failure_is_sanitized(client, monkeypatch):
    def fail():
        raise sa.exc.OperationalError("sensitive-sql", {"secret": "not-echoed"}, Exception("private-diagnostic"))

    monkeypatch.setattr(client.app.state.catalog_engine, "connect", fail)
    response = client.get("/api/v1/products")
    assert response.status_code == 503
    assert response.json() == {"error": {"code": "CATALOG_UNAVAILABLE", "message": "Catálogo temporariamente indisponível.", "fields": []}}
    assert "sensitive" not in response.text and "private" not in response.text


def test_wrong_connection_identity_is_refused(client, monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("private-diagnostic")

    monkeypatch.setattr(catalog, "verify_connection", fail)
    assert client.get("/api/v1/categories").status_code == 503


def test_unsafe_runtime_privileges_are_refused(client, monkeypatch):
    original = sa.Connection.scalar

    def unsafe(self, statement, *args, **kwargs):
        if str(statement).startswith("SELECT has_database_privilege"):
            return True
        return original(self, statement, *args, **kwargs)

    monkeypatch.setattr(sa.Connection, "scalar", unsafe)
    assert client.get("/api/v1/categories").status_code == 503


@pytest.mark.parametrize("filename", ["../private.webp", "folder\\private.webp", "not-an-image.txt", "missing.webp"])
def test_image_paths_fall_back_safely(filename):
    assert catalog.image_url(filename) == "/static/product-placeholder.svg"


def test_local_image_is_used_when_available(monkeypatch):
    expected = catalog.STATIC_ROOT / "products" / "example.webp"
    monkeypatch.setattr(catalog.FilePath, "is_file", lambda path: path == expected)
    assert catalog.image_url("example.webp") == "/static/products/example.webp"
