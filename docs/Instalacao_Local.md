# Instalação local do Próxima Parada no Windows

Use um clone do repositório e um PostgreSQL 17 local. Este roteiro usa PowerShell, Python 3.12, Node.js 22.12 ou superior, npm e Git. Instalar dependências em um clone novo requer acesso aos registros de pacotes. A consulta automática de CEP usa a internet durante a execução. O endereço também pode ser preenchido manualmente.

## 1. Preparar o backend

Na raiz do clone, em um terminal PowerShell, execute os comandos em ordem e só prossiga se cada um concluir com sucesso.

```powershell
Set-Location backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pip check
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

O ambiente virtual pertence ao clone. As dependências Python são resolvidas a partir dos intervalos dos manifests, e o frontend usa seu lockfile. O comando de atualização do pip atua somente nesse ambiente virtual.

## 2. Criar o banco e separar os papéis

A configuração de desenvolvimento exige PostgreSQL 17 no loopback, banco `proxima_parada` e porta `5432`. Em uma instância local já usada pelo Próxima Parada, preserve o banco, o schema e os papéis existentes. A sequência abaixo destina-se a uma instância local nova, com os nomes ainda livres.

Entre no `psql` com uma conta administradora da instância, conectado ao banco de manutenção `postgres`. Se `psql` estiver no PATH, use `psql -h localhost -p 5432 -U postgres -d postgres` ou o nome do administrador configurado na instalação. Execute o bloco e informe duas senhas distintas nos prompts ocultos.

```sql
\set ON_ERROR_STOP on
CREATE ROLE proxima_parada_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE ROLE proxima_parada_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
\password proxima_parada_owner
\password proxima_parada_app
CREATE DATABASE proxima_parada TEMPLATE template0
    LOCALE_PROVIDER icu ICU_LOCALE 'pt-BR';
REVOKE ALL ON DATABASE proxima_parada FROM PUBLIC;
GRANT CONNECT ON DATABASE proxima_parada TO proxima_parada_owner, proxima_parada_app;
\connect proxima_parada
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA proxima_parada AUTHORIZATION proxima_parada_owner;
GRANT USAGE ON SCHEMA proxima_parada TO proxima_parada_app;
\quit
```

O papel owner controla o schema e executa migrações e cargas. As migrações concedem os acessos específicos a tabelas e sequências para o papel de runtime. A collation ICU pt-BR preserva a ordenação e a busca com acentos esperadas pelo catálogo.

## 3. Configurar o ambiente e carregar o catálogo

Em `backend/.env`, mantenha `APP_ENV=development`, `DATABASE_SCHEMA=proxima_parada`, `BACKEND_HOST=127.0.0.1` e `BACKEND_PORT=8000`.

| Variável | Valor a configurar |
| --- | --- |
| `DATABASE_URL` | Use o papel `proxima_parada_app` e o `passfile` descrito no exemplo. A entrada no arquivo tem o formato `localhost:5432:proxima_parada:proxima_parada_app:<senha>`. Codifique o caminho do arquivo para a URL. |
| `MIGRATION_DATABASE_URL` | Use `postgresql+psycopg://proxima_parada_owner:<senha-codificada>@localhost:5432/proxima_parada?options=-csearch_path%3Dproxima_parada%20-ctimezone%3DUTC`. |
| `JWT_SECRET` | Gere um segredo aleatório exclusivo de pelo menos 32 bytes. Uma opção é `py -3.12 -c "import secrets; print(secrets.token_hex(32))"`. Copie a saída apenas para o arquivo local. |

Preserve `options=-csearch_path%3Dproxima_parada%20-ctimezone%3DUTC` em ambas as URLs. Guarde o `pgpass.conf` em pasta privada acessível apenas à sua conta. Escape `:` e `\` com uma barra invertida no campo de senha do pgpass, se usados. Mantenha `.env`, senhas e arquivos de autenticação fora do Git. Variáveis já exportadas no terminal podem ter precedência sobre o arquivo `.env`.

Com o banco novo ativo e as credenciais configuradas, execute em `backend/`:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m scripts.import_catalog
.\.venv\Scripts\python.exe -m scripts.import_catalog --apply
.\.venv\Scripts\python.exe -m scripts.add_school_catalog --apply
.\.venv\Scripts\python.exe -m scripts.verify_database
```

O primeiro importador sem `--apply` valida apenas a planilha. Após as duas cargas, a fonte versionada corresponde a 45 produtos em seis categorias. A inspeção final deve informar `06_favorites` e `runtime_privileges: OK`. Para demonstrar a administração, execute a partir de um terminal interativo:

```powershell
.\.venv\Scripts\python.exe -m scripts.create_admin --email admin@example.org --first-name Admin --last-name Demo
```

Informe uma senha fictícia exclusiva nos prompts do terminal. O bootstrap recusa a criação se já houver um administrador. Cadastros, endereços e pagamentos da demonstração usam dados fictícios.

## 4. Iniciar e conferir

Em `backend/`, execute `.\.venv\Scripts\python.exe -B -m scripts.serve`. Em outro terminal, a partir da raiz do clone:

```powershell
Set-Location frontend
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

O frontend recebe `VITE_API_ORIGIN=http://localhost:8000` pelo exemplo. Use `localhost` no navegador para manter a origem esperada pela configuração local.

- [Loja](http://localhost:5173/#/) e [catálogo](http://localhost:5173/#/catalogo).
- [Categorias da API](http://localhost:8000/api/v1/categories), [Swagger](http://localhost:8000/docs) e [OpenAPI](http://localhost:8000/openapi.json).
- [Administração](http://localhost:5173/#/admin/produtos), após login com o usuário de demonstração.

Um `401` de renovação sem sessão é esperado. Se houver falha de conexão, confira os dois terminais e a origem da API. O Vite usa a porta 5173 e interrompe a inicialização se ela estiver ocupada. A API usa a porta 8000 por padrão. [Diagnóstico local do BUG-001](BUG_001_Conectividade_Local.md).

Para encerrar a aplicação, use `Ctrl+C` nos dois terminais. O banco e seus dados persistem entre execuções. Use um ambiente e um banco descartáveis para os testes que escrevem dados. [Guia de testes](../tests/README.md).
