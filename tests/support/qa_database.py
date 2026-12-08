"""Fail before connecting when an integration test targets a shared database."""

import os
import re

from sqlalchemy.exc import ArgumentError

from app.database import database_url


def require_disposable_database():
    try:
        if os.getenv("APP_ENV") != "qa" or any(
            os.getenv(key) for key in ("PGHOSTADDR", "PGSERVICE", "PGSERVICEFILE")
        ):
            raise ValueError
        runtime = database_url()
        maintenance = database_url(migration=True)
        for url, role in ((runtime, "proxima_parada_app"), (maintenance, "proxima_parada_owner")):
            if (
                url.host != "127.0.0.1"
                or url.port is None
                or not 1024 <= url.port <= 65535
                or url.port == 5432
                or not re.fullmatch(r"proxima_parada_test_[a-f0-9]{12}", url.database or "")
                or url.username != role
            ):
                raise ValueError
        if (runtime.port, runtime.database) != (maintenance.port, maintenance.database):
            raise ValueError
    except (ArgumentError, RuntimeError, ValueError):
        raise RuntimeError(
            "Testes exigem PostgreSQL descartável em loopback, com APP_ENV=qa. "
            "Execute tests/support/run_isolated.py para preparar a instância."
        ) from None
