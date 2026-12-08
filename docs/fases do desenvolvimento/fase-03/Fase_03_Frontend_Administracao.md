# Fase 03 — Subetapa 8.6: Administração

Data: 16/11/2026. Escopo exclusivo autorizado para 8.6; encerramento aguardando
aprovação. 8.7 e Fase 4 não iniciadas. Nenhuma dependência instalada, mudança de
contrato, migração, permissão, configuração sensível ou código backend de aplicação.
cartStore.js e os módulos de sessão/checkout anteriores foram preservados.

## Revisão e referência visual

Revisados os PDFs originais das Fases 1 e 2, decisões técnicas, contrato/código
da Entrega 7 e infraestrutura 8.1–8.5. O painel
`docs/protótipo/Mockup da Loja de Viagens Próxima Parada.png` orientou sidebar
azul-marinho, seleção azul, cartões brancos, bordas arredondadas e tabelas.
As opções meramente ilustrativas do protótipo não foram implementadas: sem
dashboard analítico, gestão de usuários/categorias, relatórios financeiros ou
edição de status de pedidos.

## Telas, componentes e navegação

- `#/admin` e `#/admin/produtos`: produtos ativos/inativos, preço oficial, categoria,
  estoque, situação e ações. Página na URL, 12 registros; ordenação fornecida pela API.
- `#/admin/produtos/novo`: SKU, nome, categoria existente, tipo, descrição, preço,
  tamanho informativo, capacidade opcional, cores, estoque inicial, situação,
  nome local da imagem e características. Confirmação antes do cadastro.
- `#/admin/produtos/{id}/editar`: campos comerciais permitidos; SKU imutável,
  estoque e situação com ações próprias. Confirmação antes de gravar.
- Desativar/reativar: PATCH de is_active, com confirmação. Sem exclusão física.
- `#/admin/produtos/{id}/estoque`: saldo consultado e nova contagem absoluta inteira,
  com confirmação explícita. Zero não desativa o produto; estoque único entre cores.
- `#/admin/pedidos`: pedidos de todos os compradores, página na URL e somente leitura.
- `#/admin/pedidos/{id}`: comprador, data/status, itens, cores/tamanhos, valores,
  endereço e pagamento simulado, a partir do snapshot oficial do pedido.
- Cabeçalho oferece Administração somente para perfil ADMIN. Sidebar contém
  somente Produtos e estoque, Pedidos e retorno à loja.

Componentes: AdminGate/AccessDenied, AdminPage, AdminProducts, AdminProductEditor,
AdminProductForm, AdminStock, AdminOrders, AdminOrder, AdminFeedback,
AdminPagination e AdminConfirmation. Reutilizados layout, sessão, categorias,
useResource, AsyncState, PurchaseSummary e formatador decimal existente.

Formulários têm rótulos, campos obrigatórios, limites e mensagens específicas.
Preço é tratado como string decimal, sem conversão financeira para ponto flutuante.
Não há arredondamento silencioso; cores são normalizadas e verificadas por duplicidade.
Imagem é somente nome local .webp, sem URL/diretório/upload; arquivos ausentes seguem
o placeholder existente. As tabelas têm região rolável focável; confirmações recebem
foco, permitem cancelar com Escape e restauram foco quando possível. Layout básico
para celular, priorizando desktop. Carregamento, erro, vazio, não encontrado,
acesso negado e sucesso são explícitos.

## Endpoints administrativos integrados

| Método | Endpoint | Uso |
| --- | --- | --- |
| GET | /api/v1/admin/products | Lista ativos/inativos, com page/page_size |
| POST | /api/v1/admin/products | Cadastro, resposta 201 |
| PATCH | /api/v1/admin/products/{id} | Edição comercial e is_active, resposta 200 |
| PATCH | /api/v1/admin/products/{id}/stock | Contagem absoluta, resposta 200 |
| GET | /api/v1/admin/orders | Consulta paginada de todos os pedidos |
| GET | /api/v1/admin/orders/{id} | Snapshot histórico do pedido |

Categorias vêm do GET público existente. Não existe GET administrativo de produto
individual, busca ou filtro administrativo no contrato. O serviço localiza um ID
percorrendo a listagem em páginas de até 100 itens, respeitando cancelamento e
detectando mudança no total; isso permite URL direta/recarga, inclusive de inativos.
Nenhum endpoint ou parâmetro comercial foi inventado.

## Segurança e integridade

AdminGate aguarda a sessão existente; visitante vai ao login com retorno interno
validado, CLIENTE recebe acesso negado, sem montagem dos formulários/listagens
privados. O serviço também confere o perfil local antes de enviar, como defesa
adicional. **A autorização efetiva permanece no backend**, que consulta o perfil
atual no banco. O teste revoga o perfil durante uma sessão com ADMIN ainda em
memória: a API retorna 403 e a interface mostra acesso negado.

useAdminResource trata o 403 antes da sanitização genérica de useResource,
distinguindo ausência de permissão de indisponibilidade sem mudar a fundação
compartilhada nem expor diagnósticos. A troca de identidade desmonta o conteúdo
privado; o cliente HTTP existente descarta respostas de uma geração de sessão antiga.

Todas as operações usam session.request com auth:true. JWT permanece no closure
de sessão, sem localStorage/sessionStorage. Login, refresh e logout preservam
cookies HttpOnly, CSRF, coordenação e retry limitado existentes. As rotas ADMIN
autenticam por Bearer, não por cookie; seguem esse contrato. O cliente HTTP aceita
apenas page/page_size nas listagens administrativas e códigos de erro fixos
permitidos, nunca mensagens/SQL/corpos arbitrários do servidor.

Escritas possuem guarda de concorrência além do botão. Timeout/rede/5xx deixam
resultado incerto, bloqueiam reenvio no formulário e orientam consultar a listagem
antes de repetir. Não foi adicionada idempotência inexistente ao cadastro ADMIN.
O contrato de estoque é absoluto, sem reserva ou atualização relativa. O backend
continua responsável por locks/transações/FKs e pela preservação dos snapshots.

## Testes e cobertura

- **181 testes frontend aprovados**, zero falhas/skips. Inclui regressão completa
  de catálogo, contas, sessão, produto/carrinho e checkout; os 52 testes originais
  do cartStore permanecem inalterados. Novos testes cobrem campos/limites,
  valores decimais, cores/imagens, rotas/retorno seguro, seis endpoints, bloqueio
  prévio por perfil, paginação/cancelamento, respostas malformadas, 403 após
  revogação, sanitização, concorrência/resultado incerto e renderização.
- **378 testes backend aprovados**, com PostgreSQL e fixtures isoladas. Um aviso
  de depreciação preexistente de Starlette/TestClient/HTTPX. Nenhum código backend
  de aplicação mudou; cobertura backend não foi medida novamente nesta subetapa.
- **Build Vite aprovado**, 93 módulos transformados; sem novas dependências.

Cobertura V8 dos módulos explicitamente medidos:

| Módulo | Linhas | Ramificações | Funções |
| --- | ---: | ---: | ---: |
| src/admin/model.js | 100% | 96,72% | 100% |
| src/admin/mutation.js | 100% | 93,75% | 100% |
| src/services/admin.js | 100% | 100% | 100% |
| Total medido | 100% | 97,66% | 100% |

Não equivale à cobertura integral do frontend: JSX/hooks/layouts têm testes de
renderização/integração e não integram essa porcentagem. Os testes unitários
JavaScript usam interfaces simuladas; são distintos das verificações integradas.

## Chrome real e preservação dos dados

Cinco grupos de integração aprovados com Chrome headless instalado, Vite em
localhost:5175, FastAPI em localhost:8002 e PostgreSQL real. Sem mocks ou
interceptação de respostas. Credenciais das duas fixtures são aleatórias e
transitórias; nenhuma senha/token/cookie foi persistido nos relatórios.

- Visitante redirecionado ao login com retorno validado; nenhum pedido de API
  administrativa disparado pela UI sem permissão.
- CLIENTE impedido em todas as seis telas administrativas; formulários/dados
  privados ausentes. Probes reais das seis rotas retornam 401 para visitante e
  403 para CLIENTE, inclusive tentativas de escrita.
- ADMIN real lista produtos, pagina/volta, cadastra um produto XT, edita por URL
  direta, ajusta estoque e desativa. POST 201; PATCHs 200. Preço inválido não é
  enviado; confirmação recebe foco, Escape cancela sem escrita. Quatro escritas
  administrativas efetivas; preflight CORS não é contado como escrita.
- Produto inativo permanece listado no ADMIN e retorna 404 na consulta pública.
- Pedido criado pela API real sobre o produto XT mantém nome, preço e cor
  originais após edição, ajuste/desativação; histórico e detalhe ADMIN consultados.
- Celular sem overflow da página, com tabela rolável; revogação do perfil no banco
  durante a sessão ativa retorna 403 e oculta o conteúdo, sem depender de novo login.

Todas as escritas, inclusive usuário ADMIN, produto XT e pedido da fixture,
estão sob transação externa revertida. Os endpoints e SQL são reais; somente a
conexão é fornecida pela fixture para isolamento e rollback. Snapshot de todas as
tabelas de domínio e SHA-256 da planilha antes/depois confirmam preservação.
**Os 36 produtos, estoques, pedidos oficiais e planilha foram preservados; nenhum
administrador/usuário/pedido de teste permaneceu no banco.** Sequências identity
podem avançar com rollback, sem redefinição ou alteração de dados oficiais.

Evidências em tests/evidence/:

- admin-ui-frontend-run.txt, admin-ui-frontend-junit.xml e admin-ui-frontend-coverage.info.
- admin-ui-backend-run.txt, admin-ui-backend-junit.xml e admin-ui-build.txt.
- admin-ui-browser-result.json, admin-ui-access-result.json e admin-ui-browser-isolation.json.
- admin-ui-visitor-login.png, admin-ui-common-user-denied.png,
  admin-ui-products-desktop.png, admin-ui-edit-confirmation.png,
  admin-ui-stock-confirmation.png, admin-ui-inactive-preserved.png,
  admin-ui-orders-desktop.png, admin-ui-order-history-preserved.png,
  admin-ui-products-mobile.png e admin-ui-revoked-role-denied.png.

## Arquivos criados e modificados

Criados:

- frontend/src/admin/model.js e mutation.js.
- frontend/src/services/admin.js.
- frontend/src/hooks/useAdminMutation.js e useAdminResource.js.
- frontend/src/components/AdminGate.jsx e AdminConfirmation.jsx.
- frontend/src/pages/AdminPage.jsx.
- frontend/tests/admin.test.js e reactAdmin.test.js.
- frontend/scripts/checkAdminBrowser.mjs.
- tests/support/admin_browser_server.py.
- Este relatório e as evidências admin-ui- acima.

Modificados:

- frontend/src/App.jsx e frontend/src/routing/router.js.
- frontend/src/services/runtime.js e http.js.
- frontend/src/account/navigation.js e frontend/src/components/AccountLink.jsx.
- frontend/src/index.css e frontend/package.json (somente scripts, sem dependências).
- frontend/tests/account.test.js: administração passa a destino interno aprovado;
  destinos inexistentes/externos continuam rejeitados.
- README.md, docs/README.md e tests/README.md.

Não alterados: cartStore.js, session.js, módulos de checkout, contratos/backend,
schema/migrações, .env, package-lock.json, permissões, PDFs e planilha original.

## Reprodução, limitações e pendências

Em frontend/: npm run test:admin:coverage, npm run build e npm run check:admin:browser.
Na raiz: backend/.venv/Scripts/python.exe -B -m pytest -q.
Chrome/PostgreSQL e dependências existentes necessários; portas 5175/8002 livres.
Serviços de fixture encerram ao final e não substituem a inicialização diária.

- Nenhum ADMIN permanente foi criado. Para uso local legítimo, permanece o
  bootstrap interativo aprovado na Entrega 7, com dados/senha escolhidos pelo
  responsável; não executar automaticamente sobre o banco oficial.
- Busca de produto por ID percorre páginas; para catálogos maiores pode exigir
  várias chamadas. Sem novo endpoint, filtro ou alteração de contrato.
- Consulta pode ficar desatualizada entre leitura/confirmação. Estoque aplica
  contagem absoluta e edição comercial segue o PATCH existente, sem versionamento
  otimista. Consulte o estado antes de repetir uma escrita incerta.
- Validação visual/acessibilidade básica em Chrome; sem certificação completa,
  matriz de navegadores, carga, CI/CD ou início da Fase 4.

Aguardando aprovação antes de qualquer avanço à 8.7.
