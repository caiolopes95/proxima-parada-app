"""Provision a fresh PostgreSQL 17 cluster and run one integration suite."""

import argparse
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.parse import quote
from urllib.request import urlopen

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
HOST = "127.0.0.1"
OWNER = "proxima_parada_owner"
RUNTIME = "proxima_parada_app"
ADMIN = "proxima_parada_test_admin"
BROWSER_SUITES = {
    "account": "checkAccountBrowser.mjs",
    "checkout": "checkCheckoutBrowser.mjs",
    "admin": "checkAdminBrowser.mjs",
    "stabilization": "checkStabilizationBrowser.mjs",
}


def available_port():
    with socket.socket() as listener:
        listener.bind((HOST, 0))
        return listener.getsockname()[1]


def provision(port, database, passwords):
    settings = dict(host=HOST, hostaddr=HOST, port=port, user=ADMIN, password=passwords[ADMIN],
                    autocommit=True, connect_timeout=5, sslmode="disable", options="-ctimezone=UTC")
    with psycopg.connect(dbname="postgres", **settings) as connection:
        for role in (OWNER, RUNTIME):
            connection.execute(
                sql.SQL("CREATE ROLE {} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD {}")
                .format(sql.Identifier(role), sql.Literal(passwords[role]))
            )
        name = sql.Identifier(database)
        connection.execute(sql.SQL(
            "CREATE DATABASE {} TEMPLATE template0 LOCALE_PROVIDER icu ICU_LOCALE 'pt-BR'"
        ).format(name))
        connection.execute(sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(name))
        connection.execute(sql.SQL("GRANT CONNECT ON DATABASE {} TO {}, {}").format(
            name, sql.Identifier(OWNER), sql.Identifier(RUNTIME)))
    with psycopg.connect(dbname=database, **settings) as connection:
        connection.execute("REVOKE CREATE ON SCHEMA public FROM PUBLIC")
        connection.execute(sql.SQL("CREATE SCHEMA proxima_parada AUTHORIZATION {}").format(sql.Identifier(OWNER)))
        connection.execute(sql.SQL("GRANT USAGE ON SCHEMA proxima_parada TO {}").format(sql.Identifier(RUNTIME)))


def application_environment(port, database, passfile, owner_password):
    env = {
        key: value for key, value in os.environ.items()
        if not key.upper().startswith(("PG", "DATABASE_", "MIGRATION_DATABASE_", "AUTH_", "BACKEND_", "JWT_", "VITE_"))
    }
    target = f"@{HOST}:{port}/{database}?options=-csearch_path%3Dproxima_parada%20-ctimezone%3DUTC"
    env.update(
        APP_ENV="qa",
        AUTH_ALLOWED_ORIGINS="http://localhost:5173,http://localhost:8000",
        DATABASE_SCHEMA="proxima_parada",
        DATABASE_EXPECTED_HOST=HOST,
        DATABASE_EXPECTED_PORT=str(port),
        DATABASE_EXPECTED_NAME=database,
        DATABASE_EXPECTED_USER=RUNTIME,
        MIGRATION_DATABASE_EXPECTED_USER=OWNER,
        DATABASE_URL=f"postgresql+psycopg://{RUNTIME}{target}&passfile={quote(passfile.as_posix(), safe='')}",
        MIGRATION_DATABASE_URL=f"postgresql+psycopg://{OWNER}:{owner_password}{target}",
        JWT_SECRET=secrets.token_hex(32),
    )
    return env


def run_browser(suite, env):
    node = shutil.which("node")
    if not node:
        raise SystemExit("Node.js é necessário para executar os testes Chrome.")
    (ROOT / "tests/evidence").mkdir(parents=True, exist_ok=True)
    command = [node, FRONTEND / "scripts" / BROWSER_SUITES[suite]]
    if suite != "account":
        subprocess.run(command, cwd=FRONTEND, env=env, check=True)
        return

    with socket.create_server(("127.0.0.1", 5173)):
        pass
    vite = subprocess.Popen(
        [node, FRONTEND / "node_modules/vite/bin/vite.js"],
        cwd=FRONTEND, env={**env, "VITE_API_ORIGIN": "http://localhost:8000"},
    )
    try:
        for _ in range(60):
            if vite.poll() is not None:
                raise RuntimeError("Vite encerrou antes da verificação de conta.")
            try:
                with urlopen("http://localhost:5173/", timeout=1):
                    break
            except OSError:
                time.sleep(0.25)
        else:
            raise RuntimeError("Vite não respondeu na porta 5173.")
        subprocess.run(command, cwd=FRONTEND, env=env, check=True)
    finally:
        if vite.poll() is None:
            vite.terminate()
            vite.wait(timeout=15)


def run_isolated(initdb, pg_ctl, browser):
    directory = Path(tempfile.mkdtemp(prefix="proxima-parada-test-"))
    data = directory / "data"
    port = available_port()
    database = f"proxima_parada_test_{secrets.token_hex(6)}"
    passwords = {role: secrets.token_hex(32) for role in (ADMIN, OWNER, RUNTIME)}
    bootstrap = directory / "initdb-password"
    passfile = directory / "pgpass"
    env = application_environment(port, database, passfile, passwords[OWNER])
    postgres_env = {key: value for key, value in os.environ.items() if not key.upper().startswith("PG")}
    try:
        bootstrap.write_text(passwords[ADMIN] + "\n", encoding="ascii")
        passfile.write_text(f"{HOST}:{port}:{database}:{RUNTIME}:{passwords[RUNTIME]}\n", encoding="ascii")
        passfile.chmod(0o600)
        subprocess.run([
            initdb, "-D", data, "-U", ADMIN, "--pwfile", bootstrap,
            "--auth=scram-sha-256", "--encoding=UTF8", "--locale=C",
        ], env=postgres_env, stdout=subprocess.DEVNULL, check=True)
        bootstrap.unlink()
        subprocess.run([
            pg_ctl, "-D", data, "-l", directory / "postgres.log",
            "-o", f"-h {HOST} -p {port} -c unix_socket_directories=", "-w", "-t", "30", "start",
        ], env=postgres_env, check=True)
        provision(port, database, passwords)
        for module, arguments in (
            ("alembic", ("upgrade", "head")),
            ("scripts.import_catalog", ("--apply",)),
            ("scripts.add_school_catalog", ("--apply",)),
            ("scripts.verify_database", ()),
        ):
            subprocess.run([sys.executable, "-B", "-m", module, *arguments],
                           cwd=BACKEND, env=env, check=True)
        if browser:
            run_browser(browser, env)
        else:
            subprocess.run([sys.executable, "-B", "-m", "pytest", "-q"], cwd=ROOT, env=env, check=True)
    finally:
        try:
            if (data / "postmaster.pid").exists():
                subprocess.run([pg_ctl, "-D", data, "-w", "-t", "30", "-m", "fast", "stop"],
                               env=postgres_env, check=True)
        finally:
            bootstrap.unlink(missing_ok=True)
            passfile.unlink(missing_ok=True)
        shutil.rmtree(directory)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pg-bin", type=Path, help="Diretório bin do PostgreSQL 17, se estiver fora do PATH.")
    parser.add_argument("--browser", choices=BROWSER_SUITES, help="Executa um roteiro Chrome em vez do pytest.")
    args = parser.parse_args()
    suffix = ".exe" if os.name == "nt" else ""
    tools = []
    for name in ("initdb", "pg_ctl"):
        executable = name + suffix
        candidate = args.pg_bin.resolve() / executable if args.pg_bin else shutil.which(executable)
        if not candidate or not Path(candidate).is_file():
            parser.error("Informe --pg-bin com os executáveis do PostgreSQL 17 ou adicione-os ao PATH.")
        tools.append(candidate)
    version = subprocess.check_output([tools[0], "--version"], text=True, encoding="utf-8", errors="replace")
    if " 17." not in version:
        parser.error("Esta suíte requer PostgreSQL 17.")
    try:
        run_isolated(*tools, args.browser)
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
    except psycopg.Error:
        raise SystemExit("Não foi possível provisionar o PostgreSQL descartável.") from None


if __name__ == "__main__":
    main()
