"""Contas, sessão e endereço próprio; sem endpoints de administração."""

from datetime import timedelta
import secrets
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Path, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import Connection, delete, insert, select, update, text
from sqlalchemy.exc import IntegrityError

from app.account_schemas import AddressInput, AddressPatch, AddressResponse, LoginInput, ProfilePatch, ProfileResponse, RegisterInput, SessionResponse
from app.database import verify_connection
from app.errors import CatalogConnectionError, error_response
from app.models import AuthSession, RefreshToken, User, UserAddress
from app.schemas import ErrorResponse
from app import security

router = APIRouter(prefix="/api/v1", tags=["Contas e autenticação"], responses={
    401: {"model": ErrorResponse}, 403: {"model": ErrorResponse},
    404: {"model": ErrorResponse}, 409: {"model": ErrorResponse},
    422: {"model": ErrorResponse}, 503: {"model": ErrorResponse},
})
bearer = HTTPBearer(auto_error=False)
ID = Annotated[int, Path(ge=1, le=9223372036854775807)]


def fail(status, code, message):
    raise HTTPException(status, detail={"code": code, "message": message},
                        headers={"WWW-Authenticate": "Bearer"} if status == 401 else None)


def account_connection(request: Request):
    with request.app.state.catalog_engine.connect() as connection, connection.begin():
        connection.execute(text("SET LOCAL statement_timeout = '5s'"))
        try:
            verify_connection(connection)
        except RuntimeError as exc:
            raise CatalogConnectionError() from exc
        if connection.scalar(text(
            "SELECT has_database_privilege(current_user,current_database(),'CREATE') "
            "OR has_database_privilege(current_user,current_database(),'TEMP') "
            "OR has_schema_privilege(current_user,'public','CREATE') "
            "OR has_schema_privilege(current_user,'proxima_parada','CREATE')"
        )):
            raise CatalogConnectionError()
        yield connection


DB = Annotated[Connection, Depends(account_connection, scope="function")]


def csrf(request: Request, x_csrf_protection: Annotated[str | None, Header(
    alias="X-CSRF-Protection", description="Enviar 1; Origin também deve pertencer à allowlist.", examples=["1"]
)] = None):
    if (len(request.headers.getlist("origin")) != 1
        or request.headers.get("origin") not in request.app.state.auth.origins
        or x_csrf_protection != "1"
        or request.headers.get("sec-fetch-site") == "cross-site"):
        fail(403, "CSRF_REJECTED", "Origem ou proteção CSRF inválida.")


def current_user(request: Request, connection: DB,
                 credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    try:
        if credentials is None:
            raise ValueError()
        claims = security.decode_access(request.app.state.auth, credentials.credentials)
    except (jwt.PyJWTError, ValueError, TypeError, KeyError):
        fail(401, "AUTH_REQUIRED", "Autenticação ausente, inválida ou expirada.")
    user = connection.execute(select(User.__table__).join(AuthSession, AuthSession.user_id == User.id).where(
        User.id == int(claims["sub"]), AuthSession.id == UUID(claims["sid"]),
        AuthSession.revoked_at.is_(None), AuthSession.expires_at > security.now(),
    )).mappings().first()
    if user is None:
        fail(401, "AUTH_REQUIRED", "Autenticação ausente, inválida ou expirada.")
    return user


Principal = Annotated[dict, Depends(current_user)]


def require_admin(user: Principal):
    if user["role"] != "ADMIN":
        fail(403, "FORBIDDEN", "Permissão insuficiente.")
    return user


def public_address(row):
    return AddressResponse(**{key: row[key] for key in AddressResponse.model_fields})


def profile(connection, user):
    address = connection.execute(select(UserAddress.__table__).where(UserAddress.user_id == user["id"])).mappings().first()
    return ProfileResponse(**{key: user[key] for key in ("id", "first_name", "last_name", "email", "role")},
                           address=public_address(address) if address else None)


def revoke_session(connection, session_id):
    moment = security.now()
    connection.execute(update(AuthSession).where(AuthSession.id == session_id).values(revoked_at=moment))
    connection.execute(update(RefreshToken).where(RefreshToken.session_id == session_id).values(revoked_at=moment))


def locked_refresh(connection, raw):
    digest = security.refresh_digest(raw)
    if digest is None:
        return None, None
    # Ordem invariável: localizar família, bloquear sessão, reler token sob lock.
    session_id = connection.scalar(select(RefreshToken.session_id).where(RefreshToken.token_hash == digest))
    if session_id is None:
        return None, None
    session = connection.execute(select(AuthSession.__table__).where(AuthSession.id == session_id).with_for_update()).mappings().first()
    token = connection.execute(select(RefreshToken.__table__).where(RefreshToken.token_hash == digest).with_for_update()).mappings().first()
    return session, token


def session_response(connection, request, response, user, session_id, expires_at):
    raw = secrets.token_urlsafe(48)
    token_id = uuid4()
    connection.execute(insert(RefreshToken).values(
        id=token_id, session_id=session_id, token_hash=security.refresh_digest(raw),
        created_at=security.now(), expires_at=expires_at,
    ))
    security.set_refresh(response, raw, expires_at, request.app.state.auth)
    body = SessionResponse(user=profile(connection, user), access_token=security.access_token(request.app.state.auth, user["id"], session_id))
    return body, token_id


def new_session(connection, request, response, user):
    previous, _ = locked_refresh(connection, request.cookies.get(security.COOKIE))
    if previous is not None:
        revoke_session(connection, previous["id"])
    moment = security.now()
    session_id = uuid4()
    expires_at = moment + timedelta(days=7)
    connection.execute(insert(AuthSession).values(id=session_id, user_id=user["id"], created_at=moment, expires_at=expires_at))
    return session_response(connection, request, response, user, session_id, expires_at)[0]


@router.post("/auth/register", response_model=SessionResponse, status_code=201, dependencies=[Depends(csrf)], summary="Cadastrar CLIENTE e iniciar sessão")
def register(data: RegisterInput, request: Request, response: Response, connection: DB):
    try:
        with connection.begin_nested():
            user = connection.execute(insert(User).values(
                first_name=data.first_name, last_name=data.last_name, email=str(data.email), cpf=data.cpf,
                password_hash=security.HASHER.hash(data.password.get_secret_value()), role="CLIENTE",
            ).returning(User.__table__)).mappings().one()
            connection.execute(insert(UserAddress).values(user_id=user["id"], **data.address.model_dump()))
    except IntegrityError:
        fail(409, "EMAIL_EXISTS", "E-mail já cadastrado.")
    return new_session(connection, request, response, user)


@router.post("/auth/login", response_model=SessionResponse, dependencies=[Depends(csrf)], summary="Entrar com e-mail e senha")
def login(data: LoginInput, request: Request, response: Response, connection: DB):
    user = connection.execute(select(User.__table__).where(User.email == str(data.email))).mappings().first()
    valid = security.password_matches(user["password_hash"] if user else security.DUMMY_HASH, data.password.get_secret_value())
    if not valid or user is None:
        fail(401, "INVALID_CREDENTIALS", "E-mail ou senha inválidos.")
    if security.HASHER.check_needs_rehash(user["password_hash"]):
        connection.execute(update(User).where(User.id == user["id"]).values(password_hash=security.HASHER.hash(data.password.get_secret_value())))
    return new_session(connection, request, response, user)


@router.post("/auth/refresh", response_model=SessionResponse, dependencies=[Depends(csrf)], summary="Rotacionar refresh e renovar acesso")
def refresh(request: Request, response: Response, connection: DB):
    session, token = locked_refresh(connection, request.cookies.get(security.COOKIE))
    moment = security.now()
    if session is not None and token is not None:
        invalid = (session["revoked_at"] is not None or session["expires_at"] <= moment
                   or token["expires_at"] <= moment or token["used_at"] is not None or token["revoked_at"] is not None)
        if not invalid:
            user = connection.execute(select(User.__table__).where(User.id == session["user_id"])).mappings().one()
            body, replacement = session_response(connection, request, response, user, session["id"], session["expires_at"])
            connection.execute(update(RefreshToken).where(RefreshToken.id == token["id"]).values(used_at=moment, replaced_by_id=replacement))
            return body
        revoke_session(connection, session["id"])
    # Retornar resposta em vez de lançar exceção preserva o commit da revogação.
    result = error_response(401, "REFRESH_INVALID", "Sessão inválida ou expirada. Entre novamente.")
    security.clear_refresh(result, request.app.state.auth)
    return result


@router.post("/auth/logout", status_code=204, dependencies=[Depends(csrf)], summary="Revogar sessão e limpar refresh")
def logout(request: Request, connection: DB):
    session, _ = locked_refresh(connection, request.cookies.get(security.COOKIE))
    if session is not None:
        revoke_session(connection, session["id"])
    response = Response(status_code=204)
    security.clear_refresh(response, request.app.state.auth)
    return response


@router.get("/auth/me", response_model=ProfileResponse, summary="Consultar perfil próprio")
def me(user: Principal, connection: DB, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return profile(connection, user)


@router.patch("/auth/me", response_model=ProfileResponse, summary="Atualizar perfil próprio")
def update_profile(data: ProfilePatch, user: Principal, connection: DB, response: Response):
    try:
        with connection.begin_nested():
            updated = connection.execute(update(User).where(User.id == user["id"]).values(**data.model_dump(exclude_unset=True)).returning(User.__table__)).mappings().one()
    except IntegrityError:
        fail(409, "EMAIL_EXISTS", "E-mail já cadastrado.")
    response.headers["Cache-Control"] = "no-store"
    return profile(connection, updated)


def own_address(connection, user, id):
    address = connection.execute(select(UserAddress.__table__).where(UserAddress.id == id, UserAddress.user_id == user["id"])).mappings().first()
    if address is None:
        fail(404, "ADDRESS_NOT_FOUND", "Endereço não encontrado.")
    return address


@router.get("/addresses", response_model=list[AddressResponse], summary="Consultar endereço da conta")
def addresses(user: Principal, connection: DB):
    return [public_address(row) for row in connection.execute(select(UserAddress.__table__).where(UserAddress.user_id == user["id"])).mappings()]


@router.post("/addresses", response_model=AddressResponse, status_code=201, summary="Cadastrar endereço único da conta")
def create_address(data: AddressInput, user: Principal, connection: DB):
    try:
        with connection.begin_nested():
            row = connection.execute(insert(UserAddress).values(user_id=user["id"], **data.model_dump()).returning(UserAddress.__table__)).mappings().one()
    except IntegrityError:
        fail(409, "ADDRESS_EXISTS", "A conta já possui endereço cadastrado.")
    return public_address(row)


@router.get("/addresses/{id}", response_model=AddressResponse, summary="Consultar endereço próprio")
def address_detail(id: ID, user: Principal, connection: DB):
    return public_address(own_address(connection, user, id))


@router.patch("/addresses/{id}", response_model=AddressResponse, summary="Atualizar endereço próprio")
def update_address(id: ID, data: AddressPatch, user: Principal, connection: DB):
    own_address(connection, user, id)
    row = connection.execute(update(UserAddress).where(UserAddress.id == id, UserAddress.user_id == user["id"]).values(**data.model_dump(exclude_unset=True)).returning(UserAddress.__table__)).mappings().one()
    return public_address(row)


@router.delete("/addresses/{id}", status_code=204, summary="Excluir endereço próprio")
def delete_address(id: ID, user: Principal, connection: DB):
    own_address(connection, user, id)
    connection.execute(delete(UserAddress).where(UserAddress.id == id, UserAddress.user_id == user["id"]))
    return Response(status_code=204, headers={"Cache-Control": "no-store"})
