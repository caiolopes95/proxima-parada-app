"""Real API fixture for EST regressions: outer rollback, own XT stock, controlled clock/transport."""
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from decimal import Decimal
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
os.environ['AUTH_ALLOWED_ORIGINS'] = 'http://localhost:5176,http://localhost:8003'
import jwt.api_jwt
from sqlalchemy import select, insert, text, update
import uvicorn
from app.database import verify_connection
from app.main import create_app
from app import accounts, catalog, orders, security
from app.models import Base, Category, Product, ProductColor

CONTROL = ROOT / 'tests/.tmp/stabilization-fixes-control.json'
EVIDENCE = ROOT / 'tests/evidence/stabilization-fixes-browser-isolation.json'
SOURCE = ROOT / 'docs/Proxima_Parada_Catalogo_36_Produtos.xlsx'
CONTROL.parent.mkdir(parents=True, exist_ok=True)
CONTROL.write_text('{"stop":false,"offset":0}', encoding='utf-8')
def control():
    try: return json.loads(CONTROL.read_text(encoding='utf-8'))
    except (OSError, ValueError): return {}

# Test process only: real JWT claims/validation and session SQL, without waiting 30 minutes.
real_now = security.now
security.now = lambda: real_now() + timedelta(seconds=int(control().get('offset', 0)))
class VerificationClock(datetime):
    @classmethod
    def now(cls, tz=None): return datetime.now(tz) + timedelta(seconds=int(control().get('offset', 0)))
jwt.api_jwt.datetime = VerificationClock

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
app.dependency_overrides[accounts.account_connection] = write_connection
app.dependency_overrides[orders.order_connection] = write_connection
app.dependency_overrides[catalog.catalog_connection] = read_connection
gate = asyncio.Lock()
@app.middleware('http')
async def isolated_transport(request, call_next):
    async with gate:
        settings = control()
        stock = settings.pop('restore_stock', None)
        if request.method == 'POST' and request.url.path == '/api/v1/orders':
            stock = settings.pop('order_stock', stock)
        if stock is not None:
            # A real concurrent availability change, exclusively on this rollback fixture's product.
            if not isinstance(stock, int) or not 0 <= stock <= 50: raise RuntimeError('Invalid fixture stock')
            holder['connection'].execute(update(Product).where(Product.id == holder['product_id']).values(stock=stock))
            CONTROL.write_text(json.dumps(settings), encoding='utf-8')
        response = await call_next(request)
        if request.method == 'POST' and request.url.path == '/api/v1/orders' and settings.get('delay_order'):
            settings['delay_order'] = False; CONTROL.write_text(json.dumps(settings), encoding='utf-8')
            await asyncio.sleep(12)  # The actual order response is delayed after SQL, never replaced.
        return response

@asynccontextmanager
async def lifespan(application):
    async with original_lifespan(application):
        engine = application.state.catalog_engine
        before = snapshot(engine); source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
        connection = engine.connect(); transaction = connection.begin(); holder['connection'] = connection
        try:
            category = connection.scalar(select(Category.id).order_by(Category.id).limit(1))
            used = set(connection.scalars(select(Product.sku)))
            sku = next(f'XT-{n:03d}' for n in range(1000) if f'XT-{n:03d}' not in used)
            holder['product_id'] = connection.scalar(insert(Product).values(sku=sku, brand='Marca Fixture', name='Fixture Estabilizacao Isolada',
                category_id=category, product_type='Fixture', description='Produto temporário exclusivo das regressões EST',
                price=Decimal('19.90'), size='Único', capacity=None, stock=50, is_active=True,
                image_filename=f'{sku.lower()}.webp', characteristics='Fixture temporária').returning(Product.id))
            connection.execute(insert(ProductColor), [{'product_id': holder['product_id'], 'name': name} for name in ['Preto', 'Azul']])
            yield
        finally:
            transaction.rollback(); connection.close()
            preserved = snapshot(engine) == before
            source_preserved = hashlib.sha256(SOURCE.read_bytes()).hexdigest() == source_hash
            EVIDENCE.write_text(json.dumps({'outer_transaction_rolled_back': True, 'domain_snapshot_preserved': preserved,
                'official_products_stock_users_and_orders_preserved': preserved, 'catalog_source_preserved': source_preserved,
                'real_handlers_and_postgresql': True, 'response_mocks': False,
                'controlled_transport_clock_and_fixture_stock_only': True}, indent=2), encoding='utf-8')
            if not preserved or not source_preserved: raise RuntimeError('Fixture preservation failed')
app.router.lifespan_context = lifespan

if __name__ == '__main__':
    server = uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=8003, access_log=False, log_level='critical'))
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
        print('Stabilization fixture failed; sensitive details omitted.', file=sys.stderr); sys.exit(1)
