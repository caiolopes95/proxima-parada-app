"""Real administration HTTP/SQL fixture; all writes stay under an outer rollback."""
import asyncio
from contextlib import asynccontextmanager
import hashlib
import json
import os
from pathlib import Path
import secrets
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend'))
from qa_database import require_disposable_database

require_disposable_database()
os.environ['JWT_SECRET'] = secrets.token_urlsafe(48)
os.environ['AUTH_ALLOWED_ORIGINS'] = 'http://localhost:5175,http://localhost:8002'
from sqlalchemy import insert, select, text, update
import uvicorn
from app.database import verify_connection
from app.main import create_app
from app import accounts, admin, catalog, orders
from app.models import Base, User
from app.security import HASHER

CONTROL = ROOT / 'tests/.tmp/admin-browser-control.json'
EVIDENCE = ROOT / 'tests/evidence/admin-ui-browser-isolation.json'
SOURCE = ROOT / 'docs/Proxima_Parada_Catalogo_36_Produtos.xlsx'
CONTROL.parent.mkdir(parents=True, exist_ok=True)
CONTROL.write_text('{"stop":false}', encoding='utf-8')
def control():
    try: return json.loads(CONTROL.read_text(encoding='utf-8'))
    except (OSError, ValueError): return {}

def snapshot(engine):
    with engine.connect() as connection, connection.begin():
        verify_connection(connection)
        connection.execute(text('SET TRANSACTION READ ONLY'))
        data = {table.name: [dict(row) for row in connection.execute(select(table).order_by(table.c.id)).mappings()]
                for table in Base.metadata.sorted_tables}
        return hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()

app = create_app(environment='development')
original_lifespan = app.router.lifespan_context
holder = {}
def write_connection():
    with holder['connection'].begin_nested(): yield holder['connection']
def read_connection(): yield holder['connection']
for dependency in [accounts.account_connection, orders.order_connection, admin.admin_connection]:
    app.dependency_overrides[dependency] = write_connection
app.dependency_overrides[catalog.catalog_connection] = read_connection
gate = asyncio.Lock()
@app.middleware('http')
async def serialize_fixture_connection(request, call_next):
    async with gate:
        # Optional role revocation applies only to the isolated fixture ADMIN.
        if control().get('revoke'):
            holder['connection'].execute(update(User).where(User.id == holder['admin_id']).values(role='CLIENTE'))
        return await call_next(request)

@asynccontextmanager
async def lifespan(application):
    async with original_lifespan(application):
        engine = application.state.catalog_engine
        before = snapshot(engine); source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
        connection = engine.connect(); transaction = connection.begin(); holder['connection'] = connection
        try:
            for role in ['ADMIN', 'CLIENTE']:
                user_id = connection.scalar(insert(User).values(first_name='Pessoa Isolada', last_name=role,
                    email=os.environ[f'FIXTURE_{role}_EMAIL'], password_hash=HASHER.hash(os.environ[f'FIXTURE_{role}_PASSWORD']),
                    role=role, cpf='11144477735').returning(User.id))
                if role == 'ADMIN': holder['admin_id'] = user_id
            yield
        finally:
            transaction.rollback(); connection.close()
            preserved = snapshot(engine) == before
            source_preserved = hashlib.sha256(SOURCE.read_bytes()).hexdigest() == source_hash
            EVIDENCE.write_text(json.dumps({'outer_transaction_rolled_back': True, 'domain_snapshot_preserved': preserved,
                'official_products_stock_and_orders_preserved': preserved, 'catalog_source_preserved': source_preserved,
                'no_permanent_admin_or_test_users': preserved, 'real_http_handlers_and_postgresql': True,
                'response_mocks': False}, indent=2), encoding='utf-8')
            if not preserved or not source_preserved: raise RuntimeError('Fixture preservation failed')
app.router.lifespan_context = lifespan

if __name__ == '__main__':
    server = uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=8002, access_log=False, log_level='critical'))
    async def run():
        async def monitor():
            while not server.should_exit:
                await asyncio.sleep(.1)
                if control().get('stop'): server.should_exit = True
        task = asyncio.create_task(monitor())
        try: await server.serve()
        finally: task.cancel()
    try: asyncio.run(run())
    except Exception:
        print('Admin browser fixture failed; sensitive details omitted.', file=sys.stderr); sys.exit(1)
