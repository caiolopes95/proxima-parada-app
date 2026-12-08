from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

from fastapi.testclient import TestClient
import pytest

from app import cart
from app.catalog import catalog_connection
from app.main import create_app
from test_accounts import auth_client, authorization, register

pytestmark = pytest.mark.integration


def item(reference, sku="ML-001", quantity=1, color=None):
    product = next(p for p in reference if p["sku"] == sku)
    return {"product_id": product["id"], "quantity": quantity, "color": color or product["colors"][0]}


def quote(client, items):
    return client.post("/api/v1/cart/quote", json={"items": items})


def test_guest_add_change_remove_and_empty(client, reference):
    first = item(reference)
    assert quote(client, [first]).status_code == 200
    changed = quote(client, [{**first, "quantity": 2}, item(reference, "AL-001")]).json()
    assert len(changed["items"]) == 2 and changed["items"][0]["quantity"] == 2
    removed = quote(client, [item(reference, "AL-001")]).json()
    assert len(removed["items"]) == 1
    empty = quote(client, []).json()
    assert empty["total"] == "0.00" and not empty["can_proceed"] and not empty["stock_reserved"]


def test_decimal_prices_are_official(client, reference):
    response = quote(client, [item(reference, "TG-001", 3), item(reference, "AL-001", 2)])
    assert response.status_code == 200
    body = response.json()
    assert body["subtotal"] == body["total"] == "199.50"
    assert body["shipping_total"] == "0.00" and body["currency"] == "BRL"
    assert [p["line_total"] for p in body["items"]] == ["59.70", "139.80"]
    assert response.headers["cache-control"] == "no-store"


def test_duplicates_consolidate_after_color_normalization(client, reference):
    first = item(reference, quantity=2)
    body = quote(client, [first, {**first, "quantity": 3, "color": first["color"].lower()}]).json()
    assert len(body["items"]) == 1 and body["items"][0]["quantity"] == 5
    assert body["items"][0]["size"] == "Mini" and body["total"] == "999.50"


def test_stock_aggregates_across_colors(client, reference):
    product = next(p for p in reference if p["sku"] == "ML-001")
    first = item(reference, quantity=7, color=product["colors"][0])
    second = item(reference, quantity=6, color=product["colors"][1])
    response = quote(client, [first, second])
    assert response.status_code == 409 and response.json()["error"]["code"] == "INSUFFICIENT_STOCK"


def test_exact_stock_limit_and_color_preserved(client, reference):
    product = next(p for p in reference if p["sku"] == "ML-001")
    response = quote(client, [item(reference, quantity=product["stock"], color="Azul")])
    assert response.status_code == 200 and response.json()["items"][0]["color"] == "Azul"
    assert quote(client, [item(reference, quantity=product["stock"] + 1)]).status_code == 409


def test_color_rules(client, reference):
    first = item(reference)
    for color, code in [(None, "COLOR_REQUIRED"), ("Não existe", "INVALID_COLOR")]:
        response = quote(client, [{**first, "color": color}])
        assert response.status_code == 409 and response.json()["error"]["code"] == code
    single = item(reference, "NC-002"); single.pop("color")
    assert quote(client, [single]).json()["items"][0]["color"] == "Transparente"


@pytest.mark.parametrize("quantity", [0, -1, 1.5, "2", True, 2147483648])
def test_invalid_quantities(client, reference, quantity):
    assert quote(client, [item(reference, quantity=quantity)]).status_code == 422


@pytest.mark.parametrize("field,value", [("price", "0.01"), ("stock", 999), ("line_total", "0.01"), ("size", "Grande"), ("user_id", 1)])
def test_browser_cannot_supply_authoritative_fields(client, reference, field, value):
    assert quote(client, [{**item(reference), field: value}]).status_code == 422


@pytest.mark.parametrize("sku", ["MC-005", "CT-004", "TG-002", "GT-005"])
def test_out_of_stock(client, reference, sku):
    response = quote(client, [item(reference, sku)])
    assert response.status_code == 409 and response.json()["error"]["code"] == "OUT_OF_STOCK"


def test_missing_product(client):
    response = quote(client, [{"product_id": 9223372036854775807, "quantity": 1}])
    assert response.status_code == 409 and response.json()["error"]["code"] == "PRODUCT_UNAVAILABLE"


def test_inactive_product_is_rejected_without_changing_catalog(client):
    class Result:
        def __init__(self, rows): self.rows = rows
        def mappings(self): return self
        def __iter__(self): return iter(self.rows)
    class InactiveConnection:
        def __init__(self): self.calls = 0
        def execute(self, statement):
            self.calls += 1
            return Result([{"id": 1, "is_active": False}] if self.calls == 1 else [])
    client.app.dependency_overrides[catalog_connection] = lambda: InactiveConnection()
    response = quote(client, [{"product_id": 1, "quantity": 1, "color": "Preto"}])
    assert response.status_code == 409 and response.json()["error"]["code"] == "PRODUCT_UNAVAILABLE"


def test_request_boundaries(client, reference):
    assert quote(client, [item(reference)] * 101).status_code == 422
    assert client.post("/api/v1/cart/quote", json={"items": [], "total": "0.01"}).status_code == 422
    for id in (0, -1, True, "1", 9223372036854775808):
        assert quote(client, [{"product_id": id, "quantity": 1}]).status_code == 422


def test_login_preserves_quote_without_merging(auth_client, reference):
    lines = [item(reference, quantity=2)]
    before = quote(auth_client, lines).json()
    assert auth_client.post("/api/v1/cart/checkout-access", json={"items": lines}).status_code == 401
    session = register(auth_client)
    assert quote(auth_client, lines).json() == before
    response = auth_client.post("/api/v1/cart/checkout-access", json={"items": lines}, headers=authorization(session))
    assert response.status_code == 200 and response.json() == before
    assert auth_client.post("/api/v1/cart/checkout-access", json={"items": []}, headers=authorization(session)).status_code == 409


def test_simultaneous_quotes_do_not_reserve_last_unit(reference):
    lines = [item(reference, "CT-003")]
    def request(_):
        with TestClient(create_app(environment="development")) as client:
            response = quote(client, lines)
            return response.status_code, response.json()
    with ThreadPoolExecutor(max_workers=4) as executor:
        responses = list(executor.map(request, range(4)))
    assert all(status == 200 and body["items"][0]["stock"] == 1 and not body["stock_reserved"] for status, body in responses)
    assert all(body == responses[0][1] for _, body in responses)
