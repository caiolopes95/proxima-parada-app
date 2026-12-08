# BUG-001 — API ausente na execução local

Diagnóstico iniciado em 14/11/2026; recorrência reproduzida e validação final em
15/11/2026. Escopo exclusivo de correção operacional. 8.5 e Fase 4 não iniciadas.

## Causa raiz comprovada

O frontend estava ativo em localhost:5173, mas **nenhum processo escutava na porta
8000**. Chrome recusava GET products/categories e a preflight/chamada de refresh
com `net::ERR_CONNECTION_REFUSED`, sem resposta HTTP. As chamadas diretas a docs,
OpenAPI e catálogo falharam com WinError 10061 nos três destinos localhost,
127.0.0.1 e ::1. O mesmo estado reapareceu após o ambiente ser reiniciado.

Portanto, a causa observada é **indisponibilidade operacional do FastAPI**, não um
defeito demonstrado de catálogo, SQL, cookies ou CORS. Não é possível inferir só
do erro por que um processo anterior terminou. Nesta sessão, o backend iniciou
normalmente e permaneceu ativo; não foi reproduzida queda espontânea/startup crash.

`npm run dev` executa apenas Vite, conforme package.json. As validações anteriores
usavam processos temporários, inclusive a fixture de contas da 8.4, que encerra
ao finalizar. Testes aprovados não significam que a API normal ficou disponível
para a utilização posterior. A entrega precisava distinguir execução de testes
temporários da inicialização diária dos dois serviços.

## Diagnóstico das camadas

| Camada | Evidência |
| --- | --- |
| Processos/portas antes | Vite 5173 e PostgreSQL 5432 ativos; sem listener 8000; consulta de processos sem Python/Uvicorn servidor |
| PostgreSQL | Serviço PostgreSQL 17 ativo; conexão real pelo papel runtime verificada em transação somente leitura |
| Dados | 5 categorias, 36 produtos, 76 cores; não houve necessidade de correção de dados |
| Frontend | Vite retorna a aplicação; cliente aponta para http://localhost:8000/api/v1/ |
| Configuração | .env.example e config.js usam VITE_API_ORIGIN/localhost; .env local contém VITE_API_URL legado com 127.0.0.1, mas ele não controla o runtime atual |
| Carrinho | Runtime injeta a origem centralizada no store, prevalecendo sobre a variável legada; store não alterado |
| IPv4/IPv6 | localhost resolve para ::1 e 127.0.0.1; antes ambos recusavam conexão. Depois, bind 127.0.0.1 aceita localhost e IPv4; ::1 direto recusa, como esperado para esse bind |
| CORS | Origem http://localhost:5173 aceita, credentials=true, preflight 200. Origem alternativa 127.0.0.1:5173 recusada na preflight com 400 |
| Refresh | Antes: conexão recusada, sem HTTP. Depois: 401 REFRESH_INVALID esperado sem cookie; sem proteção CSRF: 403 CSRF_REJECTED |
| Inicialização | Started server process / Application startup complete / Uvicorn running em log real; listener permanece ativo depois da regressão |

Vite em loopback IPv6 e API em loopback IPv4 não exigem alterar URLs públicas ou
cookies: o Chrome acessou ambos por hostname localhost com sucesso. Não misturar
localhost e 127.0.0.1 nas URLs do navegador. Não houve troca de host, porta,
allowlist, JWT_SECRET, credenciais de banco, proxy, permissões ou configuração global.

## Correção operacional aplicada

FastAPI normal iniciado com o ambiente existente, sem fixture ou override:

```powershell
.\backend\.venv\Scripts\python.exe -B -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

O backend foi mantido ativo para utilização local, assim como o Vite já existente.
No procedimento manual, manter esse comando em um terminal e, em outro:

```powershell
npm --prefix frontend run dev
```

A API não inicia automaticamente quando somente o Vite é iniciado. Após reiniciar
o computador/encerrar processos, repetir os dois comandos. Não foi instalado serviço
Windows, agendamento, gerenciador de processos ou dependência de inicialização.

O README recebeu uma seção de execução diária antes das instruções de provisionamento.
Não foram alterados frontend/src, backend/app, package.json, .env, Vite, contratos
ou dados para esconder a indisponibilidade. As mensagens existentes de erro eram
compatíveis com a ausência do serviço; não foi criado fallback com produtos fictícios.

## Chamadas reais após início da API

| Chamada | Resultado |
| --- | --- |
| GET /docs | 200; Swagger renderizado também no Chrome |
| GET /openapi.json | 200 |
| GET /api/v1/categories | 200, 5 categorias |
| GET /api/v1/products?sort=name_asc&page=1&page_size=12 | 200, total 36, 12 itens na página |
| GET /api/v1/products?page_size=100 | 200, todos os 36 produtos |
| OPTIONS /api/v1/auth/refresh, origem localhost:5173 | 200 com allow-origin exato e credentials=true |
| POST /api/v1/auth/refresh, CSRF válido e sem cookie | 401 REFRESH_INVALID, limpeza do cookie inválido/ausente |
| POST /api/v1/auth/refresh sem X-CSRF-Protection | 403 CSRF_REJECTED |

401 de visitante anônimo não é a mesma falha de conexão recusada. A API deve
permanecer ativa para que essa resposta válida possa ocorrer.

## Chrome real integrado — sem simulação

Chrome 157.0.8103.51 headless, perfil temporário isolado, viewport desktop 1440px.
FastAPI normal, PostgreSQL real e Vite real. **Sem fixtures, mocks, interceptação
de endpoints, emulação de rede ou substituição de respostas** nessa verificação.
Não foram criados usuários ou pedidos; o carrinho fica no perfil temporário.

Sete grupos aprovados:

1. Swagger renderizado e API retornando as cinco categorias e os 36 produtos.
2. Home carregando categorias e quatro produtos destacados.
3. URL exata do defeito exibindo 12 produtos, sem painéis de indisponibilidade.
4. Busca submetida por nome e por texto da descrição, comparada à API real.
5. Filtros combinados de categoria/preço/tamanho e as quatro ordenações, comparados à API.
6. Paginação, recarga e voltar/avançar com URL e resultados preservados.
7. Catálogo → detalhe → adicionar visitante → carrinho, valores comparados ao POST
   quote real e persistência após recarga; estoque/preço do produto inalterados.

Zero falhas de rede inesperadas e zero exceções JavaScript não tratadas. O refresh
anônimo recebeu HTTP 401, não ERR_CONNECTION_REFUSED. Capturas antes/depois foram
abertas e inspecionadas. A investigação de autenticação aprofundada da 8.4 não foi
repetida: não houve alteração relacionada; a regressão pertinente foi executada.

## Testes e distinção de ambientes

- `npm test`: **143 aprovados**, zero falhas/skips. Inclui módulos com doubles e SSR;
  não é prova isolada de que uma API está escutando em localhost.
- Suíte backend completa: **378 aprovados**, zero falhas/skips. Usa PostgreSQL real
  e TestClient/fixtures isoladas já existentes; não equivale a Chrome no servidor normal.
- Cobertura backend: **99% combinada** nos 14 módulos medidos; 1083/1088 linhas e
  199/204 ramificações. Mantidas lacunas anteriores em orders/create_admin.
- `npm run build`: aprovado, 77 módulos; CSS 32,72 kB e JS 290,84 kB.
- `node scripts/checkBug001Browser.mjs`: sete grupos no ambiente real, sem interceptações.

Não foi criado teste unitário para um defeito de implementação inexistente na
evidência: a causa comprovada é operacional. O script novo verifica essa integração
real e falha se o backend estiver ausente ou os fluxos não corresponderem à API.
Ele não inicia ou falsifica a API e requer ambos os serviços já ativos.

Regressão backend/fixtures preserva os dados oficiais por rollback/cleanup existentes;
verificação adicional compara snapshot de domínio e hash da planilha ao diagnóstico
inicial. Não há migrations, mudanças de permissões ou alterações de produtos.
Persistem os avisos conhecidos de depreciação Starlette/TestClient/HTTPX.

## Arquivos e evidências

Modificado: `README.md` (inicialização diária de frontend e backend).
Criados: este relatório e `frontend/scripts/checkBug001Browser.mjs` (checagem operacional).
Código de aplicação e configuração sensível: **nenhum arquivo modificado**.

Em tests/evidence/:

- bug-001-diagnostics-before.json e bug-001-browser-before.json: diagnóstico original.
- bug-001-before.png: erro reproduzido com API ausente.
- bug-001-api-after.json e bug-001-startup.txt: HTTP/CORS e inicialização real.
- bug-001-browser-after.json: verificações/HTTP do Chrome sem headers/credenciais.
- bug-001-swagger.png, bug-001-home.png, bug-001-catalog.png, bug-001-cart.png.
- bug-001-frontend-tests.txt, bug-001-backend-junit.xml, bug-001-backend-coverage.xml.
- bug-001-build.txt e bug-001-preservation.json.

## Pendências e limite

Aguardar aprovação do responsável sobre o BUG-001. 8.5 e Fase 4 não iniciadas.
Nenhuma inicialização automática após reboot foi criada; os serviços precisam
estar ativos para uso local. A validação desta correção é desktop/localhost e
não representa implantação ou testes de carga/HTTPS de produção.
