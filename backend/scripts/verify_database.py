"""Inspeção local somente de leitura da estrutura e privilégios da Entrega 2."""

import json
import re

import sqlalchemy as sa

from app.database import SCHEMA, project_engine, verify_connection
from app.models import Base

RIGHTS = {
    "categories": {"SELECT"},
    "users": {"SELECT", "INSERT", "UPDATE"},
    "user_addresses": {"SELECT", "INSERT", "UPDATE", "DELETE"},
    "products": {"SELECT", "INSERT", "UPDATE"},
    "product_colors": {"SELECT", "INSERT", "UPDATE", "DELETE"},
    "auth_sessions": {"SELECT", "INSERT", "UPDATE"},
    "refresh_tokens": {"SELECT", "INSERT", "UPDATE"},
    "orders": {"SELECT", "INSERT"},
    "order_items": {"SELECT", "INSERT"},
    'favorites': {'SELECT', 'INSERT', 'DELETE'},
}
ALL_RIGHTS = ("SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def inspect_structure():
    engine = project_engine(migration=True)
    totals = {"tables": 0, "primary_keys": 0, "foreign_keys": 0,
              "unique_constraints": 0, "check_constraints": 0, "indexes": 0}
    try:
        with engine.connect() as connection, connection.begin():
            connection.execute(sa.text("SET TRANSACTION READ ONLY"))
            verify_connection(connection, migration=True)
            inspector = sa.inspect(connection)
            names = set(inspector.get_table_names(schema=SCHEMA))
            expected = {table.name for table in Base.metadata.tables.values()}
            require(names == expected | {"alembic_version"}, "Tabelas inesperadas ou ausentes.")
            for table in Base.metadata.tables.values():
                pk = inspector.get_pk_constraint(table.name, schema=SCHEMA)
                require(pk["constrained_columns"] == [c.name for c in table.primary_key], f"PK divergente: {table.name}")
                totals["primary_keys"] += 1
                columns = {c["name"]: c for c in inspector.get_columns(table.name, schema=SCHEMA)}
                require(set(columns) == set(table.columns.keys()), f"Colunas divergentes: {table.name}")
                for column in table.columns:
                    actual = columns[column.name]
                    require(actual["nullable"] == column.nullable, f"Nulabilidade divergente: {table.name}.{column.name}")
                    require(
                        str(actual["type"].compile(dialect=engine.dialect)) == str(column.type.compile(dialect=engine.dialect)),
                        f"Tipo divergente: {table.name}.{column.name}",
                    )
                    if column.identity is not None:
                        require(actual.get("identity") is not None, f"Identity ausente: {table.name}")
                actual_fks = {fk["name"]: fk for fk in inspector.get_foreign_keys(table.name, schema=SCHEMA)}
                expected_fks = {fk.name: fk for fk in table.foreign_key_constraints}
                require(set(actual_fks) == set(expected_fks), f"FKs divergentes: {table.name}")
                for name, fk in expected_fks.items():
                    actual = actual_fks[name]
                    require(actual["constrained_columns"] == [e.parent.name for e in fk.elements], f"Colunas FK divergentes: {name}")
                    require(actual["referred_schema"] == SCHEMA and actual["referred_table"] == fk.referred_table.name, f"Destino FK divergente: {name}")
                    require(actual["referred_columns"] == [e.column.name for e in fk.elements], f"Referências divergentes: {name}")
                totals["foreign_keys"] += len(actual_fks)
                for kind, getter, counter in (
                    (sa.UniqueConstraint, inspector.get_unique_constraints, "unique_constraints"),
                    (sa.CheckConstraint, inspector.get_check_constraints, "check_constraints"),
                ):
                    actual = {c["name"]: c for c in getter(table.name, schema=SCHEMA)}
                    expected_constraints = {c.name: c for c in table.constraints if isinstance(c, kind)}
                    require(set(actual) == set(expected_constraints), f"Restrições divergentes: {table.name}/{counter}")
                    if kind is sa.UniqueConstraint:
                        for name, constraint in expected_constraints.items():
                            require(actual[name]["column_names"] == [c.name for c in constraint.columns], f"Unicidade divergente: {name}")
                    totals[counter] += len(actual)
                indexes = {i["name"]: i for i in inspector.get_indexes(table.name, schema=SCHEMA) if not i.get("duplicates_constraint")}
                require(set(indexes) == {i.name for i in table.indexes}, f"Índices divergentes: {table.name}")
                for index in table.indexes:
                    actual = indexes[index.name]
                    if None in actual['column_names']:
                        normalize = lambda expression: re.sub(r'\s+|::text|"', '', str(expression)).replace(table.name + '.', '')
                        require([normalize(e) for e in actual.get('expressions', [])] ==
                                [normalize(e.compile(dialect=engine.dialect)) for e in index.expressions],
                                f'Expressão de índice divergente: {index.name}')
                    else:
                        require(actual['column_names'] == [c.name for c in index.columns], f'Colunas de índice divergentes: {index.name}')
                    require(actual['unique'] == index.unique, f'Unicidade de índice divergente: {index.name}')
                totals["indexes"] += len(indexes)
                totals["tables"] += 1
            require(connection.scalar(sa.text(
                "SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace "
                "WHERE n.nspname=:schema AND NOT c.convalidated"
            ), {"schema": SCHEMA}) == 0, "Há restrições não validadas.")
            require(connection.scalar(sa.text(
                "SELECT count(*) FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid "
                "JOIN pg_namespace n ON n.oid=c.relnamespace "
                "WHERE n.nspname=:schema AND (NOT i.indisvalid OR NOT i.indisready)"
            ), {"schema": SCHEMA}) == 0, "Há índices inválidos.")
            require(connection.scalar(sa.text(
                "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
                "WHERE n.nspname=:schema AND pg_get_userbyid(c.relowner)<>'proxima_parada_owner'"
            ), {"schema": SCHEMA}) == 0, "Propriedade de objetos divergente.")
            revision = connection.scalar(sa.text("SELECT version_num FROM proxima_parada.alembic_version"))
            totals["revision"] = revision
    finally:
        engine.dispose()
    return totals


def inspect_runtime():
    engine = project_engine()
    counts = {}
    try:
        with engine.connect() as connection, connection.begin():
            connection.execute(sa.text("SET TRANSACTION READ ONLY"))
            verify_connection(connection)
            for name, expected_rights in RIGHTS.items():
                for right in ALL_RIGHTS:
                    granted = connection.scalar(sa.text("SELECT has_table_privilege(current_user,:table,:right)"),
                                                {"table": f"{SCHEMA}.{name}", "right": right})
                    require(granted == (right in expected_rights), f"Privilégio divergente: {name}/{right}")
                table = Base.metadata.tables[f"{SCHEMA}.{name}"]
                counts[name] = connection.scalar(sa.select(sa.func.count()).select_from(table))
            for right in ALL_RIGHTS:
                require(not connection.scalar(sa.text("SELECT has_table_privilege(current_user,'proxima_parada.alembic_version',:right)"),
                                              {"right": right}), f"Runtime tem acesso Alembic: {right}")
            for name in ("categories", "users", "user_addresses", "products", "product_colors", "orders", "order_items", 'favorites'):
                for right in ("USAGE", "SELECT", "UPDATE"):
                    actual = connection.scalar(sa.text("SELECT has_sequence_privilege(current_user,:sequence,:right)"),
                                               {"sequence": f"{SCHEMA}.{name}_id_seq", "right": right})
                    require(actual == (name != "categories" and right == "USAGE"), f"Privilégio de sequência divergente: {name}/{right}")
            for privilege in ("CREATE", "TEMP"):
                require(not connection.scalar(sa.text("SELECT has_database_privilege(current_user,current_database(),:right)"),
                                              {"right": privilege}), f"Runtime possui {privilege} no banco.")
            for schema in (SCHEMA, "public"):
                require(not connection.scalar(sa.text("SELECT has_schema_privilege(current_user,:schema,'CREATE')"),
                                              {"schema": schema}), f"Runtime cria objetos em {schema}.")
    finally:
        engine.dispose()
    return counts


def main():
    try:
        structure = inspect_structure()
        rows = inspect_runtime()
        print(json.dumps({"structure": structure, "rows": rows, "runtime_privileges": "OK"}, ensure_ascii=False))
    except ValueError as exc:
        raise SystemExit(f"Validação recusada: {exc}") from None
    except Exception:
        raise SystemExit("Falha na inspeção; detalhes de conexão omitidos.") from None


if __name__ == "__main__":
    main()
