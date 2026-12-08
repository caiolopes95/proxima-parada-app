# Testes do Próxima Parada

## Execução atual

Na raiz do repositório, com as dependências do ambiente virtual instaladas, execute a suíte de API:

```powershell
.\backend\.venv\Scripts\python.exe -B tests/support/run_isolated.py --pg-bin "C:/Program Files/PostgreSQL/17/bin"
```

Use `--pg-bin` com o caminho da sua instalação ou omita a opção se os binários PostgreSQL 17 estiverem no PATH. O executor cria um cluster temporário, escolhe uma porta livre em loopback, gera credenciais e aplica migrações e carga fictícia. Cada execução usa um banco novo com papéis separados para a aplicação e a manutenção. Ao terminar, inclusive após uma falha da suíte, encerra e remove o cluster temporário. Os diagnósticos e evidências dos roteiros de navegador seguem em `tests/evidence/`.

Para coletar cobertura Python, defina `PYTEST_ADDOPTS` apenas no terminal da execução, por exemplo `$env:PYTEST_ADDOPTS = '--cov=app --cov-branch'`. Apague a variável ao terminar, com `Remove-Item Env:PYTEST_ADDOPTS`.

Para rodar os cenários Chrome com escrita, instale as dependências do frontend, tenha Chrome instalado e adicione `--browser account`, `--browser checkout`, `--browser admin` ou `--browser stabilization` ao comando acima. Use um roteiro por vez, com as portas correspondentes livres.

| Roteiro | Vite | API |
| --- | --- | --- |
| `account` | 5173 | 8000 |
| `checkout` | 5174 | 8001 |
| `admin` | 5175 | 8002 |
| `stabilization` | 5176 | 8003 |

Os testes de API e as quatro fixtures Chrome com escrita recusam configurações DEV, produção, destinos remotos, a porta 5432 e o nome do banco de desenvolvimento antes de abrir conexão. Os testes de ambiente podem simular configurações de produção em memória. Os cenários de concorrência confirmam transações de fixtures dentro do cluster descartável. As verificações de snapshots e rollback permanecem ativas.

Os [scripts do frontend](../frontend/package.json) incluem testes Node e verificações públicas em Chrome para catálogo e produto/carrinho. Esses dois roteiros usam Vite e API já iniciados, leem o catálogo e cotam o carrinho, sem registrar compras. As verificações em viewport mobile emulado já existentes continuam disponíveis. A expansão da matriz mobile está prevista para a Fase 5.

## Integração contínua

O [workflow de CI](../.github/workflows/ci.yml) usa o executor descartável para o backend e o script de testes com cobertura para o frontend. O build usa uma origem HTTPS reservada de exemplo. O GitHub Actions guarda os resultados JUnit de cada suíte e a cobertura LCOV do frontend como artefatos da execução. Os roteiros Chrome continuam disponíveis no fluxo local. [Relatório 4.6](../docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Integracao_Continua.md).

## Registros históricos das entregas 3 a 8.7

Os resultados, comandos e requisitos abaixo pertencem às entregas originais. A [baseline 4.1](../docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Preparacao_Publicacao.md) registra a regressão posterior. O histórico inclui referências a evidências mantidas localmente.

## Correções de estabilização — subetapa 8.7

Em frontend/: npm run test:stabilization:coverage, npm run build e
npm run check:stabilization:browser. Específicos:
node --test --test-name-pattern="EST-00[123]" tests/checkout.test.js tests/productCart.test.js.
Na raiz: backend/.venv/Scripts/python.exe -B -m pytest -q.

Resultados: 9 regressões específicas, 190 testes frontend e 378 backend aprovados.
Cobertura dos quatro módulos JavaScript medidos: 99,67% linhas, 93,66% ramificações
e 98,61% funções. JSX não integra essas porcentagens. Build e Chrome aprovados.

O script Chrome exige portas 5176/8003 livres e usa FastAPI/PostgreSQL reais sob
rollback, sem mocks de respostas. Injeta somente atraso de transporte, falhas de
Storage do navegador, relógio da fixture, estoque do XT de teste e modo offline
para os cenários de erro. Nenhum usuário/pedido/estoque oficial permanece alterado.
Não interrompe os servidores normais nem reabre o BUG-001.

Resultados detalhados e limitações:
[relatório atualizado da 8.7](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Estabilizacao_Diagnostico_e_Planejamento.md).
Evidências desta correção: evidence/stabilization-fixes-*.

## Administração — subetapa 8.6

Em frontend/: `npm run test:admin:coverage`, `npm run build` e
`npm run check:admin:browser`. Backend completo, na raiz:
`backend/.venv/Scripts/python.exe -B -m pytest -q`.

Resultados: 181 testes frontend, 378 backend e 5 grupos de integração Chrome,
todos aprovados. Cobertura dos três módulos JavaScript administrativos medidos:
100% linhas/funções e 97,66% ramificações. JSX e hooks não integram essa porcentagem.

Chrome instalado, PostgreSQL e dependências existentes necessários. O script
inicia Vite em localhost:5175 e FastAPI em localhost:8002, exigindo portas livres.
Credenciais das fixtures são aleatórias e transitórias; os handlers e PostgreSQL
são reais, sem mocks/interceptação de respostas. Todas as escritas administrativas
e o pedido de teste usam transação externa revertida. Snapshot do domínio e hash
da planilha confirmam preservação; nenhum ADMIN de teste permanece no banco.
Testes unitários JavaScript usam interfaces simuladas e são registrados separadamente.

Relatório e inventário: [8.6](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Frontend_Administracao.md).
Evidências em evidence/admin-ui-*. Os serviços temporários encerram ao final;
não substituem a inicialização diária em localhost:8000/5173.

## Checkout e pedidos — subetapa 8.5

Frontend: `npm run test:checkout:coverage` em frontend/ (157 testes, todos aprovados).
Backend: `backend/.venv/Scripts/python.exe -B -m pytest -q` na raiz (378 aprovados).
Build: `npm run build`. Integração: `npm run check:checkout:browser`.

O teste Chrome inicia Vite em localhost:5174 e FastAPI em localhost:8001, com
PostgreSQL real e transação externa revertida. Essas portas devem estar livres.
Não intercepta nem simula respostas comerciais. Um atraso controlado da resposta
real de confirmação permite testar timeout e replay idempotente. Usuários, pedidos
e produto XT são fixtures isoladas; snapshot e hash da planilha verificam rollback.
Os testes unitários JavaScript usam interfaces simuladas, separadamente da integração.

Resultados, cobertura dos módulos medidos, limitações e inventário completo:
[relatório 8.5](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Frontend_Checkout_e_Pedidos.md).
Evidências têm prefixo checkout- em tests/evidence/. A validação anterior de
produto/carrinho foi atualizada para o redirecionamento ao login com retorno ao
checkout: 10 grupos Chrome aprovados; esse script também inclui falhas simuladas
explicitamente identificadas em seu relatório, separadas dos fluxos reais.

## Autenticação e conta — subetapa 8.4

143 testes frontend e 378 backend aprovados; build Vite aprovado. Três módulos JS
novos: 100% linhas/funções e 92,47% branches. Total de 17 módulos: 100% linhas,
97,40% branches e 99,50% funções. JSX/hooks têm verificação SSR/Chrome fora desses
percentuais. Backend: 99% combinado; módulos de contas/segurança/postal medidos 100%.

Em frontend/: `npm test`, `npm run test:account:coverage`, `npm run build`.
Com Vite ativo e porta 8000 livre: `npm run check:account:browser`. API real e contas
em transação revertida, verificação de relógio acelerado na fixture, ViaCEP externo
simulado. Chrome: sete grupos autenticados aprovados, duas renovações serializadas
entre abas, zero falhas, carrinho preservado e dados fictícios revertidos.
Evidências account-* sanitizadas, sem credenciais/JWT/cookies; Fase 4 não iniciada.
[Relatório completo e limites](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Frontend_Autenticacao_e_Conta.md).

## Produto e carrinho — subetapa 8.3

124 testes frontend e 378 backend aprovados; build Vite aprovado. Três novos
módulos JS medidos: 100% linhas/funções e 96,97% branches. Total de 14 módulos JS:
100% linhas, 98,10% branches e 99,45% funções. JSX/hooks têm verificações SSR e
browser, fora dos percentuais. Backend: 99% combinado nos 14 módulos medidos.

Em frontend/: `npm test`, `npm run test:product-cart:coverage`, `npm run build`.
Com API/Vite ativos: `npm run check:product-cart:browser` e `npm run check:catalog:browser`.
Chrome real headless, perfil isolado: 10 grupos de produto/carrinho (inclui duas
abas reais do visitante) e 11 de regressão pública Home/catálogo aprovados.
Falhas de estoque/serviço são simuladas por CDP, sem alterar produtos oficiais.
Validação autenticada de cookies/CSRF/múltiplas abas permanece pendente.
Evidências product-cart-* em tests/evidence/; nenhuma dependência nova ou Fase 4.
[Relatório, arquivos e comandos completos](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Frontend_Produto_e_Carrinho.md).

## Loja e catálogo — subetapa 8.2

107 testes frontend e 378 backend aprovados; build Vite aprovado. Cobertura V8
de 11 módulos JS: 100% linhas, 98,24% branches, 99,32% funções. Quatro módulos JS
novos: 100% linhas/funções e 99,25% branches. JSX/hooks têm verificações SSR/browser,
sem cobertura numérica correspondente. Backend: 99% combinado em 14 módulos.

Executar `npm test`, `npm run test:catalog:coverage`, `npm run build` em frontend/.
Com API/Vite ativos: `npm run check:catalog:browser`. Chrome instalado, perfil
isolado; 11 grupos de verificações públicas, desktop 1440px e mobile emulado 390px.
Evidências `store-*` em tests/evidence/. Sem dependências novas ou início de Fase 4.
Validação autenticada de cookies/CSRF/múltiplas abas continua obrigatória.
[Relatório completo, arquivos e comandos](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Frontend_Loja_e_Catalogo.md).

## Fundação frontend — subetapa 8.1

77 testes frontend aprovados (52 existentes e 25 novos), 378 backend aprovados e
build Vite aprovado. Nenhuma dependência nova; Fase 4 de QA não iniciada.
Executar `npm test`, `npm run test:coverage` e `npm run build` em `frontend/`.
Evidências `frontend-foundation-*` em `tests/evidence/`.
Cobertura JS medida: 100% linhas, 96,69% branches, 99,02% funções em sete módulos;
somente nos seis novos: 100%, 93,75%, 98,21%. Backend combinado: 99% em 14 módulos.
Renderização React por SSR não representa testes de montagem/efeitos em navegador.
Arquivos, comandos completos e limites no
[relatório da subetapa 8.1](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Fundacao_Frontend.md).

Testes de desenvolvimento autorizados explicitamente nesta entrega. Não iniciam
a Fase 04 completa de QA, automação E2E, CI/CD, carga ou observabilidade.

Requerem o PostgreSQL local com os 36 produtos oficiais já importados e credencial
de proxima_parada_app no arquivo pgpass configurado. Não usam SQLite,
migrações ou create_all. Concorrência exige também a conexão owner existente,
exclusivamente para preparar/limpar fixtures; chamadas HTTP sempre usam app.
Testes de catálogo usam leitura; os de contas usam
savepoints e transação externa revertida, sem persistir usuários/sessões.
A indisponibilidade do banco
faz a suíte falhar, sem ignorar testes de integração silenciosamente.

Na raiz, usando o venv existente:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pip install -r backend/requirements-dev.txt
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/accounts-coverage.xml --junitxml=tests/evidence/accounts-regression-junit.xml
```

Fixtures verificam snapshots de todas as tabelas de domínio e SHA-256 da planilha
antes/depois da suíte. Todos os acessos de API/testes ao banco usam app.
Simulações de indisponibilidade e privilégios inseguros ocorrem apenas em memória.

Evidências atuais incluem os 134 testes de regressão do catálogo e a suíte de
contas/segurança. Totais e cobertura final estão no relatório da Entrega 4. O escopo
da cobertura não inclui modelos, migrações, importador ou funcionalidades futuras.
Há um aviso de depreciação Starlette/TestClient/HTTPX, sem falha nos testes.

Contratos e limitações: `docs/fases%20do%20desenvolvimento/fase-03/Fase_03_API_Autenticacao_e_Contas.md`.
Relatos de falha dos testes de contas omitem dados sensíveis de autenticação.

## Carrinho e persistência — conclusão da Entrega 5

A regressão atual do backend inclui 250 testes, com app.cart incluído na medição.
Evidências: cart-regression-junit.xml e cart-coverage.xml em tests/evidence/.
Comando completo e escopo: docs/fases%20do%20desenvolvimento/fase-03/Fase_03_API_Carrinho.md.

O módulo de persistência é testado separadamente com node:test, sem novas
dependências. Dentro de frontend/, execute npm test. Os 52 testes do módulo usam
interfaces simuladas de Storage, Fetch, Web Locks e eventos; não são browser E2E.
Evidências: tests/evidence/cart-storage-junit.xml e cart-storage-coverage.info.
Cobertura: 100% linhas/funções e 97,33% ramificações do módulo. Build Vite aprovado.

## Checkout e pedidos — Entrega 6

Regressão final: 291 testes Python (41 novos) e 52 JavaScript aprovados.
Cobertura dos 11 módulos de API medidos: 99% combinando linhas/ramificações;
orders.py 96%, order_schemas.py 100%. Comando completo, escopo e limitações:
[relatório da Entrega 6](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_API_Checkout_e_Pedidos.md).
Evidências: evidence/orders-regression-junit.xml e evidence/orders-coverage.xml.

Testes comuns usam rollback. Concorrência real utiliza commits apenas de fixtures
exclusivas e limpeza restrita pelo owner (IDs/identidade verificados), necessária
para visibilidade entre conexões. Nenhuma compra usa produtos oficiais. As chamadas
HTTP continuam usando app; não se executam DDL, migrações ou concessões de privilégios.
Snapshots completos antes/depois e hash da planilha validam a preservação.

## Administração — Entrega 7

Regressão completa: 378 testes Python (87 novos) e 52 JavaScript aprovados.
Cobertura combinada dos 14 módulos medidos: 99%; app.admin e app.admin_schemas
100%, scripts.create_admin 94%. Detalhamento, comando e limites:
[relatório da Entrega 7](../docs/fases%20do%20desenvolvimento/fase-03/Fase_03_API_Administracao.md).
Evidências atuais: evidence/admin-regression-junit.xml e evidence/admin-coverage.xml.
Bootstrap e alterações comerciais usam somente fixtures próprias revertidas.
Concorrência com checkout usa fixtures exclusivas com commit/cleanup restrito;
não altera produtos oficiais nem cria ADMIN permanente.
