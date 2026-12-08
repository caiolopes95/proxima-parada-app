"""Conexões locais separadas; importar este módulo não abre conexão."""

import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.pool import NullPool

SCHEMA = "proxima_parada"
OPTIONS = "-csearch_path=proxima_parada -ctimezone=UTC"


def database_url(*, migration=False):
    if os.getenv('APP_ENV', 'development') == 'development':
        load_dotenv(Path(__file__).resolve().parents[1] / '.env')
    key = "MIGRATION_DATABASE_URL" if migration else "DATABASE_URL"
    value = os.getenv(key)
    if not value:
        raise RuntimeError(f"Defina {key} no ambiente local.")
    url = make_url(value)
    environment = os.getenv('APP_ENV', 'development')
    if environment not in ('development', 'qa', 'production'):
        raise RuntimeError('APP_ENV inválido.')
    if environment != 'development':
        prefix = 'MIGRATION_DATABASE_EXPECTED_USER' if migration else 'DATABASE_EXPECTED_USER'
        expected = (os.getenv('DATABASE_EXPECTED_HOST'), os.getenv('DATABASE_EXPECTED_PORT'),
                    os.getenv('DATABASE_EXPECTED_NAME'), os.getenv(prefix))
        if (not all(expected) or (url.host, str(url.port or 5432), url.database, url.username) != expected
            or os.getenv('DATABASE_SCHEMA', SCHEMA) != SCHEMA or url.drivername != 'postgresql+psycopg'
            or set(url.query) - {'options', 'passfile', 'sslmode', 'sslrootcert'}
            or url.query.get('options') != OPTIONS
            or (not migration and url.username == os.getenv('MIGRATION_DATABASE_EXPECTED_USER'))):
            raise RuntimeError('Conexão não corresponde à identidade explícita do ambiente.')
        if not (environment == 'qa' and url.host in ('localhost', '127.0.0.1', '::1')) and url.query.get('sslmode') != 'verify-full':
            raise RuntimeError('Configure TLS verify-full para o PostgreSQL remoto.')
        return url
    expected_user = "proxima_parada_owner" if migration else "proxima_parada_app"
    allowed_query = {"options"} if migration else {"options", "passfile"}
    if (
        os.getenv("DATABASE_SCHEMA", SCHEMA) != SCHEMA
        or url.drivername != "postgresql+psycopg"
        or url.host != "localhost"
        or url.port != 5432
        or url.database != "proxima_parada"
        or url.username != expected_user
        or set(url.query) - allowed_query
        or url.query.get("options") != OPTIONS
    ):
        raise RuntimeError("Conexão fora do banco local e papel autorizados.")
    return url


def project_engine(*, migration=False):
    # hostaddr impede resolução de localhost para destino externo.
    url = database_url(migration=migration)
    local = os.getenv('APP_ENV', 'development') == 'development'
    return create_engine(
        url,
        poolclass=NullPool,
        hide_parameters=True,
        connect_args={**({'hostaddr': '127.0.0.1'} if local else {}), 'connect_timeout': 5},
    )


def verify_connection(connection, *, migration=False):
    if os.getenv('APP_ENV', 'development') != 'development':
        url = database_url(migration=migration)
        row = connection.execute(text('SELECT current_database(),current_user,inet_server_port(),current_schema(),current_setting(\'server_version_num\')::int')).one()
        if not (row[0] == url.database and row[1] == url.username and row[2] == (url.port or 5432)
                and row[3] == SCHEMA and 170000 <= row[4] < 180000):
            raise RuntimeError('Identidade do PostgreSQL diferente do ambiente configurado.')
        return
    expected_user = "proxima_parada_owner" if migration else "proxima_parada_app"
    row = connection.execute(text(
        "SELECT current_database(), current_user, host(inet_server_addr()), "
        "inet_server_port(), current_schema(), "
        "current_setting('server_version_num')::int"
    )).one()
    if not (
        row[0] == "proxima_parada" and row[1] == expected_user
        and row[2] == "127.0.0.1" and row[3] == 5432
        and row[4] == SCHEMA and 170000 <= row[5] < 180000
    ):
        raise RuntimeError("Identidade do PostgreSQL diferente da autorizada.")
