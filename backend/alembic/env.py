"""Migrações restritas ao schema do projeto e à conexão owner."""

from alembic import context
from sqlalchemy import text

from app.database import SCHEMA, database_url, project_engine, verify_connection
from app.models import Base

target_metadata = Base.metadata


def include_name(name, type_, parent_names):
    # Não inspecionar nem propor remoção de objetos de outros schemas.
    if type_ == "schema":
        return name == SCHEMA
    return True


def run_migrations_offline():
    context.configure(
        url=database_url(migration=True),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        version_table_schema=SCHEMA,
        include_schemas=True,
        include_name=include_name,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    # Usar public como schema padrão da sessão de inspeção faz o Alembic refletir
    # proxima_parada explicitamente, igual à metadata. Toda DDL é qualificada.
    engine = project_engine(migration=True)
    try:
        with engine.connect() as connection:
            with connection.begin():
                verify_connection(connection, migration=True)
                connection.execute(text("SET LOCAL search_path = public"))
                connection.dialect.default_schema_name = "public"
                context.configure(
                    connection=connection,
                    target_metadata=target_metadata,
                    version_table_schema=SCHEMA,
                    include_schemas=True,
                    include_name=include_name,
                    compare_type=True,
                )
                with context.begin_transaction():
                    context.run_migrations()
    finally:
        engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
