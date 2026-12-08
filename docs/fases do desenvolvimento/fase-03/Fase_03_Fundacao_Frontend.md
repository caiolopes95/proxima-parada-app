# Fase 03 — Entrega 8.1: Fundação do frontend

Data: 14/11/2026. Implementação limitada à subetapa 8.1 autorizada.
Subetapa 8.2 e Fase 4 de QA não iniciadas. Sem publicação ou novas dependências.

## Estrutura e navegação

React, JavaScript, Vite e Tailwind existentes foram preservados. A estrutura separa
`pages/`, `components/`, `services/`, `contexts/`, `hooks/`, `routing/` e `cart/`.
O runtime injeta sessão/carrinho no contexto. Hooks usam `useSyncExternalStore`.

Rotas `#/` e `#/integration`; caminho desconhecido apresenta mensagem e retorno.
Fragmentos usam histórico nativo, sem exigir fallback de rotas no servidor ou
instalar roteador. A estratégia de rotas definitivas poderá ser avaliada antes
das telas. `#/integration` consulta somente `GET /api/v1/categories` e mostra
disponibilidade da API, estado da sessão e disponibilidade da persistência.
Desmontagem cancela a consulta. Não lista produtos, itens, preços ou dados pessoais.

## HTTP e configuração

`config.js` centraliza `VITE_API_ORIGIN`, default `http://localhost:8000`, e prefixo
`/api/v1/`. Rejeita credenciais, query, fragmento, caminho e HTTP fora de localhost.
`VITE_*` é público e nunca deve conter segredos. O runtime injeta essa origem no
store original; não é necessário definir o antigo `VITE_API_URL`.

O cliente aceita caminhos relativos dentro da API e GET/POST/PATCH/DELETE.
Recusa URLs externas, travessia, query no caminho, Authorization do chamador e
redirecionamentos. Não há parâmetros de busca/paginação nesta fundação; serviços
específicos poderão ser preparados quando utilizados pelas próximas telas.

Bearer somente com `auth: true`. Cookies somente com `csrf: true`, que acrescenta
`X-CSRF-Protection: 1`; demais chamadas usam `credentials: omit`. Body JSON, cache
`no-store`, AbortSignal do chamador e timeout padrão de dez segundos.
`Idempotency-Key` é o único header adicional permitido. Não há geração de pedidos.

Erros contêm código técnico, status e mensagem genérica, sem body bruto, mensagem
arbitrária da API, URL, credenciais, causa da exceção ou valores enviados.
Configuração/headers inválidos também têm erros sanitizados. 204 retorna null;
JSON inválido, rede e cancelamento têm códigos próprios. Mensagens/validações das
telas não foram antecipadas.

## Autenticação e concorrência

Access token permanece na closure de `createSession`, fora de React state,
Storage, cookies JavaScript, URLs, mensagens entre abas e logs. Snapshot contém
somente status/perfil. O navegador administra o refresh HttpOnly, sem leitura JS.

Login, cadastro, refresh e logout seguem os contratos existentes e usam o mesmo
Web Lock `proxima-parada.session.v1`. Serializa rotação entre abas da mesma origem:
cada aba usa o cookie atualizado pelo navegador e mantém seu próprio access token.
Sem Web Locks, operações falham explicitamente, sem fallback em localStorage.

Refresh simultâneo na mesma aba compartilha uma Promise. Inicialização é idempotente,
inclusive com efeitos duplicados do StrictMode. Um 401 Bearer pode renovar e repetir
a chamada uma vez. 401 atrasado de token já renovado usa o token atual.
Login/refresh não renovam recursivamente. Falha de refresh limpa a sessão e bloqueia
novas renovações automáticas enquanto anônima; login/renovação explícita continuam
disponíveis. Não há retry de rede, 403, 422, 5xx ou operações públicas.

Uma geração de sessão descarta respostas pendentes após logout, troca de conta ou
invalidação de outra aba. Impede repetir mutação antiga com credenciais de outra
pessoa ou devolver dados antigos após logout. Cancelar um chamador durante refresh
não cancela a renovação compartilhada. A espera de lock e o HTTP da renovação têm
timeouts próprios; a espera do chamador respeita seu sinal/timeout.

BroadcastChannel transmite apenas `session-changed`, nunca token/perfil, ao trocar
conta ou encerrar sessão. Outras abas limpam a memória. Restauração por bfcache
também limpa a sessão. Sem BroadcastChannel não há invalidação visual imediata
entre abas; Web Locks e revogação verificada pelo backend continuam protegendo APIs.

Logout limpa a memória antes da chamada. Se o servidor estiver indisponível, o
erro é propagado: o cookie HttpOnly não pode ser apagado pelo frontend e a
revogação servidora precisa ser repetida. Não há tela de autenticação nesta etapa.

## Carrinho preservado

`cartStore.js` e os 52 testes existentes não foram editados/substituídos.
`createReactCart` mantém snapshots estáveis para React, observa eventos do store,
reconcilia entre leitura/assinatura e remove assinaturas no desmonte. As ações
continuam sendo as originais. Falha de Storage/corrupção não apaga dados.
A inicialização não consulta cotação nem altera itens.

O transporte de cotação original mantém suas proteções/testes e recebe a origem
centralizada. Não houve migração de transporte, alteração da persistência, merge
no login ou carrinho visual. O store continua restrito à API local; produção está
fora desta fundação local.

## Localhost, CORS e cookies

1. Iniciar backend com o ambiente já configurado e `APP_ENV=development`; usar
   `http://localhost:8000` no navegador, conforme README.
2. Copiar `frontend/.env.example` para `.env` se necessário, mantendo
   `VITE_API_ORIGIN=http://localhost:8000`. Executar `npm run dev` e abrir
   `http://localhost:5173/#/` e `http://localhost:5173/#/integration`.
3. Dev/preview fixam host localhost e porta 5173 com `strictPort: true`. Fechar dev
   antes de abrir preview. Porta ocupada causa erro em vez de mudar a origem CORS.

Allowlist existente: `http://localhost:5173` e `http://localhost:8000`. CORS permite
credentials e Authorization/Content-Type/X-CSRF-Protection/Idempotency-Key. Browser
fornece Origin; frontend não o define manualmente. As portas são cross-origin e
same-site. Cookie existente: HttpOnly, SameSite=Lax, Path=/api/v1/auth, sem Domain;
HTTP local sem Secure, produção com Secure obrigatório. Não misturar localhost e
127.0.0.1 no navegador. Não houve proxy ou alteração do backend. Sem cookie, 401
inicial de refresh é esperado e mantém estado anônimo sem loop.

A regressão backend verificou `test_cors_allowlist`, CSRF, Path/HttpOnly/SameSite,
Secure de produção e recusa de autenticação Bearer por cookie. Essa validação de
contrato não substitui uma sessão real de navegador.

## Testes e cobertura

**77 testes frontend aprovados**: 52 existentes e 25 novos. **378 testes backend
aprovados**. Zero falhas/skips. Build Vite aprovado: 42 módulos, JS 237,44 kB
(75,11 kB gzip). Node local 26.13.1.

Novos casos: transporte/sanitização, cancelamento/timeout, single-flight, 401
concorrentes/atrasados, locks entre abas simuladas, troca de conta com resposta
pendente, logout durante refresh, falhas de lock, anônimo sem loops, mensagens sem
credenciais, bfcache, adaptador de persistência, rotas e renderização React por SSR.

| Escopo V8 | Linhas | Ramificações | Funções |
| --- | --- | --- | --- |
| Sete módulos JS diretos, inclui store existente | 515/515 — 100% | 351/363 — 96,69% | 101/102 — 99,02% |
| Seis módulos JS novos | 249/249 — 100% | 165/176 — 93,75% | 55/56 — 98,21% |

Módulos: cartStore, reactCart, router, config, http, runtime, session.
V8 mede linhas desses arquivos, não todo o frontend. JSX/hooks carregados pelo Vite
SSR foram verificados por renderização e não entram nos percentuais. Sem cobertura
numérica de DOM, efeitos React ou E2E. Lacunas no LCOV incluem caminhos defensivos
e variações de falha/limpeza; branches V8 podem variar com execução assíncrona.

Backend: 14 módulos medidos, 1083/1088 linhas e 199/204 ramificações, **99% combinado**.
Persistem lacunas anteriores em orders/create_admin. Fixtures validaram snapshots
das tabelas e hash da planilha antes/depois. Sem alteração de schema, produtos,
contratos ou fontes backend. Testes usam as transações/fixtures e cleanup restrito
já definidos na regressão.

Evidências em `tests/evidence/`:

- `frontend-foundation-junit.xml`: regressão frontend final.
- `frontend-foundation-coverage.info`: LCOV frontend.
- `frontend-foundation-backend-junit.xml`: regressão backend completa.
- `frontend-foundation-backend-coverage.xml`: cobertura backend.
- `frontend-foundation-build.txt`: saída do build final.

Reprodução frontend, em `frontend/`:

```powershell
npm test
npm run test:coverage
npm run build
```

Reprodução backend, na raiz:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.admin --cov=app.admin_schemas --cov=scripts.create_admin --cov=app.orders --cov=app.order_schemas --cov=app.cart --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/frontend-foundation-backend-coverage.xml --junitxml=tests/evidence/frontend-foundation-backend-junit.xml
```

Avisos sem falha: depreciação Starlette/TestClient/HTTPX anterior e
MaxListenersExceededWarning do TestsStream do Node com três reporters.
O sandbox bloqueou processos Node/esbuild com EPERM; testes/build executaram com
a permissão externa solicitada pelo mecanismo de execução.

## Arquivos e dependências

Novos arquivos técnicos:

- `frontend/src/services/config.js`, `http.js`, `session.js`, `runtime.js`.
- `frontend/src/cart/reactCart.js`.
- `frontend/src/routing/router.js`.
- `frontend/src/contexts/RuntimeContext.jsx`.
- `frontend/src/hooks/useSession.js`, `useCart.js`.
- `frontend/src/components/TechnicalNavigation.jsx`.
- `frontend/src/pages/FoundationPage.jsx`, `IntegrationPage.jsx`.
- `frontend/.env.example`.

Novos testes: `frontend/tests/foundation.test.js` e `reactFoundation.test.js`.
Novos documentos/evidências: este relatório e os cinco arquivos acima.

Atualizados: `frontend/src/App.jsx`, `frontend/src/main.jsx`,
`frontend/vite.config.js`, `frontend/package.json` (script de cobertura),
`README.md`, `docs/README.md` e `tests/README.md`.
`package-lock.json` preservado. **Nenhuma dependência instalada**.
O diretório não contém metadados Git; a lista registra os arquivos escritos nesta
subetapa, sem atribuir alterações anteriores a ela.

## Pendências

- Aprovação explícita antes de 8.2 e recebimento dos oito protótipos antes de telas.
- Navegador real: montagem/efeitos React, histórico, cookies e múltiplas abas não
  foram executados nesta verificação Node/SSR/TestClient. Locks entre abas são
  simulados nos testes; não há alegação de E2E.
- Web Locks é necessário para sessão/mutações seguras do carrinho;
  BroadcastChannel fornece invalidação imediata entre abas quando disponível.
- Não há home, catálogo visual, produto, carrinho visual, checkout, administração
  ou formulário definitivo. Fase 4 de QA permanece não iniciada.
