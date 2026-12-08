"""Argon2id, JWT e cookies. Nunca registrar material de autenticação."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import os
import re
import secrets
from urllib.parse import urlsplit
from uuid import UUID, uuid4

from argon2 import PasswordHasher, Type
from argon2.exceptions import VerificationError, InvalidHashError
import jwt

HASHER = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1, type=Type.ID)
DUMMY_HASH = HASHER.hash(secrets.token_urlsafe(32))
COOKIE = "pp_refresh"
COOKIE_PATH = "/api/v1/auth"
ISSUER = "proxima-parada"
AUDIENCE = "proxima-parada-api"


def now():
    return datetime.now(timezone.utc)


@dataclass(frozen=True, repr=False)
class AuthSettings:
    secret: str
    origins: tuple[str, ...]
    secure: bool

    @classmethod
    def load(cls, environment):
        secret = os.getenv("JWT_SECRET", "")
        if len(secret.encode()) < 32:
            raise ValueError("Configure JWT_SECRET aleatório com pelo menos 32 bytes no ambiente local.")
        secure = environment != 'development'
        scheme = "https" if secure else "http"
        raw = os.getenv('AUTH_ALLOWED_ORIGINS')
        if raw is None:
            if secure:
                raise ValueError('AUTH_ALLOWED_ORIGINS explícito é obrigatório fora de development.')
            raw = 'http://localhost:5173,http://localhost:8000'
        origins = tuple(value.strip() for value in raw.split(","))
        for origin in origins:
            parsed = urlsplit(origin)
            if (not parsed.hostname or parsed.scheme not in ("http", "https")
                or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment
                or "*" in origin or (secure and parsed.scheme != "https")):
                raise ValueError("AUTH_ALLOWED_ORIGINS deve conter origens exatas e HTTPS em produção.")
        return cls(secret, origins, secure)


def password_matches(encoded, password):
    try:
        return HASHER.verify(encoded, password)
    except (VerificationError, InvalidHashError):
        return False


def refresh_digest(raw):
    if not raw or not re.fullmatch(r"[A-Za-z0-9_-]{64}", raw):
        return None
    return hashlib.sha256(raw.encode()).hexdigest()


def access_token(settings, user_id, session_id):
    issued = int(now().timestamp())
    return jwt.encode({
        "sub": str(user_id), "sid": str(session_id), "jti": str(uuid4()),
        "iat": issued, "exp": issued + 1800, "iss": ISSUER, "aud": AUDIENCE,
    }, settings.secret, algorithm="HS256")


def decode_access(settings, raw):
    claims = jwt.decode(raw, settings.secret, algorithms=["HS256"], issuer=ISSUER, audience=AUDIENCE,
                        options={"require": ["sub", "sid", "jti", "iat", "exp", "iss", "aud"]})
    if not claims["sub"].isdigit() or not 0 < int(claims["sub"]) <= 9223372036854775807:
        raise ValueError("Invalid subject")
    UUID(claims["sid"])
    UUID(claims["jti"])
    if not 0 < claims["exp"] - claims["iat"] <= 1800:
        raise ValueError("Invalid duration")
    return claims


def set_refresh(response, raw, expires_at, settings):
    response.set_cookie(COOKIE, raw, max_age=max(0, int((expires_at - now()).total_seconds())),
                        expires=expires_at, path=COOKIE_PATH, httponly=True,
                        secure=settings.secure, samesite="lax")
    response.headers["Cache-Control"] = "no-store"


def clear_refresh(response, settings):
    response.delete_cookie(COOKIE, path=COOKIE_PATH, httponly=True, secure=settings.secure, samesite="lax")
    response.headers["Cache-Control"] = "no-store"
