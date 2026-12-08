import secrets
import pytest
from app.database import database_url
from app.security import AuthSettings
from qa_database import require_disposable_database


@pytest.mark.parametrize("environment,host,port,name", [
    ("development", "127.0.0.1", "55445", "proxima_parada_test_0123456789ab"),
    ("production", "127.0.0.1", "55445", "proxima_parada_test_0123456789ab"),
    ("qa", "127.0.0.1", "5432", "proxima_parada_test_0123456789ab"),
    ("qa", "127.0.0.1", "55445", "proxima_parada"),
    ("qa", "db.example.invalid", "55445", "proxima_parada_test_0123456789ab"),
])
def test_integration_guard_rejects_shared_database(monkeypatch, environment, host, port, name):
    monkeypatch.setenv("APP_ENV", environment)
    monkeypatch.setenv("DATABASE_EXPECTED_HOST", host)
    monkeypatch.setenv("DATABASE_EXPECTED_PORT", port)
    monkeypatch.setenv("DATABASE_EXPECTED_NAME", name)
    target = f"@{host}:{port}/{name}?options=-csearch_path%3Dproxima_parada%20-ctimezone%3DUTC&sslmode=verify-full"
    monkeypatch.setenv("DATABASE_URL", f"postgresql+psycopg://proxima_parada_app{target}")
    monkeypatch.setenv("MIGRATION_DATABASE_URL", f"postgresql+psycopg://proxima_parada_owner{target}")
    with pytest.raises(RuntimeError, match="PostgreSQL descartável"):
        require_disposable_database()


def test_integration_guard_accepts_provisioned_database():
    require_disposable_database()


def test_production_database_refuses_local_credentials_without_explicit_identity(monkeypatch):
    monkeypatch.setenv('APP_ENV', 'production')
    monkeypatch.delenv('DATABASE_EXPECTED_HOST', raising=False)
    with pytest.raises(RuntimeError): database_url()

def test_remote_database_requires_verified_tls_and_expected_identity(monkeypatch):
    monkeypatch.setenv('APP_ENV', 'production')
    values = {'DATABASE_EXPECTED_HOST':'db.example.invalid','DATABASE_EXPECTED_PORT':'5432','DATABASE_EXPECTED_NAME':'example',
        'DATABASE_EXPECTED_USER':'app_role','MIGRATION_DATABASE_EXPECTED_USER':'owner_role'}
    for key,value in values.items(): monkeypatch.setenv(key,value)
    base='postgresql+psycopg://app_role@db.example.invalid:5432/example?options=-csearch_path%3Dproxima_parada%20-ctimezone%3DUTC'
    monkeypatch.setenv('DATABASE_URL',base)
    with pytest.raises(RuntimeError): database_url()
    monkeypatch.setenv('DATABASE_URL',base+'&sslmode=verify-full')
    assert database_url().host=='db.example.invalid'
    monkeypatch.setenv('DATABASE_EXPECTED_NAME','other')
    with pytest.raises(RuntimeError): database_url()

def test_production_auth_has_no_local_origin_fallback(monkeypatch):
    monkeypatch.setenv('JWT_SECRET',secrets.token_urlsafe(48))
    monkeypatch.delenv('AUTH_ALLOWED_ORIGINS',raising=False)
    with pytest.raises(ValueError):AuthSettings.load('production')
    monkeypatch.setenv('AUTH_ALLOWED_ORIGINS','https://store.example.invalid')
    assert AuthSettings.load('production').secure
    assert AuthSettings.load('qa').secure
