"""Erros públicos uniformes, sem SQL, valores de entrada ou URLs de conexão."""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException


class CatalogConnectionError(Exception):
    pass


def error_response(status, code, message, fields=None, headers=None):
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message, "fields": fields or []}},
        headers=headers,
    )


async def validation_error(request: Request, exc: RequestValidationError):
    fields = []
    messages = {
        "extra_forbidden": "Parâmetro não permitido.",
        "price_range": "price_min deve ser menor ou igual a price_max.",
        "literal_error": "Opção inválida.",
        "string_too_short": "O texto não pode estar vazio.",
        "string_too_long": "O texto excede o tamanho permitido.",
        "greater_than_equal": "Valor abaixo do mínimo permitido.",
        "less_than_equal": "Valor acima do máximo permitido.",
    }
    for error in exc.errors():
        location = error["loc"]
        field = ".".join(str(part) for part in location[1:]) or str(location[0])
        if error["type"] == "price_range":
            field = "price_max"
        fields.append({"field": field, "message": messages.get(error["type"], "Valor inválido para este parâmetro.")})
    return error_response(422, "VALIDATION_ERROR", "Parâmetros da requisição inválidos.", fields)


async def http_error(request: Request, exc: HTTPException):
    if isinstance(exc.detail, dict):
        code, message = exc.detail["code"], exc.detail["message"]
    else:
        code = f"HTTP_{exc.status_code}"
        message = {404: "Recurso não encontrado.", 405: "Método não permitido."}.get(exc.status_code, "Requisição recusada.")
    return error_response(exc.status_code, code, message, headers=exc.headers)


async def catalog_unavailable(request: Request, exc: Exception):
    if request.url.path.startswith('/api/v1/admin/'):
        return error_response(503, 'ADMIN_UNAVAILABLE', 'Administração temporariamente indisponível.')
    if request.url.path.startswith(("/api/v1/orders", "/api/v1/checkout/")):
        return error_response(503, "ORDER_UNAVAILABLE", "Serviço de pedidos temporariamente indisponível.")
    if request.url.path.startswith(("/api/v1/auth/", "/api/v1/addresses")):
        return error_response(503, "ACCOUNT_UNAVAILABLE", "Serviço de contas temporariamente indisponível.")
    return error_response(503, "CATALOG_UNAVAILABLE", "Catálogo temporariamente indisponível.")


def register_error_handlers(app):
    app.add_exception_handler(RequestValidationError, validation_error)
    app.add_exception_handler(HTTPException, http_error)
    app.add_exception_handler(SQLAlchemyError, catalog_unavailable)
    app.add_exception_handler(CatalogConnectionError, catalog_unavailable)
