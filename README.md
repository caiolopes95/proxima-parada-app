# Próxima Parada

[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)

O Próxima Parada simula uma loja de artigos de viagem para estudo e demonstração profissional de Quality Assurance e engenharia de qualidade. A loja, a API e o PostgreSQL executam localmente. O GitHub distribui o código-fonte e registra as validações após a liberação do repositório. A aplicação não está hospedada publicamente.

![Ilustração do banner do Próxima Parada](frontend/public/images/home/travel-hero.webp)

O [mockup histórico da loja](docs/prot%C3%B3tipo/Mockup%20da%20Loja%20de%20Viagens%20Pr%C3%B3xima%20Parada.png) registra o conceito visual do projeto.

**Use apenas dados fictícios.** Cartão, PIX e boleto são simulações, sem cobrança, compensação ou integração com instituições financeiras.

## Validação e estado do projeto

A Fase 3 foi encerrada. A preparação do projeto (4.1) e o versionamento privado no GitHub (4.2) foram aprovados com ressalvas. A 4.3 registrou o plano de distribuição pelo GitHub, a 4.4 validou a instalação local no Windows e a 4.5 isolou o PostgreSQL de testes. A 4.6 validou a CI no GitHub Actions em Ubuntu. A tag anotada `v0.1.0` registra a baseline da 4.2.

| Baseline hospedada da Entrega 4.6 | Resultado |
| --- | --- |
| Backend com PostgreSQL 17 descartável | 397 testes aprovados |
| Frontend | 203 testes aprovados |
| Vite | Build aprovado com origem HTTPS reservada de exemplo |

A tabela registra o conjunto de 600 testes aprovado no GitHub Actions em Ubuntu no acervo privado. Os resultados da cópia pública serão registrados pelo workflow incluído neste repositório. O checkout autenticado foi exercitado localmente na 4.5. [Relatório 4.5](docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Isolamento_Testes.md) · [Workflow CI](.github/workflows/ci.yml).

## Download do código-fonte

Clone o repositório de distribuição ou use **Code → Download ZIP**. O conteúdo extraído do ZIP segue o mesmo roteiro de instalação. [Repositório de distribuição](https://github.com/caiolopes95/proxima-parada-app).

```powershell
git clone https://github.com/caiolopes95/proxima-parada-app.git
Set-Location proxima-parada-app
```

## Funcionalidades e arquitetura

Home, catálogo, busca, filtros por categoria/marca/preço/tamanho, ordenação e paginação; detalhes e imagens por cor; favoritos autenticados; carrinho visitante persistente e sincronizado; cadastro, login, conta e endereço único; checkout, pagamentos demonstrativos, confirmação e histórico de pedidos; administração de produtos, estoque e consulta de pedidos para ADMIN.

React e JavaScript, Vite e Tailwind CSS no frontend; FastAPI, Python, SQLAlchemy, Psycopg e Alembic no backend; PostgreSQL 17. Navegação por hash. Atributos comerciais e totais vêm da API, frete gratuito. Access token somente em memória, refresh HttpOnly e proteção CSRF. A autorização efetiva permanece na API. Prévia e carrinho não reservam estoque; confirmação de pedido é transacional e idempotente.

```text
frontend/src/       páginas, componentes, serviços, sessão e carrinho
frontend/public/    imagens e demais assets locais
backend/app/        API, modelos, regras e segurança
backend/alembic/    migrações versionadas
backend/scripts/    inicialização, importação e bootstrap supervisionado
database/          orientações de provisionamento
tests/             testes API e suporte a integração isolada
docs/              contratos, fontes aprovadas e histórico por fase
```

## Pré-requisitos e configuração local

O [roteiro de instalação no Windows](docs/Instalacao_Local.md) descreve o provisionamento do PostgreSQL, a configuração dos papéis e a sequência completa de execução.

- Node.js 22.12 ou superior e npm.
- Python 3.12.
- PostgreSQL 17, com banco, schema e papéis separados de runtime e manutenção.
- Git para versionamento. Não são necessários Docker ou serviços corporativos.

Os comandos a seguir usam PowerShell e partem da raiz do clone. Entre em `backend/` e crie o ambiente virtual. O [relatório da 4.4](docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Instalacao_Execucao_Local.md) registra a validação e seus limites.

```powershell
Set-Location backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pip check
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

O lock de desenvolvimento em `backend/requirements-dev.lock.txt` registra versões da baseline anterior. O roteiro usa os manifests e atualiza o pip somente no ambiente virtual, conforme a validação de instalação da 4.4.

Provisione primeiro o banco e os papéis descritos no [guia PostgreSQL](database/README.md). Em `backend/.env`, use `APP_ENV=development`, preencha `DATABASE_URL` com o papel de aplicação e o caminho codificado do arquivo pgpass protegido, `MIGRATION_DATABASE_URL` com o papel de manutenção e `JWT_SECRET` com um segredo exclusivo de pelo menos 32 bytes. Mantenha `DATABASE_SCHEMA=proxima_parada` e as opções de conexão do exemplo. Guarde o arquivo preenchido fora do Git.

## Migrações e fontes do catálogo

Somente em banco novo/isolado previamente provisionado e autorizado, dentro de backend/:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m scripts.import_catalog
.\.venv\Scripts\python.exe -m scripts.import_catalog --apply
.\.venv\Scripts\python.exe -m scripts.add_school_catalog --apply
.\.venv\Scripts\python.exe -m scripts.verify_database
```

O comando import_catalog sem --apply valida a planilha sem escrever. As fontes aprovadas são docs/Proxima_Parada_Catalogo_36_Produtos.xlsx e docs/catalogo-escolar.json. A baseline contém 45 produtos, seis categorias e oito marcas; números de estoque dependem das operações. Os importadores recusam divergências e não devem ser usados para sobrescrever a base manual existente. Migração atual: 06_favorites. Não executar downgrade para demonstração.

## Inicialização diária

Após a configuração e a carga, a rotina diária usa dois comandos em terminais separados, com o PostgreSQL ativo. No primeiro terminal, em `backend/`, use o inicializador que carrega o ambiente local:

```powershell
.\.venv\Scripts\python.exe -B -m scripts.serve
```

Em outro terminal, a partir da raiz do clone, instale as dependências do frontend e inicie o Vite. O exemplo de ambiente usa `VITE_API_ORIGIN=http://localhost:8000`. Ajuste a origem e a configuração de CORS em conjunto se precisar mudar a porta da API.

```powershell
Set-Location frontend
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Para iniciar o backend manualmente com os parâmetros padrão, em `backend/`, use `.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-proxy-headers`. O frontend usa `npm run dev` em `frontend/` nos dois casos.

No Linux, utilizar python do ambiente virtual nos comandos equivalentes. Nenhum caminho absoluto Windows é exigido pelo runtime; drivers Chrome legados de testes ainda precisam de adaptação para CI Linux.

- Loja: http://localhost:5173/#/
- Catálogo: http://localhost:5173/#/catalogo
- Conta: http://localhost:5173/#/conta
- Administração: http://localhost:5173/#/admin/produtos, com perfil ADMIN.
- API: http://localhost:8000/api/v1/categories
- [Swagger em desenvolvimento](http://localhost:8000/docs) e [esquema OpenAPI](http://localhost:8000/openapi.json).

A busca automática por CEP consulta o ViaCEP e requer internet. O formulário permite preencher o endereço manualmente.

Iniciar somente Vite não inicia a API: [BUG-001 e procedimento local](docs/BUG_001_Conectividade_Local.md). Utilizar localhost no navegador e nas origens locais; um 401 de refresh sem sessão é esperado e diferente de falha de conexão. Para consultar o procedimento de criação do primeiro administrador, execute `python -m scripts.create_admin --help` com o ambiente virtual em `backend/`. Não há credencial administrativa fixa; sua execução é uma operação separada e autorizada.

## Testes e cobertura

Frontend, dentro de frontend/:

```powershell
npm test
New-Item -ItemType Directory -Force ../tests/evidence | Out-Null
npm run test:coverage
```

Backend, na raiz do projeto, com PostgreSQL 17 e as dependências do ambiente virtual instaladas:

```powershell
.\backend\.venv\Scripts\python.exe -B tests/support/run_isolated.py --pg-bin "C:/Program Files/PostgreSQL/17/bin"
```

O executor prepara um PostgreSQL descartável, carrega o catálogo e encerra a instância após a suíte. A opção `--pg-bin` pode ser omitida quando os utilitários do PostgreSQL 17 estão no PATH. Para a cobertura Python e os roteiros Chrome com escrita, consulte o [guia de testes](tests/README.md).

## Segurança, build e ambientes

O backend valida a identidade do banco e separa o papel de aplicação do papel de manutenção. Os ambientes usam segredos e origens próprios. A API valida autorização, mantém o refresh em cookie HttpOnly e protege operações de sessão com CSRF. Use apenas valores públicos em `VITE_*`.

Dentro de frontend/, configurar a origem explicitamente antes de compilar:

```powershell
$env:VITE_API_ORIGIN='https://api.example.invalid'
npm run build
```

O domínio reservado permite verificar a compilação. Para servir o build com API funcional, configure uma origem HTTPS acessível conforme as regras de QA ou produção. Os exemplos `.env*.example` preservam as configurações de DEV, QA e produção. O backend carrega `backend/.env` automaticamente apenas em DEV. A execução diária usa `npm run dev`. [Decisões de portabilidade](docs/fases%20do%20desenvolvimento/fase-04/README.md).

## Roadmap e engenharia de qualidade

A Fase 4 — Preparação, Distribuição e Publicação do Projeto no GitHub cobre a instalação local, o isolamento dos testes, a CI básica com GitHub Actions, a auditoria e a distribuição pública após aprovação. A estratégia anterior de hospedagem em nuvem ou VPS foi descontinuada. Uma eventual hospedagem será objeto de decisão futura. [Sequência e critérios da Fase 4](docs/fases%20do%20desenvolvimento/fase-04/README.md).

| Situação | Práticas de QA |
| --- | --- |
| Implementadas | Testes funcionais e regressivos de API e frontend, integração com PostgreSQL, verificações web em Chrome e cenários em viewport mobile emulado, com relatórios de cobertura. |
| Validada na 4.6 | Workflow de GitHub Actions para instalar dependências, executar testes de backend e frontend, provisionar PostgreSQL descartável, validar o build e guardar relatórios. [Validação da CI](docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Integracao_Continua.md). |
| Planejadas para a Fase 5 | Ampliação da automação funcional, regressiva e de integração em API e web, matriz de navegadores desktop e mobile, testes de performance, pipelines avançadas de QA, monitoramento, indicadores de qualidade e experimentos com IA aplicada a QA. |

## Autoria e licença

Projeto de Caio Lopes. A MIT cobre o código e os materiais que o responsável tem direito de licenciar. Recursos e dependências de terceiros conservam seus termos próprios. [Licença MIT](LICENSE) · [Licenças e atribuições](docs/Atribuicoes.md).

## Documentação

- [Relatório e auditoria preliminar 4.3](docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Reestruturacao_Planejamento.md).
- [Índice geral](docs/README.md).
- [Fases do desenvolvimento e contratos históricos](docs/fases%20do%20desenvolvimento/README.md).
- [Entrega 4.1: preparação e baseline](docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Preparacao_Publicacao.md).
- [Entrega 4.2: versionamento e GitHub](docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Versionamento_GitHub.md).
- [Marcas](docs/marcas.html), [favoritos](docs/favoritos.html), [imagens por cor](docs/imagens-por-cor.html) e [pagamentos demonstrativos](docs/pix-boleto-demonstrativo.html).

Os relatórios históricos registram referências a capturas, PDFs originais e evidências mantidas localmente. O índice aponta para o material versionado.
