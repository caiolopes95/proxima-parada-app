"""Administração em fixtures próprias, rollback e regressão de integridade."""

from contextlib import contextmanager
from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from fastapi import HTTPException
import pytest
import sqlalchemy as sa
from sqlalchemy import select, update

from app import accounts, admin, security
from app.database import project_engine, verify_connection
from app.models import Order, Product, ProductColor, User
from fastapi.testclient import TestClient
from scripts import create_admin
from test_accounts import HEADERS, PASSWORD, auth_client, authorization, register
from test_orders import body, confirm, concurrent_fixture, order_client, real_body

pytestmark = pytest.mark.integration


@pytest.fixture
def admin_client(order_client):
    client = order_client
    client.app.dependency_overrides[admin.admin_connection] = client.app.dependency_overrides[accounts.account_connection]
    client.client_auth = client.order_auth
    client.cookies.clear()
    client.admin_auth = register(client, f'admin-fixture-{uuid4().hex}@example.com')
    client.test_connection.execute(update(User).where(User.id == client.admin_auth['user']['id']).values(role='ADMIN'))
    # JWT não concede o perfil: require_admin consulta o papel atual no banco.
    return client


def headers(client):
    return authorization(client.admin_auth)


def product_body(client):
    data = dict(client.products[0])
    return {key: data[key] for key in (
        'sku','name','brand','category_id','product_type','description','price','size','capacity',
        'stock','is_active','image_filename','characteristics'
    )} | {'sku':client.products[1]['sku'].replace('XT-','XU-'), 'price':'19.90', 'colors':['Preto','Azul']}


ROUTES = [
    ('GET','/api/v1/admin/products'),('POST','/api/v1/admin/products'),
    ('PATCH','/api/v1/admin/products/1'),('PATCH','/api/v1/admin/products/1/stock'),
    ('GET','/api/v1/admin/orders'),('GET','/api/v1/admin/orders/1'),
]


@pytest.mark.parametrize('method,path',ROUTES)
@pytest.mark.parametrize('actor',['visitor','client','cookie','invalid'])
def test_all_admin_routes_enforce_access(admin_client,method,path,actor):
    client=admin_client
    auth=authorization(client.client_auth) if actor=='client' else {'Authorization':'Bearer invalid'} if actor=='invalid' else {}
    if actor=='visitor':client.cookies.clear()
    data=product_body(client) if method=='POST' else {'stock':1} if path.endswith('/stock') else {'is_active':False}
    response=client.request(method,path,json=data if method!='GET' else None,headers=auth)
    assert response.status_code==(403 if actor=='client' else 401)
    assert response.headers['cache-control']=='no-store'


def test_create_list_edit_and_soft_delete_preserve_history(admin_client):
    client=admin_client;data=product_body(client)
    response=client.post('/api/v1/admin/products',json=data,headers=headers(client))
    assert response.status_code==201
    product=response.json();id=product['id']
    assert product['price']=='19.90' and product['colors']==['Preto','Azul'] and product['is_active']
    assert product['sku']==data['sku'] and product['image_url']=='/static/product-placeholder.svg'
    original=body(client);original['items'][0]['product_id']=id
    historical=confirm(client,original).json()
    assert historical['items'][0]['sku']==data['sku']
    patch={'name':'Produto editado','description':'Descrição editada','price':'24.50','size':'Grande',
           'colors':['Verde'],'capacity':None,'is_active':False,'image_filename':'fixture.webp'}
    result=client.patch(f'/api/v1/admin/products/{id}',json=patch,headers=headers(client))
    assert result.status_code==200 and not result.json()['is_active'] and result.json()['colors']==['Verde']
    assert client.get(f'/api/v1/products/{id}').status_code==404
    assert client.post('/api/v1/cart/quote',json={'items':original['items']}).status_code==409
    assert client.get(f"/api/v1/orders/{historical['id']}",headers=authorization(client.client_auth)).json()==historical
    assert client.get(f"/api/v1/admin/orders/{historical['id']}",headers=headers(client)).json()==historical
    listing=client.get('/api/v1/admin/products?page_size=100',headers=headers(client)).json()
    assert any(item['id']==id and not item['is_active'] for item in listing['items'])
    assert client.test_connection.scalar(select(Product.id).where(Product.id==id))==id
    assert client.delete(f'/api/v1/admin/products/{id}',headers=headers(client)).status_code==405
    assert client.patch(f'/api/v1/admin/products/{id}',json={'is_active':True},headers=headers(client)).status_code==200
    assert client.get(f'/api/v1/products/{id}').status_code==200


@pytest.mark.parametrize('stock',[0,1,2147483647])
def test_stock_absolute_limits(admin_client,stock):
    client=admin_client;id=client.products[0]['id']
    result=client.patch(f'/api/v1/admin/products/{id}/stock',json={'stock':stock},headers=headers(client))
    assert result.status_code==200 and result.json()['stock']==stock
    assert result.json()['availability']==('OUT_OF_STOCK' if stock==0 else 'LOW_STOCK' if stock<=3 else 'AVAILABLE')


@pytest.mark.parametrize('value',[-1,2147483648,True,1.5,'2',None])
def test_invalid_stock_does_not_write(admin_client,value):
    client=admin_client;id=client.products[0]['id']
    assert client.patch(f'/api/v1/admin/products/{id}/stock',json={'stock':value},headers=headers(client)).status_code==422
    assert client.test_connection.scalar(select(Product.stock).where(Product.id==id))==5


@pytest.mark.parametrize('field,value',[
    ('sku','bad'),('name',' '),('category_id',True),('category_id',9223372036854775807),
    ('price','0'),('price','-1'),('price','1.001'),('price','10000000000.00'),('price','NaN'),
    ('size',''),('size','a'*101),('colors',[]),('colors',['Preto',' preto ']),('colors',['']),
    ('colors',[None]),('colors','Preto'),('colors',['a'*51]),('stock',-1),
    ('image_filename','../secret.webp'),('image_filename','C:\\secret.webp'),
    ('image_filename','https://example.com/a.webp'),('image_filename','photo.svg'),
    ('is_active','false'),('role','ADMIN'),('product_type',''),('characteristics',''),('description',''),
])
def test_product_validation(admin_client,field,value):
    client=admin_client;data=product_body(client);data[field]=value
    before=client.test_connection.scalar(select(sa.func.count()).select_from(Product))
    response=client.post('/api/v1/admin/products',json=data,headers=headers(client))
    assert response.status_code==422
    assert client.test_connection.scalar(select(sa.func.count()).select_from(Product))==before


@pytest.mark.parametrize('data',[{}, {'name':None},{'colors':None},{'is_active':None},{'stock':3},{'sku':'AB-123'},
                                  {'category_id':9223372036854775807},{'colors':['Azul','azul']}])
def test_patch_rejects_invalid_or_immutable_fields(admin_client,data):
    client=admin_client;id=client.products[0]['id']
    assert client.patch(f'/api/v1/admin/products/{id}',json=data,headers=headers(client)).status_code==422


def test_duplicate_sku_is_conflict_and_transaction_recovers(admin_client):
    client=admin_client;data=product_body(client);data['sku']=client.products[0]['sku']
    assert client.post('/api/v1/admin/products',json=data,headers=headers(client)).status_code==409
    assert client.get('/api/v1/admin/products',headers=headers(client)).status_code==200


def test_patch_colors_failure_rolls_back_product_and_colors(admin_client,monkeypatch):
    client=admin_client;id=client.products[0]['id'];original=sa.Connection.execute
    def fail_colors(self,statement,*args,**kwargs):
        if isinstance(statement,sa.sql.dml.Insert) and statement.table.name=='product_colors':
            raise sa.exc.IntegrityError('fixture-only',{},Exception('fixture-only'))
        return original(self,statement,*args,**kwargs)
    monkeypatch.setattr(sa.Connection,'execute',fail_colors)
    response=client.patch(f'/api/v1/admin/products/{id}',json={'name':'Alterado','colors':['Verde']},headers=headers(client))
    assert response.status_code==503 and response.json()['error']['code']=='ADMIN_UNAVAILABLE'
    assert client.test_connection.scalar(select(Product.name).where(Product.id==id))==client.products[0]['name']
    assert list(client.test_connection.scalars(select(ProductColor.name).where(ProductColor.product_id==id).order_by(ProductColor.id)))==['Preto','Azul']


def test_create_color_failure_rolls_back_product(admin_client,monkeypatch):
    client=admin_client;data=product_body(client);original=sa.Connection.execute
    def fail_colors(self,statement,*args,**kwargs):
        if isinstance(statement,sa.sql.dml.Insert) and statement.table.name=='product_colors':
            raise sa.exc.IntegrityError('fixture-only',{},Exception('fixture-only'))
        return original(self,statement,*args,**kwargs)
    monkeypatch.setattr(sa.Connection,'execute',fail_colors)
    assert client.post('/api/v1/admin/products',json=data,headers=headers(client)).status_code==503
    assert client.test_connection.scalar(select(Product.id).where(Product.sku==data['sku'])) is None


def test_admin_write_connection_guard_and_transient_error(admin_client,monkeypatch):
    client=admin_client
    def unavailable(request):
        raise HTTPException(503,detail={'code':'ORDER_RETRYABLE','message':'fixture'})
        yield
    monkeypatch.setattr(admin,'order_connection',unavailable)
    del client.app.dependency_overrides[admin.admin_connection]
    result=client.patch(f"/api/v1/admin/products/{client.products[0]['id']}/stock",json={'stock':0},headers=headers(client))
    assert result.status_code==503 and result.json()['error']['code']=='ADMIN_RETRYABLE'


def test_nontransient_http_error_is_not_reclassified(admin_client,monkeypatch):
    client=admin_client
    def unavailable(request):
        raise HTTPException(409,detail={'code':'FIXTURE_ERROR','message':'fixture'})
        yield
    monkeypatch.setattr(admin,'order_connection',unavailable)
    del client.app.dependency_overrides[admin.admin_connection]
    result=client.patch(f"/api/v1/admin/products/{client.products[0]['id']}/stock",json={'stock':0},headers=headers(client))
    assert result.status_code==409 and result.json()['error']['code']=='FIXTURE_ERROR'


def test_admin_order_listing_pagination_and_client_isolation(admin_client):
    client=admin_client;first=confirm(client).json()
    client.order_auth=client.admin_auth;second=confirm(client).json()
    result=client.get('/api/v1/admin/orders?page_size=1',headers=headers(client))
    assert result.status_code==200 and result.json()['total']==2 and result.json()['items'][0]['id']==second['id']
    assert client.get('/api/v1/admin/orders?page=2&page_size=1',headers=headers(client)).json()['items'][0]['id']==first['id']
    assert client.get('/api/v1/admin/orders?page=3&page_size=1',headers=headers(client)).json()['items']==[]
    assert client.get('/api/v1/orders',headers=authorization(client.client_auth)).json()['total']==1
    assert client.get('/api/v1/admin/orders/9223372036854775807',headers=headers(client)).status_code==404
    for path in ('products','orders'):
        for query in ('page=0','page_size=101','unknown=1'):
            assert client.get(f'/api/v1/admin/{path}?{query}',headers=headers(client)).status_code==422
    page=client.get('/api/v1/admin/products?page_size=1',headers=headers(client)).json()
    from reference_catalog import reference_source
    assert len(page['items'])==1 and page['total']==len(reference_source())+len(client.products)
    assert client.get('/api/v1/admin/products?page=1000',headers=headers(client)).json()['items']==[]
    for suffix,data in (('',{'name':'Não existe'}),('/stock',{'stock':1})):
        assert client.patch('/api/v1/admin/products/9223372036854775807'+suffix,json=data,headers=headers(client)).status_code==404


def test_role_revocation_and_session_logout_immediately_remove_admin_access(admin_client):
    client=admin_client
    client.test_connection.execute(update(User).where(User.id==client.admin_auth['user']['id']).values(role='CLIENTE'))
    assert client.get('/api/v1/admin/products',headers=headers(client)).status_code==403
    client.test_connection.execute(update(User).where(User.id==client.admin_auth['user']['id']).values(role='ADMIN'))
    assert client.post('/api/v1/auth/logout',headers=HEADERS).status_code==204
    assert client.get('/api/v1/admin/products',headers=headers(client)).status_code==401


def test_expired_access_cannot_use_admin_routes(admin_client):
    client=admin_client
    user=client.admin_auth['user'];claims=security.decode_access(client.app.state.auth,client.admin_auth['access_token'])
    import jwt
    claims['exp']=int((security.now()-timedelta(seconds=1)).timestamp())
    token=jwt.encode(claims,client.app.state.auth.secret,algorithm='HS256')
    assert client.get('/api/v1/admin/products',headers={'Authorization':'Bearer '+token}).status_code==401


@pytest.fixture
def bootstrap_env(auth_client,monkeypatch):
    client=auth_client
    class IsolatedEngine:
        @contextmanager
        def begin(self):
            with client.test_connection.begin_nested():yield client.test_connection
        def dispose(self):pass
    monkeypatch.setattr(create_admin,'project_engine',lambda:IsolatedEngine())
    monkeypatch.setattr(create_admin.sys.stdin,'isatty',lambda:True)
    monkeypatch.setattr(create_admin.sys,'argv',['create_admin','--email','bootstrap@example.com','--first-name','Admin','--last-name','Local'])
    monkeypatch.setattr(create_admin,'getpass',lambda prompt:PASSWORD)
    return client


def test_bootstrap_first_admin_and_refuse_second(bootstrap_env,capsys):
    client=bootstrap_env
    create_admin.main()
    row=client.test_connection.execute(select(User.__table__)).mappings().one()
    assert row['role']=='ADMIN' and row['cpf'] is None and security.password_matches(row['password_hash'],PASSWORD)
    assert row['password_hash'].startswith('$argon2id$')
    assert PASSWORD not in capsys.readouterr().out
    result=client.post('/api/v1/auth/login',json={'email':'bootstrap@example.com','password':PASSWORD},headers=HEADERS)
    assert result.status_code==200 and result.json()['user']['role']=='ADMIN'
    with pytest.raises(SystemExit):create_admin.main()
    assert client.test_connection.scalar(select(sa.func.count()).select_from(User))==1


@pytest.mark.parametrize('mode',['noninteractive','weak','mismatch','email','name','connection','existing_email','echo'])
def test_bootstrap_refuses_invalid_input_without_persistence(bootstrap_env,monkeypatch,mode):
    client=bootstrap_env
    if mode=='noninteractive':monkeypatch.setattr(create_admin.sys.stdin,'isatty',lambda:False)
    elif mode=='weak':monkeypatch.setattr(create_admin,'getpass',lambda prompt:'weak')
    elif mode=='mismatch':
        answers=iter([PASSWORD,PASSWORD+'different'])
        monkeypatch.setattr(create_admin,'getpass',lambda prompt:next(answers))
    elif mode in ('email','name'):
        monkeypatch.setattr(create_admin.sys,'argv',['create_admin','--email','invalid' if mode=='email' else 'bootstrap@example.com',
            '--first-name',' ' if mode=='name' else 'Admin','--last-name','Local'])
    elif mode=='connection':
        def refuse(connection):raise RuntimeError('fixture refusal')
        monkeypatch.setattr(create_admin,'verify_connection',refuse)
    elif mode=='existing_email':register(client,'bootstrap@example.com')
    elif mode=='echo':
        def echo_warning(prompt):
            import warnings
            warnings.warn('fixture-only',create_admin.GetPassWarning)
            raise AssertionError('Não deve permitir fallback com eco')
        monkeypatch.setattr(create_admin,'getpass',echo_warning)
    before=client.test_connection.scalar(select(sa.func.count()).select_from(User))
    with pytest.raises(SystemExit):create_admin.main()
    assert client.test_connection.scalar(select(sa.func.count()).select_from(User))==before
    assert client.test_connection.scalar(select(sa.func.count()).select_from(User).where(User.role=='ADMIN'))==0


def test_real_admin_stock_adjustment_serializes_with_checkout(concurrent_fixture):
    app,users,products=concurrent_fixture
    owner=project_engine(migration=True)
    with owner.begin() as connection:
        verify_connection(connection,migration=True)
        connection.execute(update(User).where(User.id==users[1]['user']['id']).values(role='ADMIN'))
    owner.dispose()
    barrier=Barrier(2)
    def run(kind):
        with TestClient(app) as client:
            barrier.wait(timeout=10)
            if kind=='buy':
                return client.post('/api/v1/orders',json=real_body(products),headers={
                    **authorization(users[0]),'Idempotency-Key':str(uuid4())}).status_code
            return client.patch(f"/api/v1/admin/products/{products[0]['id']}/stock",json={'stock':0},
                                headers=authorization(users[1])).status_code
    with ThreadPoolExecutor(max_workers=2) as executor:
        buy,adjust=list(executor.map(run,['buy','adjust']))
    assert buy in (201,409) and adjust==200
    engine=project_engine()
    with engine.connect() as connection:
        assert connection.scalar(select(Product.stock).where(Product.id==products[0]['id']))==0
        assert connection.scalar(select(sa.func.count()).select_from(Order).where(Order.user_id==users[0]['user']['id']))==(1 if buy==201 else 0)
    engine.dispose()
