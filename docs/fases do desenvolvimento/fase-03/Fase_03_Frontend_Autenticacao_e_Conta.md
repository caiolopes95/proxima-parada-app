# Fase 03 — Subetapa 8.4: Autenticação e Conta

Data: 14/11/2026. 8.3 aprovada. Implementação exclusiva da 8.4; 8.5 e Fase 4 não
iniciadas. Sem instalação de dependências, publicação, alteração de contrato,
migração ou alteração de produtos oficiais.

## Contratos e telas

Revisados: decisões da Entrega 1, contratos das Entregas 4 e 5, sessão da 8.1,
componentes da 8.2/8.3 e painel azul de oito telas em
`docs/protótipo/Mockup da Loja de Viagens Próxima Parada.png`.
Login/cadastro seguem a composição visual aprovada; perfil/endereço derivam da
navegação de conta, preservando azul-marinho/azul/branco, bordas e sombras da loja.

- `#/login`: e-mail/senha, erro genérico de credenciais inválidas, estado pendente.
- `#/cadastro`: nome, sobrenome, e-mail, CPF, senha e um endereço completo; sem
  confirmação de senha, papel administrativo ou recuperação de senha.
- `#/conta`: consulta/edição do perfil próprio. CPF atual não é retornado/exibido;
  campo opcional permite atualizá-lo sem enviar valor vazio/nulo para apagá-lo.
- `#/conta/endereco`: consulta, edição, exclusão confirmada ou criação de endereço
  quando ausente; sem cadastro de vários endereços.
- Cabeçalho mostra entrada/criação de conta ou nome do usuário e logout.

Rotas privadas aguardam a restauração da sessão antes de renderizar dados. Estado
anônimo redireciona para login com destino de retorno interno. A allowlist permite
conta/endereço/carrinho, impedindo destinos externos e loops para login/cadastro.
A troca de identidade desmonta o conteúdo privado anterior. A geração de sessão
existente descarta respostas de requisições de uma sessão encerrada/substituída.

Componentes: `AccountGate`, `AccountLink`, `AddressFields`, `AuthPage`, `AccountPage`,
`AccountNav`, `ProfileForm` e `AddressForm`. Campos têm rótulos/autocomplete,
mensagens alert/status, foco visível e layouts adaptáveis ao celular.

## Integração real

| Endpoint | Uso |
| --- | --- |
| POST `/api/v1/auth/register` | Cadastro CLIENTE com endereço e autenticação automática |
| POST `/api/v1/auth/login` | Login com e-mail/senha |
| POST `/api/v1/auth/refresh` | Restauração/renovação da infraestrutura existente |
| POST `/api/v1/auth/logout` | Revogação e limpeza do cookie |
| GET `/api/v1/auth/me` | Perfil próprio e sincronização do usuário visível |
| PATCH `/api/v1/auth/me` | Nome/sobrenome/e-mail/CPF próprios |
| GET `/api/v1/addresses` | Zero ou um endereço do usuário |
| POST `/api/v1/addresses` | Criação quando não há endereço |
| PATCH `/api/v1/addresses/{id}` | Edição do endereço retornado para a própria conta |
| DELETE `/api/v1/addresses/{id}` | Exclusão confirmada |
| GET `/api/v1/postal-codes/{cep}` | Autopreenchimento e fallback manual |

O endpoint GET addresses/{id} foi usado somente na verificação de isolamento entre
usuários; a UI usa a listagem própria, sem campo para escolher outro usuário/endereço.

Formulários enviam somente os campos previstos. Validação local cobre obrigatórios,
comprimentos, CPF/dígitos, CEP com oito dígitos, UF, e-mail e requisitos de senha;
o backend permanece a autoridade final. CEP com hífen é normalizado antes do envio.
Mensagens 401/403/409/422/indisponibilidade são locais e seguras, sem reproduzir
mensagens/inputs arbitrários da API.

Buscar CEP é uma ação explícita. Dados retornados preenchíveis continuam editáveis;
número/complemento não são substituídos. Nova edição ou desmontagem aborta/invalida
consulta pendente para não sobrescrever dados manuais com resposta antiga. Falha
da consulta permite preenchimento manual, mantendo CEP obrigatório.

## Sessão, cookies e carrinho

Não foi criada autenticação paralela. Tudo usa `createSession` da 8.1 e seu cliente
HTTP. A extensão `session.profile()` consulta auth/me pela mesma infraestrutura,
verifica identidade/geração e atualiza o perfil visível. Não expõe o token.

JWT permanece exclusivamente na closure em memória: não entra em localStorage,
sessionStorage, URL, React state, mensagens entre abas ou evidências. Cookie
pp_refresh é gerenciado pelo navegador, HttpOnly, SameSite=Lax e Path=/api/v1/auth.
HTTP local usa Secure=false conforme contrato; HTTPS de produção exige Secure.
Login/cadastro/refresh/logout enviam credentials include e X-CSRF-Protection: 1;
as operações Bearer não dependem da autoridade do cookie.

Continuam ativos: Promise compartilhada de refresh na aba, Web Lock único entre
abas, retry de 401 limitado a uma repetição, invalidação por geração, BroadcastChannel
sem tokens e bloqueio de renovação automática enquanto anônimo após falha.
Sessão restaurada por reload usa o cookie e obtém novo access token em memória.

Logout limpa a memória e avisa outras abas antes do POST. Se não alcançar o servidor,
a interface informa que a saída local ocorreu e oferece nova tentativa; não afirma
que o cookie HttpOnly foi apagado ou a sessão servidora revogada. Após sucesso,
retorna ao início. Dados privados ficam ocultos assim que a sessão local encerra.

`cartStore.js`, seus 52 testes e o adaptador React não foram modificados. A sessão
não limpa, transfere, mescla nem soma o carrinho ao autenticar/sair/renovar. No Chrome,
a representação persistida foi comparada antes/depois de cadastro, login, refresh,
expiração, logout falho/sucesso e troca entre usuários: permaneceu igual.

## Testes automatizados e cobertura

**143 testes frontend aprovados**, zero falhas/skips: 124 anteriores e 19 novos.
Cobrem payloads/validações, CPF/CEP/UF, allowlist de retorno, endpoints próprios,
perfil pelo mesmo token em memória, respostas atrasadas após logout, rejeição de
identidade divergente, mensagens sanitizadas e renderização SSR das telas/guardas.
Persistem os testes de 401 concorrentes, locks entre abas, falhas de renovação,
prevenção de loops e troca de conta da fundação.

| Escopo V8 | Linhas | Ramificações | Funções |
| --- | --- | --- | --- |
| account/forms.js | 70/70 — 100% | 62/69 — 89,86% | 10/10 — 100% |
| account/navigation.js | 6/6 — 100% | 8/8 — 100% | 3/3 — 100% |
| services/account.js | 22/22 — 100% | 16/16 — 100% | 7/7 — 100% |
| Três módulos novos | 98/98 — 100% | 86/93 — 92,47% | 20/20 — 100% |
| Todos os 17 módulos JS diretos | 941/941 — 100% | 713/732 — 97,40% | 201/202 — 99,50% |

JSX/hooks carregados pelo Vite SSR não estão nesses percentuais. Componentes e
efeitos têm verificações SSR/Chrome, sem alegação de cobertura numérica integral
do DOM. LCOV registra ramificações defensivas não cobertas. V8 pode variar contagem
de branches de código assíncrono entre execuções.

**378 testes backend aprovados**, zero falhas/skips, em 103,53 segundos. Cobertura
combinada de 14 módulos: **99%**, 1083/1088 linhas e 199/204 ramificações. Contas,
segurança, schemas de conta e postal mantêm 100% nos módulos medidos. Lacunas
anteriores de orders/create_admin não foram alteradas. Fixtures de regressão
preservaram snapshots de domínio e hash da planilha.

**Build Vite aprovado**: 77 módulos; CSS 32,72 kB (8,07 kB gzip); JS 290,84 kB
(90,79 kB gzip). Sem novas dependências; package-lock preservado. Avisos conhecidos
de Starlette/TestClient/HTTPX e Node TestsStream com três reporters, sem falhas.

## Chrome real, expiração e isolamento

Chrome 157.0.8103.51 headless, perfil temporário isolado, desktop 1440px e viewport
mobile 390px. API real e PostgreSQL local; dois usuários fictícios gerados em memória.
Não se usou o perfil/carrinho pessoal do navegador. Vite existente em localhost:5173
foi reutilizado; o servidor de teste usou localhost:8000 e encerrou ao finalizar.

**Sete grupos passaram, zero exceções JS não tratadas:**

1. Guarda de rota privada e cadastro com endereço obrigatório, autenticando
   automaticamente sem mudar o carrinho real de visitante criado pela interface.
2. Cookie HttpOnly/Lax/Path e Secure local; invisibilidade por document.cookie;
   ausência de JWT em Storage; CSRF ausente/incorreto rejeitado com 403; cookie
   sozinho não autentica auth/me (401).
3. Edição de perfil, consulta/edição/exclusão/criação do único endereço e CEP com
   autopreenchimento/fallback manual. Endpoint postal real, transporte ViaCEP simulado.
4. JWTs expirados em duas abas: **duas renovações, uma por aba, zero falhas e máximo
   de uma renovação em andamento**, ambas retornando autenticadas sem loops/replay.
5. Expiração absoluta da sessão, redirecionamento, logout offline com limpeza local
   e retry, logout real apagando cookie e revogando o JWT anterior (401 no reuso).
6. Credenciais inválidas com mensagem genérica, retorno à rota privada solicitada
   após login, troca de usuário sem dados anteriores, endereço existente de outro
   usuário com 404, carrinho preservado e logout refletido em outra aba.
7. Perfil/endereço em 390px sem overflow horizontal e capturas de login/cadastro/
   perfil/endereço inspecionadas, com e-mail/CPF/senha mascarados nas imagens.

O teste acelerou **somente o relógio de verificação da fixture** em 1801 segundos
para expirar o JWT e depois em oito dias para expirar a sessão. Assinatura, claims,
lifetimes de 1800 segundos/sete dias e handlers existentes não foram alterados.
Não se esperou 30 minutos/sete dias de relógio de parede e não se alterou o relógio
do Windows ou a configuração de produção.

O transporte externo ViaCEP foi simulado somente nesse processo para testar tanto
retorno válido quanto indisponibilidade sem dependência da internet. O handler
postal existente executou sua validação e retornou o contrato real.

### Preservação e sanitização das evidências

`tests/support/account_browser_server.py` substitui apenas a dependência de conexão
das contas por savepoints em uma transação externa. Uma exclusão mútua serializa
o uso dessa conexão de fixture; o Chrome mede separadamente a serialização de
requisições pelo Web Lock do cliente. Não é um teste de carga/múltiplos workers.

Ao encerrar: rollback, fechamento da conexão e nova comparação do snapshot de todas
as tabelas. `account-browser-isolation.json` confirma **rollback, snapshot de domínio
e planilha preservados**. Nenhuma conta/endereço/sessão de teste ficou permanente.
Sequências identity podem avançar com rollback normal do PostgreSQL; não foram
redefinidas. Produtos oficiais, preços e estoques permanecem intactos.

Credenciais são aleatórias em RAM, sem argumentos de shell/arquivos. As verificações
de revogação/ownership usam material de autenticação apenas em memória do processo
de teste; não exportam o token à aplicação ou persistem capturas de headers/bodies.
Sem HAR, traces de credenciais ou logs de autenticação. Relatório contém somente
booleans, contagens e nomes dos cenários. Capturas mascaram e-mail/senha/CPF e mostram
apenas dados fictícios. Verificação textual não encontrou JWTs ou e-mails aleatórios
dos usuários de teste nos relatórios account-*.xml/txt/json.

## Arquivos criados e modificados

Criados:

- `frontend/src/account/forms.js`
- `frontend/src/account/navigation.js`
- `frontend/src/services/account.js`
- `frontend/src/components/AddressFields.jsx`
- `frontend/src/components/AccountLink.jsx`
- `frontend/src/components/AccountGate.jsx`
- `frontend/src/pages/AuthPage.jsx`
- `frontend/src/pages/AccountPage.jsx`
- `frontend/tests/account.test.js`
- `frontend/tests/reactAccount.test.js`
- `frontend/scripts/checkAccountBrowser.mjs`
- `tests/support/account_browser_server.py`
- Este relatório e os 14 arquivos de evidência listados abaixo.

Modificados:

- `frontend/src/services/session.js`: perfil pelo cliente existente e validação de identidade.
- `frontend/src/services/runtime.js`: composição do serviço de conta.
- `frontend/src/routing/router.js`: login/cadastro/conta/endereço no mesmo roteador.
- `frontend/src/App.jsx`: composição e proteção das páginas de conta.
- `frontend/src/components/StoreLayout.jsx`: acesso à conta/logout no cabeçalho.
- `frontend/src/index.css`: formulários/conta responsivos na identidade existente.
- `frontend/tests/reactCatalog.test.js`: mock da sessão no layout compartilhado.
- `frontend/scripts/browserSession.mjs`: erro de espera sanitizado sem expressão avaliada.
- `frontend/package.json`: scripts de testes/browser, sem mudar dependências.
- `README.md`, `docs/README.md`, `tests/README.md`.

Não foram modificados backend/app, modelos, migrações, planilha, produtos, store
ou contratos. Sem metadados Git nesta cópia; lista registra os arquivos escritos.
SHA-256 preservados:

| Arquivo | SHA-256 |
| --- | --- |
| cartStore.js | 7413feb044de618212fdb632e29d6fc4644824b568c65cc8a6d17f47af316445 |
| cartStore.test.js | 6829e4f6c5ed9e14d4659d8694474ba339d00dd07d308301f73ec93d80075ac5 |
| Planilha oficial | 7132cc5be832a79068368710b5f69301739447dc490be72ed06b5b479fe795c4 |

Evidências em tests/evidence/:

- account-frontend-junit.xml, account-frontend-coverage.info, account-frontend-run.txt.
- account-backend-junit.xml, account-backend-coverage.xml, account-build.txt.
- account-browser.json, account-browser-isolation.json.
- account-login-desktop.png, account-profile-desktop.png, account-address-desktop.png.
- account-profile-mobile.png, account-address-mobile.png, account-register-mobile.png.

## Reprodução

Em frontend/:

```powershell
npm test
npm run test:account:coverage
npm run build
```

Com Vite em localhost:5173, PostgreSQL local configurado e **porta 8000 livre**:

```powershell
npm run check:account:browser
```

Esse script inicia/encerra a fixture isolada, usa Chrome instalado no caminho Windows
declarado, cria perfil temporário em tests/.tmp e confirma rollback ao finalizar.
Não executar simultaneamente a outras operações que alterem os dados do projeto,
pois o teste compara snapshots globais antes/depois. Não precisa de credenciais
ADMIN, schema novo, migration ou instalação de ferramentas de QA.

Na raiz, regressão backend:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.admin --cov=app.admin_schemas --cov=scripts.create_admin --cov=app.orders --cov=app.order_schemas --cov=app.cart --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/account-backend-coverage.xml --junitxml=tests/evidence/account-backend-junit.xml
```

## Limitações e pendências

- Aprovação antes da 8.5. Checkout, pedidos, administração e recuperação de senha
  continuam fora desta subetapa; Fase 4 não iniciada.
- A pendência de validação local autenticada em Chrome (cookies/CSRF/renovação/
  logout/duas abas) foi executada nesta entrega. Não equivale a validação HTTPS de
  produção, outros navegadores, dispositivos físicos ou auditoria completa.
- ViaCEP externo foi simulado; integração pela API real e fallback foram testados.
- Sem Web Locks, sessão segura falha explicitamente conforme a fundação. Sem
  BroadcastChannel, permanece a limitação de invalidação visual imediata entre abas.
- Backend continua a autoridade de validação; mensagens de erros inesperados são
  genéricas para evitar exposição de dados sensíveis.
