"""Contas reais no PostgreSQL em transação externa sempre revertida."""

from datetime import timedelta
import hashlib
import secrets
from uuid import uuid4

from fastapi import Depends
from fastapi.testclient import TestClient
import httpx
import jwt
import pytest
from sqlalchemy import insert, select, text, update

from app import accounts, security
from app.database import project_engine, verify_connection
from app.main import create_app
from app.models import AuthSession, RefreshToken, User, UserAddress

HEADERS = {"Origin": "http://localhost:5173", "X-CSRF-Protection": "1"}
PASSWORD = secrets.token_urlsafe(18) + "Aa1"
pytestmark = pytest.mark.integration


def payload(email="qa@example.com"):
    return {"first_name": "Pessoa", "last_name": "Fictícia", "email": email, "cpf": "11144477735",
            "password": PASSWORD, "address": {"postal_code": "01001000", "street": "Rua fictícia",
            "neighborhood": "Centro", "city": "São Paulo", "state": "SP", "number": "10"}}


@pytest.fixture
def auth_client(monkeypatch):
    monkeypatch.setenv("JWT_SECRET", secrets.token_urlsafe(48))
    engine = project_engine()
    connection = engine.connect()
    transaction = connection.begin()
    verify_connection(connection)

    def isolated_connection():
        with connection.begin_nested():
            yield connection

    app = create_app(environment="development")
    app.dependency_overrides[accounts.account_connection] = isolated_connection
    with TestClient(app) as client:
        client.test_connection = connection
        yield client
    transaction.rollback()
    connection.close()
    engine.dispose()


def register(client, email="qa@example.com"):
    response = client.post("/api/v1/auth/register", json=payload(email), headers=HEADERS)
    assert response.status_code == 201
    return response.json()


def authorization(body):
    return {"Authorization": "Bearer " + body["access_token"]}


def replace_cookie(client, value):
    client.cookies.clear()
    client.cookies.set(security.COOKIE, value, path=security.COOKIE_PATH)


def test_register_hash_cookie_and_claims(auth_client, caplog):
    response = auth_client.post("/api/v1/auth/register", json=payload("QA@EXAMPLE.COM"), headers=HEADERS)
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["role"] == "CLIENTE" and body["user"]["email"] == "qa@example.com"
    assert "cpf" not in body["user"] and "password_hash" not in body["user"]
    assert body["expires_in"] == 1800 and body["token_type"] == "bearer"
    user = auth_client.test_connection.execute(select(User.__table__).where(User.id == body["user"]["id"])).mappings().one()
    assert user["password_hash"].startswith("$argon2id$") and security.password_matches(user["password_hash"], PASSWORD)
    raw = auth_client.cookies.get(security.COOKIE)
    digest = auth_client.test_connection.scalar(select(RefreshToken.token_hash))
    assert digest == hashlib.sha256(raw.encode()).hexdigest() and digest != raw
    claims = security.decode_access(auth_client.app.state.auth, body["access_token"])
    assert claims["exp"] - claims["iat"] == 1800 and claims["sub"] == str(user["id"])
    session = auth_client.test_connection.execute(select(AuthSession.__table__)).mappings().one()
    assert session["expires_at"] - session["created_at"] == timedelta(days=7)
    cookie = response.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=lax" in cookie and "Path=/api/v1/auth" in cookie and "Secure" not in cookie
    assert response.headers["cache-control"] == "no-store"
    assert PASSWORD not in caplog.text and raw not in caplog.text and body["access_token"] not in caplog.text


@pytest.mark.parametrize("field,value", [
    ("email", "invalid"), ("first_name", "  "), ("last_name", "x" * 101),
    ("cpf", "11111111111"), ("cpf", "11144477734"), ("cpf", "letters"), ("cpf", "111..44477735"),
    ("password", "short"), ("password", "lowercase1"), ("password", "UPPERCASE1"),
    ("password", "NoNumbersHere"), ("password", "X" * 129), ("role", "ADMIN"),
    ("is_admin", True), ("user_id", 1),
])
def test_invalid_registration(auth_client, field, value):
    data = payload(); data[field] = value
    response = auth_client.post("/api/v1/auth/register", json=data, headers=HEADERS)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert auth_client.test_connection.scalar(select(__import__('sqlalchemy').func.count()).select_from(User)) == 0


def test_duplicate_normalized_email_is_atomic(auth_client):
    register(auth_client)
    response = auth_client.post("/api/v1/auth/register", json=payload("QA@EXAMPLE.COM"), headers=HEADERS)
    assert response.status_code == 409
    assert auth_client.test_connection.scalar(select(__import__('sqlalchemy').func.count()).select_from(User)) == 1
    assert auth_client.test_connection.scalar(select(__import__('sqlalchemy').func.count()).select_from(UserAddress)) == 1


def test_login_logout_revokes_access_and_refresh(auth_client):
    register(auth_client)
    response = auth_client.post("/api/v1/auth/login", json={"email": "QA@EXAMPLE.COM", "password": PASSWORD}, headers=HEADERS)
    assert response.status_code == 200
    body = response.json(); raw = auth_client.cookies.get(security.COOKIE)
    assert auth_client.get("/api/v1/auth/me", headers=authorization(body)).status_code == 200
    logout = auth_client.post("/api/v1/auth/logout", headers=HEADERS)
    assert logout.status_code == 204 and "Max-Age=0" in logout.headers["set-cookie"]
    assert auth_client.get("/api/v1/auth/me", headers=authorization(body)).status_code == 401
    replace_cookie(auth_client, raw)
    assert auth_client.post("/api/v1/auth/refresh", headers=HEADERS).status_code == 401
    auth_client.cookies.clear()
    assert auth_client.post("/api/v1/auth/logout", headers=HEADERS).status_code == 204


def test_login_errors_are_generic(auth_client):
    register(auth_client)
    responses = [auth_client.post("/api/v1/auth/login", json={"email": email,"password": "WrongValue8"}, headers=HEADERS)
                 for email in ("qa@example.com", "absent@example.com")]
    assert all(r.status_code == 401 for r in responses)
    assert responses[0].json() == responses[1].json()


def test_refresh_rotates_and_replay_revokes_family(auth_client):
    first = register(auth_client)
    old = auth_client.cookies.get(security.COOKIE)
    expires = auth_client.test_connection.scalar(select(AuthSession.expires_at))
    response = auth_client.post("/api/v1/auth/refresh", headers=HEADERS)
    assert response.status_code == 200
    second = response.json(); new = auth_client.cookies.get(security.COOKIE)
    assert old != new and second["access_token"] != first["access_token"]
    assert auth_client.test_connection.scalar(select(AuthSession.expires_at)) == expires
    assert auth_client.get("/api/v1/auth/me", headers=authorization(second)).status_code == 200
    token = auth_client.test_connection.execute(select(RefreshToken.__table__).where(RefreshToken.token_hash == security.refresh_digest(old))).mappings().one()
    assert token["used_at"] is not None and token["replaced_by_id"] is not None
    replace_cookie(auth_client, old)
    assert auth_client.post("/api/v1/auth/refresh", headers=HEADERS).status_code == 401
    assert auth_client.get("/api/v1/auth/me", headers=authorization(second)).status_code == 401
    replace_cookie(auth_client, new)
    assert auth_client.post("/api/v1/auth/refresh", headers=HEADERS).status_code == 401


@pytest.mark.parametrize("mode", ["missing", "invalid", "unknown", "expired", "session_expired"])
def test_invalid_refresh(auth_client, mode):
    register(auth_client)
    if mode == "missing": auth_client.cookies.clear()
    if mode == "invalid": replace_cookie(auth_client, "not-a-token")
    if mode == "unknown": replace_cookie(auth_client, secrets.token_urlsafe(48))
    if mode == "expired":
        auth_client.test_connection.execute(update(RefreshToken).values(created_at=security.now()-timedelta(days=8), expires_at=security.now()-timedelta(days=1)))
    if mode == "session_expired":
        auth_client.test_connection.execute(update(AuthSession).values(created_at=security.now()-timedelta(days=8), expires_at=security.now()-timedelta(days=2)))
    response = auth_client.post("/api/v1/auth/refresh", headers=HEADERS)
    assert response.status_code == 401 and "Max-Age=0" in response.headers["set-cookie"]


@pytest.mark.parametrize("path", ["register", "login", "refresh", "logout"])
@pytest.mark.parametrize("headers", [{}, {"Origin": "http://localhost:5173"}, {"Origin": "https://evil.example","X-CSRF-Protection": "1"}, {"Origin": "null","X-CSRF-Protection": "1"}, {"Origin": "http://localhost:5173","X-CSRF-Protection": "bad"}, {**HEADERS, "Sec-Fetch-Site": "cross-site"}])
def test_cookie_flows_reject_csrf(auth_client, path, headers):
    response = auth_client.post(f"/api/v1/auth/{path}", json=payload() if path == "register" else {"email":"qa@example.com","password":PASSWORD} if path == "login" else None, headers=headers)
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "CSRF_REJECTED"


@pytest.mark.parametrize("mutation", ["expired", "signature", "algorithm", "audience", "issuer", "missing", "sid", "sub", "duration"])
def test_invalid_access_tokens(auth_client, mutation):
    body = register(auth_client); settings=auth_client.app.state.auth
    claims = security.decode_access(settings, body["access_token"])
    key = settings.secret; algorithm="HS256"
    if mutation == "expired": claims["iat"]-=3601;claims["exp"]-=3601
    if mutation == "signature": key=secrets.token_urlsafe(48)
    if mutation == "algorithm": algorithm="HS384"
    if mutation == "audience": claims["aud"]="other"
    if mutation == "issuer": claims["iss"]="other"
    if mutation == "missing": del claims["exp"]
    if mutation == "sid": claims["sid"]=str(uuid4())
    if mutation == "sub": claims["sub"]="not-numeric"
    if mutation == "duration": claims["exp"]+=3600
    raw=jwt.encode(claims,key,algorithm=algorithm)
    response=auth_client.get("/api/v1/auth/me",headers={"Authorization":"Bearer "+raw})
    assert response.status_code==401 and response.headers["www-authenticate"]=="Bearer"


def test_profile_changes_and_cannot_change_role(auth_client):
    body=register(auth_client); headers=authorization(body)
    changed=auth_client.patch("/api/v1/auth/me",json={"first_name":"Atualizado","email":"new@example.com","cpf":"529.982.247-25"},headers=headers)
    assert changed.status_code==200 and changed.json()["email"]=="new@example.com"
    assert auth_client.get("/api/v1/auth/me",headers=headers).json()["first_name"]=="Atualizado"
    for data in ({"role":"ADMIN"},{"id":1},{"first_name":None},{},{"cpf":"11111111111"}):
        assert auth_client.patch("/api/v1/auth/me",json=data,headers=headers).status_code==422


def test_email_update_conflict(auth_client):
    first=register(auth_client,"first@example.com")
    auth_client.cookies.clear()  # Outro navegador: não revogar a sessão do primeiro.
    register(auth_client,"second@example.com")
    assert auth_client.patch("/api/v1/auth/me",json={"email":"second@example.com"},headers=authorization(first)).status_code==409


def test_address_crud_and_ownership(auth_client):
    first=register(auth_client,"first@example.com"); first_headers=authorization(first)
    address=first["user"]["address"]; path=f"/api/v1/addresses/{address['id']}"
    assert auth_client.get(path,headers=first_headers).status_code==200
    assert len(auth_client.get('/api/v1/addresses',headers=first_headers).json())==1
    assert auth_client.post('/api/v1/addresses',json=payload()['address'],headers=first_headers).status_code==409
    auth_client.cookies.clear()
    second=register(auth_client,"second@example.com"); other=authorization(second)
    for method in ('get','patch','delete'):
        kwargs={'json':{'number':'20'}} if method=='patch' else {}
        assert getattr(auth_client,method)(path,headers=other,**kwargs).status_code==404
    updated=auth_client.patch(path,json={'number':'S/N','complement':None,'state':'rj'},headers=first_headers)
    assert updated.status_code==200 and updated.json()['state']=='RJ'
    assert auth_client.delete(path,headers=first_headers).status_code==204
    assert auth_client.get(path,headers=first_headers).status_code==404
    assert auth_client.get('/api/v1/auth/me',headers=first_headers).json()['address'] is None
    assert auth_client.post('/api/v1/addresses',json=payload()['address'],headers=first_headers).status_code==201


@pytest.mark.parametrize("data", [{"postal_code":"123"},{"postal_code":"1234567A"},{"state":"XX"},{"number":""},{"user_id":1}])
def test_invalid_addresses(auth_client,data):
    body=register(auth_client); path=f"/api/v1/addresses/{body['user']['address']['id']}"
    assert auth_client.patch(path,json=data,headers=authorization(body)).status_code==422


@pytest.mark.parametrize("path", ["/api/v1/auth/me","/api/v1/addresses","/api/v1/addresses/1"])
def test_cookie_does_not_authenticate_bearer_endpoints(auth_client,path):
    register(auth_client)
    assert auth_client.get(path).status_code==401


def test_authorization_uses_server_role(auth_client):
    @auth_client.app.get('/test-only-admin',dependencies=[Depends(accounts.require_admin)])
    def guarded(): return {'ok':True}
    client=register(auth_client)
    assert auth_client.get('/test-only-admin',headers=authorization(client)).status_code==403
    auth_client.test_connection.execute(insert(User).values(first_name='Admin',last_name='Temporário',email='admin@example.com',password_hash=security.HASHER.hash(PASSWORD),role='ADMIN',cpf=None))
    response=auth_client.post('/api/v1/auth/login',json={'email':'admin@example.com','password':PASSWORD},headers=HEADERS)
    assert response.status_code==200
    assert auth_client.get('/test-only-admin',headers=authorization(response.json())).status_code==200


def test_production_cookie_secure(auth_client, monkeypatch):
    monkeypatch.setenv('AUTH_ALLOWED_ORIGINS','https://localhost:5173,https://localhost:8000')
    production=create_app(environment='production')
    production.dependency_overrides[accounts.account_connection]=auth_client.app.dependency_overrides[accounts.account_connection]
    with TestClient(production,base_url='https://localhost') as client:
        response=client.post('/api/v1/auth/register',json=payload(),headers={'Origin':'https://localhost:5173','X-CSRF-Protection':'1'})
        assert response.status_code==201 and 'Secure' in response.headers['set-cookie']


def test_cors_allowlist(auth_client):
    good=auth_client.options('/api/v1/auth/refresh',headers={'Origin':'http://localhost:5173','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'X-CSRF-Protection'})
    assert good.status_code==200 and good.headers['access-control-allow-credentials']=='true'
    bad=auth_client.options('/api/v1/auth/refresh',headers={'Origin':'https://evil.example','Access-Control-Request-Method':'POST'})
    assert bad.status_code==400 and 'access-control-allow-origin' not in bad.headers


@pytest.mark.parametrize("mode",['found','missing_fields','not_found','timeout','invalid'])
def test_postal_service(auth_client,monkeypatch,mode):
    async def get(self,url):
        if mode=='timeout':raise httpx.ReadTimeout('private')
        data={'cep':'01001-000','logradouro':'Praça fictícia','bairro':'Centro','localidade':'São Paulo','uf':'SP'}
        if mode=='missing_fields':data={'cep':'01001-000'}
        if mode=='not_found':data={'erro':True}
        if mode=='invalid':data=[]
        return httpx.Response(200,json=data,request=httpx.Request('GET',url))
    monkeypatch.setattr(httpx.AsyncClient,'get',get)
    response=auth_client.get('/api/v1/postal-codes/01001000')
    assert response.status_code==({'not_found':404,'timeout':503,'invalid':503}.get(mode,200))
    if mode=='missing_fields':assert response.json()['street']==''


def test_manual_address_does_not_call_viacep(auth_client,monkeypatch):
    async def forbidden(*args,**kwargs):raise AssertionError('Consulta externa não permitida')
    monkeypatch.setattr(httpx.AsyncClient,'get',forbidden)
    assert auth_client.post('/api/v1/auth/register',json=payload(),headers=HEADERS).status_code==201
    assert auth_client.get('/api/v1/postal-codes/123').status_code==422


def test_real_runtime_transaction_without_credentials():
    # Exercita a dependência real e o commit/rollback funcional sem criar usuários.
    with TestClient(create_app(environment='development')) as client:
        assert client.get('/api/v1/auth/me').status_code==401
        assert client.post('/api/v1/auth/logout',headers=HEADERS).status_code==204


def test_real_runtime_rejects_wrong_identity(monkeypatch):
    def refuse(*args,**kwargs):raise RuntimeError('private')
    monkeypatch.setattr(accounts,'verify_connection',refuse)
    with TestClient(create_app(environment='development')) as client:
        assert client.get('/api/v1/auth/me').status_code==503


def test_real_runtime_rejects_ddl_privileges(monkeypatch):
    import sqlalchemy as sa
    original=sa.Connection.scalar
    def unsafe(self,statement,*args,**kwargs):
        if str(statement).startswith('SELECT has_database_privilege'):return True
        return original(self,statement,*args,**kwargs)
    monkeypatch.setattr(sa.Connection,'scalar',unsafe)
    with TestClient(create_app(environment='development')) as client:
        response=client.get('/api/v1/auth/me')
        assert response.status_code==503 and response.json()['error']['code']=='ACCOUNT_UNAVAILABLE'


def test_login_upgrades_old_argon2_parameters(auth_client):
    body=register(auth_client)
    from argon2 import PasswordHasher
    old=PasswordHasher(time_cost=1,memory_cost=8192,parallelism=1).hash(PASSWORD)
    auth_client.test_connection.execute(update(User).where(User.id==body['user']['id']).values(password_hash=old))
    assert auth_client.post('/api/v1/auth/login',json={'email':'qa@example.com','password':PASSWORD},headers=HEADERS).status_code==200
    new=auth_client.test_connection.scalar(select(User.password_hash).where(User.id==body['user']['id']))
    assert not security.HASHER.check_needs_rehash(new) and new!=old


def test_expired_session_rejects_unexpired_access(auth_client):
    body=register(auth_client)
    auth_client.test_connection.execute(update(AuthSession).values(created_at=security.now()-timedelta(days=8),expires_at=security.now()-timedelta(days=2)))
    assert auth_client.get('/api/v1/auth/me',headers=authorization(body)).status_code==401


@pytest.mark.parametrize('data',[{}, {'number':None}, {'state':None}])
def test_address_patch_requires_non_null_data(auth_client,data):
    body=register(auth_client)
    assert auth_client.patch(f"/api/v1/addresses/{body['user']['address']['id']}",json=data,headers=authorization(body)).status_code==422


def test_profile_cannot_clear_required_cpf(auth_client):
    body=register(auth_client)
    assert auth_client.patch('/api/v1/auth/me',json={'cpf':None},headers=authorization(body)).status_code==422


@pytest.mark.parametrize('mode',['wrong_code','wrong_field_type'])
def test_postal_response_integrity(auth_client,monkeypatch,mode):
    async def get(self,url):
        data={'cep':'99999-999'} if mode=='wrong_code' else {'cep':'01001-000','logradouro':123}
        return httpx.Response(200,json=data,request=httpx.Request('GET',url))
    monkeypatch.setattr(httpx.AsyncClient,'get',get)
    assert auth_client.get('/api/v1/postal-codes/01001000').status_code==503


def test_secret_and_origin_configuration_fail_closed(monkeypatch):
    monkeypatch.setenv('JWT_SECRET','short')
    with pytest.raises(ValueError):security.AuthSettings.load('development')
    monkeypatch.setenv('JWT_SECRET',secrets.token_urlsafe(48))
    for origin in ('*','https://localhost/path','http://localhost:5173','https://user:password@localhost'):
        monkeypatch.setenv('AUTH_ALLOWED_ORIGINS',origin)
        with pytest.raises(ValueError):security.AuthSettings.load('production')
