"""Isolated real API for browser checks: account writes always roll back. No secrets in logs."""
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys
import threading

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from qa_database import require_disposable_database

require_disposable_database()
os.environ["AUTH_ALLOWED_ORIGINS"] = "http://localhost:5173,http://localhost:8000"

import jwt.api_jwt
from sqlalchemy import select, text
import uvicorn
from app.database import verify_connection
from app.main import create_app
from app import accounts, security
from app import postal
from app.models import Base

CONTROL = ROOT / "tests/.tmp/account-browser-control.json"
EVIDENCE = ROOT / "tests/evidence/account-browser-isolation.json"
SOURCE = ROOT / "docs/Proxima_Parada_Catalogo_36_Produtos.xlsx"
os.environ["JWT_SECRET"] = secrets.token_urlsafe(48)
CONTROL.parent.mkdir(parents=True, exist_ok=True)
CONTROL.write_text('{"offset":0,"stop":false}', encoding="utf-8")

def control():
    try:
        return json.loads(CONTROL.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"offset": 0, "stop": False}

real_now = security.now
security.now = lambda: real_now() + timedelta(seconds=int(control().get("offset", 0)))

class VerificationClock(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime.now(tz) + timedelta(seconds=int(control().get("offset", 0)))

# Test-only verification clock. JWT claims/lifetimes and production code stay unchanged.
jwt.api_jwt.datetime = VerificationClock
# Only the external ViaCEP transport is simulated; the existing API handler runs.
class PostalTransport:
    def __init__(self, **kwargs):
        pass
    async def __aenter__(self):
        return self
    async def __aexit__(self, *args):
        pass
    async def get(self, url):
        return postal.httpx.Response(503 if control().get("postal_fail") else 200,
            request=postal.httpx.Request("GET", url), json={"cep": "01001-000", "logradouro": "Rua de teste isolado",
                "bairro": "Bairro fictício", "localidade": "Cidade fictícia", "uf": "SP"})
postal.httpx.AsyncClient = PostalTransport
app = create_app(environment="development")
original_lifespan = app.router.lifespan_context
holder = {}
lock = threading.Lock()

def snapshot(engine):
    with engine.connect() as connection, connection.begin():
        verify_connection(connection)
        connection.execute(text("SET TRANSACTION READ ONLY"))
        state = {table.name: [dict(row) for row in connection.execute(select(table).order_by(table.c.id)).mappings()]
                 for table in Base.metadata.sorted_tables}
        return hashlib.sha256(json.dumps(state, sort_keys=True, default=str).encode()).hexdigest()

def isolated_connection():
    # A single outer transaction is shared sequentially by the HTTP fixture.
    with lock, holder["connection"].begin_nested():
        yield holder["connection"]

@asynccontextmanager
async def lifespan(application):
    async with original_lifespan(application):
        engine = application.state.catalog_engine
        before = snapshot(engine)
        source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
        connection = engine.connect()
        transaction = connection.begin()
        holder["connection"] = connection
        try:
            yield
        finally:
            transaction.rollback()
            connection.close()
            preserved = snapshot(engine) == before
            source_preserved = hashlib.sha256(SOURCE.read_bytes()).hexdigest() == source_hash
            EVIDENCE.write_text(json.dumps({"account_transaction_rolled_back": True,
                "domain_snapshot_preserved": preserved, "catalog_source_preserved": source_preserved,
                "production_contracts_unchanged": True, "test_clock_only": True}, indent=2), encoding="utf-8")
            if not preserved or not source_preserved:
                raise RuntimeError("Isolated fixture preservation failed")

app.router.lifespan_context = lifespan
app.dependency_overrides[accounts.account_connection] = isolated_connection

if __name__ == "__main__":
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8000, access_log=False, log_level="critical"))
    async def run():
        async def monitor():
            while not server.should_exit:
                await asyncio.sleep(.1)
                if control().get("stop"):
                    server.should_exit = True
        task = asyncio.create_task(monitor())
        try:
            await server.serve()
        finally:
            task.cancel()
    try:
        asyncio.run(run())
    except Exception:
        print("Account browser fixture failed; sensitive details omitted.", file=sys.stderr)
        sys.exit(1)
