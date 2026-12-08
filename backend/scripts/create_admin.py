"""Bootstrap local supervisionado; sem credencial fixa e sem cadastro público ADMIN."""

import argparse
from getpass import getpass, GetPassWarning
import sys
import warnings

from pydantic import EmailStr, TypeAdapter
from sqlalchemy import insert, select, text

from app.database import project_engine, verify_connection
from app.models import User
from app.security import HASHER
from app.account_schemas import RegisterInput
from pydantic import SecretStr


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True)
    parser.add_argument("--first-name", required=True)
    parser.add_argument("--last-name", required=True)
    args = parser.parse_args()
    if not sys.stdin.isatty():
        parser.exit(1, "Execute em terminal local interativo com entrada de senha oculta.\n")
    try:
        email = str(TypeAdapter(EmailStr).validate_python(args.email.strip().lower()))
        if len(email) > 254:
            raise ValueError()
        names = (args.first_name.strip(), args.last_name.strip())
        if any(not name or len(name) > 100 for name in names):
            raise ValueError()
        with warnings.catch_warnings():
            warnings.simplefilter('error', GetPassWarning)
            raw = getpass("Senha do primeiro ADMIN (entrada oculta): ")
        if not 8 <= len(raw) <= 128:
            raise ValueError()
        RegisterInput.password_strength(SecretStr(raw))
        with warnings.catch_warnings():
            warnings.simplefilter('error', GetPassWarning)
            if getpass("Confirme a senha (entrada oculta): ") != raw:
                raise ValueError()
        hashed = HASHER.hash(raw)
        del raw
        engine = project_engine()
        try:
            with engine.begin() as connection:
                verify_connection(connection)
                connection.execute(text("SELECT pg_advisory_xact_lock(5030401)"))
                if connection.scalar(select(User.id).where((User.role == "ADMIN") | (User.email == email)).limit(1)):
                    raise ValueError()
                connection.execute(insert(User).values(first_name=names[0], last_name=names[1], email=email,
                                                       password_hash=hashed, role="ADMIN", cpf=None))
        finally:
            engine.dispose()
        print("Primeiro ADMIN criado. Nenhuma credencial foi exibida.")
    except Exception:
        parser.exit(1, "Operação recusada: confira os dados, a conexão e se já existe ADMIN/e-mail. Nenhuma conta existente foi promovida.\n")


if __name__ == "__main__":
    main()
