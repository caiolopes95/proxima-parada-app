from contextlib import asynccontextmanager
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from app.catalog import STATIC_ROOT, router
from app.database import project_engine
from app.errors import register_error_handlers
from app.accounts import router as accounts_router
from app.postal import router as postal_router
from app.security import AuthSettings
from app.cart import router as cart_router
from app.orders import router as orders_router
from app.admin import router as admin_router
from app.favorites import router as favorites_router


def create_app(*, environment=None):
    if os.getenv('APP_ENV', 'development') == 'development':
        load_dotenv(Path(__file__).resolve().parents[1] / '.env')
    environment = environment or os.getenv("APP_ENV", "development")
    if environment not in ("development", "qa", "production"):
        raise ValueError("APP_ENV deve ser development, qa ou production.")

    @asynccontextmanager
    async def lifespan(application):
        # Nunca consultar MIGRATION_DATABASE_URL no runtime.
        application.state.auth = AuthSettings.load(environment)
        engine = project_engine()
        application.state.catalog_engine = engine
        try:
            yield
        finally:
            engine.dispose()

    development = environment == "development"
    application = FastAPI(
        title="Próxima Parada — API",
        version="0.7.0",
        description="Catálogo, contas, checkout simulado e administração restrita a ADMIN. Sem pagamentos reais.",
        docs_url="/docs" if development else None,
        openapi_url="/openapi.json" if development else None,
        redoc_url=None,
        lifespan=lifespan,
    )
    register_error_handlers(application)
    application.include_router(router)
    application.include_router(accounts_router)
    application.include_router(postal_router)
    application.include_router(cart_router)
    application.include_router(orders_router)
    application.include_router(admin_router)
    application.include_router(favorites_router)
    # Configuração validada por AuthSettings; não permitir wildcard com cookies.
    scheme = "http" if environment == "development" else "https"
    origins = os.getenv("AUTH_ALLOWED_ORIGINS", f"{scheme}://localhost:5173,{scheme}://localhost:8000")
    application.add_middleware(CORSMiddleware, allow_origins=[v.strip() for v in origins.split(",")],
                               allow_credentials=True, allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                               allow_headers=["Authorization", "Content-Type", "X-CSRF-Protection", "Idempotency-Key"])
    @application.middleware("http")
    async def account_no_store(request, call_next):
        response = await call_next(request)
        if request.url.path.startswith(("/api/v1/auth/", "/api/v1/addresses", "/api/v1/orders", "/api/v1/checkout/", "/api/v1/admin/", "/api/v1/favorites")):
            response.headers["Cache-Control"] = "no-store"
        return response
    application.mount("/static", StaticFiles(directory=STATIC_ROOT), name="static")
    return application


app = create_app()
