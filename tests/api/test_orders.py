"""Pedidos sobre fixtures próprias: rollback comum e concorrência real com limpeza restrita."""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from decimal import Decimal
import secrets
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
import pytest
import sqlalchemy as sa
from sqlalchemy import delete, insert, select, text, update

from app import accounts, catalog, orders, security
from app.database import project_engine, verify_connection
from app.main import create_app
from app.models import AuthSession, Category, Order, OrderItem, Product, ProductColor, RefreshToken, User, UserAddress
from app.order_schemas import CheckoutInput, request_fingerprint
from test_accounts import HEADERS, auth_client, authorization, payload, register

pytestmark = pytest.mark.integration


def fixture_product(connection, *, stock=5):
    """Cria somente SKU XT próprio; nunca UPDATE de um produto oficial."""
    category = connection.scalar(select(Category.id).order_by(Category.id).limit(1))
    used = set(connection.scalars(select(Product.sku).where(Product.sku.like('XT-%'))))
    sku = next((f'XT-{number:03d}' for number in secrets.SystemRandom().sample(range(1000), 1000)
                if f'XT-{number:03d}' not in used), None)
    if sku is None:
        raise RuntimeError('Sem SKU disponível para fixture isolada.')
    marker = f'Fixture E6 {uuid4().hex}'
    row = connection.execute(insert(Product).values(
        sku=sku, name=marker, brand='Marca Fixture', category_id=category, product_type='Fixture', description='Produto fictício exclusivo de teste E6',
        price=Decimal('19.90'), size='Único', capacity=None, stock=stock, is_active=True,
        image_filename=f'{sku.lower()}.webp', characteristics='Fixture temporária',
    ).returning(Product.__table__)).mappings().one()
    connection.execute(insert(ProductColor), [{'product_id':row['id'],'name':color} for color in ('Preto','Azul')])
    return dict(row)


@pytest.fixture
def order_client(auth_client):
    connection = auth_client.test_connection
    auth = register(auth_client, f'e6-{uuid4().hex}@example.com')
    first, second = fixture_product(connection), fixture_product(connection)
    override = auth_client.app.dependency_overrides[accounts.account_connection]
    auth_client.app.dependency_overrides[orders.order_connection] = override
    def shared_read_connection():
        # Dependência de leitura tem escopo request; não criar savepoint que
        # sobreviva aos savepoints function das operações autenticadas.
        yield connection
    auth_client.app.dependency_overrides[catalog.catalog_connection] = shared_read_connection
    auth_client.order_auth = auth
    auth_client.products = [first, second]
    return auth_client


def body(client, *, qty=1, payment='PIX'):
    return {'items':[{'product_id':client.products[0]['id'],'color':'Preto','quantity':qty}],
            'address':payload()['address'], 'payment_method':payment}


def confirm(client, data=None, key=None, *, authenticated=True):
    headers = {'Idempotency-Key':str(key or uuid4())}
    if authenticated: headers.update(authorization(client.order_auth))
    return client.post('/api/v1/orders',json=data or body(client),headers=headers)


def stock(client, index=0):
    return client.test_connection.scalar(select(Product.stock).where(Product.id==client.products[index]['id']))


def order_count(client):
    return client.test_connection.scalar(select(sa.func.count()).select_from(Order).where(Order.user_id==client.order_auth['user']['id']))


@pytest.mark.parametrize('payment',['PIX','BOLETO','CREDIT_CARD'])
def test_confirm_simulated_payment_and_history(order_client,payment):
    client=order_client
    response=confirm(client,body(client,qty=2,payment=payment))
    assert response.status_code==201
    order=response.json()
    assert order['status']=='Concluído' and order['payment_method']==payment and order['payment_simulated']
    assert order['subtotal']==order['total']=='39.80' and order['shipping_total']=='0.00'
    assert order['items'][0]['size']=='Único' and order['items'][0]['unit_price']=='19.90'
    assert stock(client)==3 and order_count(client)==1
    assert response.headers['location']==f"/api/v1/orders/{order['id']}" and response.headers['cache-control']=='no-store'
    headers=authorization(client.order_auth)
    assert client.get(response.headers['location'],headers=headers).json()==order
    history=client.get('/api/v1/orders',headers=headers).json()
    assert history['total']==1 and history['items']==[order]
    assert client.products[0]['updated_at'] <= client.test_connection.scalar(select(Product.updated_at).where(Product.id==client.products[0]['id']))


def test_preview_reads_current_values_without_reserving(order_client):
    client=order_client
    before=stock(client)
    response=client.post('/api/v1/checkout/preview',json=body(client),headers=authorization(client.order_auth))
    assert response.status_code==200 and response.json()['cart']['total']=='19.90'
    assert not response.json()['order_created'] and not response.json()['cart']['stock_reserved']
    assert stock(client)==before and order_count(client)==0


def test_selected_address_and_manual_address(order_client):
    client=order_client; data=body(client)
    data.pop('address'); data['address_id']=client.order_auth['user']['address']['id']
    response=confirm(client,data)
    assert response.status_code==201 and response.json()['address']['postal_code']=='01001000'
    assert confirm(client,body(client)).status_code==201


def test_idempotent_replay_retains_history_after_catalog_and_address_change(order_client):
    client=order_client; data=body(client); key=uuid4()
    data.pop('address');data['address_id']=client.order_auth['user']['address']['id']
    first=confirm(client,data,key).json()
    client.test_connection.execute(update(Product).where(Product.id==client.products[0]['id']).values(
        is_active=False,name='Fixture alterada',price=Decimal('99.90')))
    client.test_connection.execute(delete(UserAddress).where(UserAddress.id==data['address_id']))
    replay=confirm(client,data,key)
    assert replay.status_code==200 and replay.json()==first
    assert stock(client)==4 and order_count(client)==1


def test_fingerprint_normalizes_order_duplicates_case_and_optional_complement(order_client):
    client=order_client; data=body(client); key=uuid4()
    data['items'] += [{'product_id':client.products[1]['id'],'color':'Azul','quantity':1},
                      {'product_id':client.products[0]['id'],'color':'preto','quantity':1}]
    first=confirm(client,data,key)
    assert first.status_code==201
    changed=deepcopy(data);changed['items']=[{'product_id':client.products[1]['id'],'color':'azul','quantity':1},
        {'product_id':client.products[0]['id'],'color':'PRETO','quantity':2}]
    changed['address']['complement']='';changed['payment_method']=' pix '
    assert request_fingerprint(CheckoutInput(**data))==request_fingerprint(CheckoutInput(**changed))
    replay=confirm(client,changed,key)
    assert replay.status_code==200 and replay.json()==first.json()
    assert stock(client)==3 and stock(client,1)==4


@pytest.mark.parametrize('change',['quantity','address','method'])
def test_idempotency_conflicts(order_client,change):
    client=order_client;data=body(client);key=uuid4()
    assert confirm(client,data,key).status_code==201
    if change=='quantity':data['items'][0]['quantity']=2
    if change=='address':data['address']['number']='20'
    if change=='method':data['payment_method']='BOLETO'
    response=confirm(client,data,key)
    assert response.status_code==409 and response.json()['error']['code']=='IDEMPOTENCY_KEY_REUSED'
    assert stock(client)==4 and order_count(client)==1


def test_database_unique_constraint_is_final_defense(order_client,monkeypatch):
    client=order_client;key=uuid4();data=body(client)
    first=confirm(client,data,key)
    assert first.status_code==201
    original=orders.existing_order;calls=0
    def missed_read(*args):
        nonlocal calls
        calls+=1
        return None if calls==1 else original(*args)
    monkeypatch.setattr(orders,'existing_order',missed_read)
    response=confirm(client,data,key)
    assert response.status_code==200 and response.json()==first.json()
    assert stock(client)==4 and order_count(client)==1


def test_failure_after_stock_update_rolls_back_all(order_client,monkeypatch):
    client=order_client;original=sa.Connection.execute
    def fail_items(self,statement,*args,**kwargs):
        if isinstance(statement,sa.sql.dml.Insert) and statement.table.name=='order_items':
            raise sa.exc.IntegrityError('test-only',{},Exception('injected'))
        return original(self,statement,*args,**kwargs)
    monkeypatch.setattr(sa.Connection,'execute',fail_items)
    response=confirm(client)
    assert response.status_code==503 and stock(client)==5 and order_count(client)==0
    assert client.test_connection.scalar(select(sa.func.count()).select_from(OrderItem))==0


@pytest.mark.parametrize('guard',['identity','ddl'])
def test_order_connection_refuses_wrong_identity_or_ddl_privileges(order_client,monkeypatch,guard):
    client=order_client
    del client.app.dependency_overrides[orders.order_connection]
    if guard=='identity':
        def wrong_identity(connection):
            raise RuntimeError('Identidade de teste incompatível')
        monkeypatch.setattr(orders,'verify_connection',wrong_identity)
    else:
        original=sa.Connection.scalar
        def unsafe_privilege(self,statement,*args,**kwargs):
            if 'has_database_privilege' in str(statement):return True
            return original(self,statement,*args,**kwargs)
        monkeypatch.setattr(sa.Connection,'scalar',unsafe_privilege)
    assert confirm(client).status_code==503
    assert stock(client)==5 and order_count(client)==0


@pytest.mark.parametrize('mode',['inactive','zero','excess','color','missing'])
def test_invalid_purchase_does_not_change_stock(order_client,mode):
    client=order_client;data=body(client)
    if mode=='inactive':client.test_connection.execute(update(Product).where(Product.id==client.products[0]['id']).values(is_active=False))
    if mode=='zero':client.test_connection.execute(update(Product).where(Product.id==client.products[0]['id']).values(stock=0))
    if mode=='excess':data['items'][0]['quantity']=6
    if mode=='color':data['items'][0]['color']='Inexistente'
    if mode=='missing':data['items'][0]['product_id']=9223372036854775807
    before=stock(client)
    assert confirm(client,data).status_code==409
    assert stock(client)==before and order_count(client)==0


def test_quantity_aggregates_across_colors(order_client):
    client=order_client;data=body(client,qty=3)
    data['items'].append({'product_id':client.products[0]['id'],'quantity':3,'color':'Azul'})
    assert confirm(client,data).status_code==409 and stock(client)==5


@pytest.mark.parametrize('change',['empty','price','stock','size','user_id','status','card','method','no_address','both_addresses','cep','quantity'])
def test_invalid_order_body(order_client,change):
    client=order_client;data=body(client)
    if change=='empty':data['items']=[]
    elif change in ('price','stock','size'):data['items'][0][change]='forged'
    elif change in ('user_id','status','card'):data[change]='forged'
    elif change=='method':data['payment_method']='REAL_PAYMENT'
    elif change=='no_address':data.pop('address')
    elif change=='both_addresses':data['address_id']=1
    elif change=='cep':data['address']['postal_code']='123'
    elif change=='quantity':data['items'][0]['quantity']=True
    assert confirm(client,data).status_code==422
    assert stock(client)==5 and order_count(client)==0


def test_idempotency_header_and_authentication_required(order_client):
    client=order_client;data=body(client);headers=authorization(client.order_auth)
    assert client.post('/api/v1/orders',json=data,headers=headers).status_code==422
    assert client.post('/api/v1/orders',json=data,headers={**headers,'Idempotency-Key':'invalid'}).status_code==422
    assert client.post('/api/v1/orders',json=data,headers=[*headers.items(),('Idempotency-Key',str(uuid4())),('Idempotency-Key',str(uuid4()))]).status_code==422
    assert confirm(client,authenticated=False).status_code==401
    for path in ('/api/v1/orders','/api/v1/orders/1'):
        assert client.get(path).status_code==401
    assert client.post('/api/v1/checkout/preview',json=data).status_code==401


def test_histories_are_isolated_and_paginated(order_client):
    client=order_client;first=client.order_auth
    original=confirm(client).json()
    assert confirm(client).status_code==201
    history=client.get('/api/v1/orders?page_size=1',headers=authorization(first)).json()
    assert history['total']==2 and len(history['items'])==1 and history['items'][0]['id']>original['id']
    assert client.get('/api/v1/orders?page=3&page_size=1',headers=authorization(first)).json()['items']==[]
    assert client.get('/api/v1/orders?page_size=101',headers=authorization(first)).status_code==422
    client.cookies.clear();second=register(client,f'e6-other-{uuid4().hex}@example.com')
    assert client.get(f"/api/v1/orders/{original['id']}",headers=authorization(second)).status_code==404
    assert client.get('/api/v1/orders',headers=authorization(second)).json()['total']==0
    data=body(client);data.pop('address');data['address_id']=first['user']['address']['id']
    client.order_auth=second
    assert confirm(client,data).status_code==404
    assert client.get('/api/v1/orders/9223372036854775807',headers=authorization(first)).status_code==404
    assert client.get('/api/v1/orders/0',headers=authorization(first)).status_code==422


@pytest.fixture
def concurrent_fixture(monkeypatch):
    """Fixtures próprias precisam de commit para testes com conexões independentes."""
    monkeypatch.setenv('JWT_SECRET',secrets.token_urlsafe(48))
    owner=project_engine(migration=True)
    users=[];products=[]
    try:
        with owner.begin() as connection:
            verify_connection(connection,migration=True)
            products=[fixture_product(connection,stock=1),fixture_product(connection,stock=2)]
        app=create_app(environment='development')
        with TestClient(app) as client:
            for _ in range(2):
                client.cookies.clear()
                auth=register(client,f'e6-concurrent-{uuid4().hex}@example.com')
                users.append(auth)
            yield app,users,products
    finally:
        # Exclusivamente registros retornados na preparação desta fixture.
        with owner.begin() as connection:
            verify_connection(connection,migration=True)
            ids=[user['user']['id'] for user in users]
            if ids:
                order_ids=select(Order.id).where(Order.user_id.in_(ids))
                connection.execute(delete(OrderItem).where(OrderItem.order_id.in_(order_ids)))
                connection.execute(delete(Order).where(Order.user_id.in_(ids)))
                sessions=select(AuthSession.id).where(AuthSession.user_id.in_(ids))
                connection.execute(delete(RefreshToken).where(RefreshToken.session_id.in_(sessions)))
                connection.execute(delete(AuthSession).where(AuthSession.user_id.in_(ids)))
                connection.execute(delete(UserAddress).where(UserAddress.user_id.in_(ids)))
                connection.execute(delete(User).where(User.id.in_(ids)))
            for product in products:
                exact=(Product.id==product['id']) & (Product.sku==product['sku']) & (Product.name==product['name'])
                verified=connection.scalar(select(Product.id).where(exact))
                if verified!=product['id']:raise RuntimeError('Fixture mudou de identidade; limpeza recusada.')
                connection.execute(delete(ProductColor).where(ProductColor.product_id==verified))
                connection.execute(delete(Product).where(exact))
        owner.dispose()


def real_body(products):
    return {'items':[{'product_id':products[0]['id'],'color':'Preto','quantity':1}],
            'address':payload()['address'],'payment_method':'PIX'}


def run_parallel(app,cases):
    barrier=Barrier(len(cases))
    def buy(case):
        auth,data,key=case
        with TestClient(app) as client:
            barrier.wait(timeout=10)
            response=client.post('/api/v1/orders',json=data,headers={**authorization(auth),'Idempotency-Key':str(key)})
            return response.status_code,response.json()
    with ThreadPoolExecutor(max_workers=len(cases)) as executor:
        return list(executor.map(buy,cases))


def test_real_concurrent_same_key_creates_one_order(concurrent_fixture):
    app,users,products=concurrent_fixture;key=uuid4();data=real_body(products)
    results=run_parallel(app,[(users[0],data,key)]*4)
    assert sorted(status for status,_ in results)==[200,200,200,201]
    assert len({body['id'] for _,body in results})==1
    engine=project_engine()
    with engine.connect() as c:
        assert c.scalar(select(Product.stock).where(Product.id==products[0]['id']))==0
    engine.dispose()


def test_real_concurrent_last_unit_cannot_be_oversold(concurrent_fixture):
    app,users,products=concurrent_fixture;data=real_body(products)
    results=run_parallel(app,[(users[i%2],data,uuid4()) for i in range(4)])
    assert sorted(status for status,_ in results)==[201,409,409,409]
    engine=project_engine()
    with engine.connect() as c:
        assert c.scalar(select(Product.stock).where(Product.id==products[0]['id']))==0
        assert c.scalar(select(sa.func.count()).select_from(Order).where(Order.user_id.in_([u['user']['id'] for u in users])))==1
    engine.dispose()


def test_same_key_is_scoped_to_user(concurrent_fixture):
    app,users,products=concurrent_fixture;data=real_body([products[1]]);key=uuid4()
    results=run_parallel(app,[(user,data,key) for user in users])
    assert [status for status,_ in results]==[201,201]
    assert len({body['id'] for _,body in results})==2


def test_reversed_multi_product_requests_lock_in_stable_order(concurrent_fixture):
    app,users,products=concurrent_fixture
    first=real_body(products)
    first['items'].append({'product_id':products[1]['id'],'color':'Azul','quantity':1})
    second=deepcopy(first);second['items'].reverse()
    results=run_parallel(app,[(users[0],first,uuid4()),(users[1],second,uuid4())])
    assert sorted(status for status,_ in results)==[201,409]
    engine=project_engine()
    with engine.connect() as connection:
        assert [connection.scalar(select(Product.stock).where(Product.id==p['id'])) for p in products]==[0,1]
    engine.dispose()


@pytest.mark.parametrize('mode',['size','total'])
def test_invalid_catalog_data_and_monetary_limit_do_not_create_orders(order_client,mode):
    client=order_client
    values={'size':''} if mode=='size' else {'price':Decimal('9999999999.99')}
    client.test_connection.execute(update(Product).where(Product.id==client.products[0]['id']).values(**values))
    response=confirm(client,body(client,qty=2))
    assert response.status_code==(409 if mode=='size' else 422)
    assert stock(client)==5 and order_count(client)==0


def test_real_lock_timeout_rolls_back_and_key_can_retry(concurrent_fixture):
    app,users,products=concurrent_fixture;data=real_body(products);key=uuid4()
    engine=project_engine()
    with engine.connect() as blocker,blocker.begin():
        blocker.execute(select(Product.id).where(Product.id==products[0]['id']).with_for_update()).all()
        with TestClient(app) as client:
            response=client.post('/api/v1/orders',json=data,headers={**authorization(users[0]),'Idempotency-Key':str(key)})
            assert response.status_code==503 and response.json()['error']['code']=='ORDER_RETRYABLE'
        assert blocker.scalar(select(Product.stock).where(Product.id==products[0]['id']))==1
    with TestClient(app) as client:
        response=client.post('/api/v1/orders',json=data,headers={**authorization(users[0]),'Idempotency-Key':str(key)})
        assert response.status_code==201
    engine.dispose()
