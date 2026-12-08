# Subetapa 8.7 — Diagnóstico, correções e validação da estabilização

Data: 16/11/2026. Diagnóstico inicial seguido de autorização específica para corrigir
EST-001, EST-002 e EST-003, nessa ordem.
**Estado atual: os três defeitos foram corrigidos e validados. Aguardando aprovação
do responsável para encerrar a Fase 3. Fase 4 não iniciada. BUG-001 permanece encerrado.**

Resultados atuais: 9 regressões específicas, 190 testes frontend e 378 backend
aprovados; build Vite e Chrome com serviços reais aprovados. Detalhamento das
correções, arquivos, cobertura, evidências e limites na seção 9.

As seções 1–8 preservam o diagnóstico anterior às correções, incluindo suas
reproduções e prioridades originais; não representam defeitos ainda abertos.

## 1. Diagnóstico geral e método

A aplicação possui os módulos previstos para execução local: loja, catálogo,
produto, carrinho visitante, autenticação/conta, checkout/pedidos e administração.
React/Vite, FastAPI e PostgreSQL estão integrados e disponíveis nesta execução.
As suítes existentes e o build passam. Isso não elimina defeitos em combinações
de estados ainda não cobertas: foi reproduzido um risco de duplicação de compra
na recuperação entre abas, que impede recomendar o encerramento da Fase 3 agora.

Revisados os requisitos das Fases 1/2, decisões/contratos da Entrega 1, relatórios
e código das Entregas 2–7, relatórios/infraestrutura 8.1–8.6, BUG-001 e o painel
`docs/protótipo/Mockup da Loja de Viagens Próxima Parada.png`.

O backend mantém modelos, validações, autorização, Decimal, transações/locks e
idempotência. O frontend separa serviços, estado de sessão/carrinho/checkout,
hooks, componentes e páginas. Não foram identificados dependências novas necessárias
ou motivos para substituir o roteador, a sessão ou cartStore.js.

Tipos de evidência, sem os confundir:

- **Integração real atual:** chamadas a localhost:8000/5173 e Chrome headless,
  sem interceptação/mocks. Somente consultas públicas, cotação oficial, carrinho
  local em perfil temporário e acesso de visitante. Nenhum cadastro/pedido/admin
  foi criado nesses fluxos do Chrome.
- **Suítes existentes:** frontend com doubles/interfaces simuladas e renderização;
  backend com handlers/PostgreSQL e fixtures de teste com rollback/cleanup já
  implementados. A suíte confere snapshots de domínio e hash da planilha.
- **Reproduções lógicas adicionais:** controlador atual de checkout, Storage e
  transporte simulados em processo isolado, sem HTTP ou escrita no banco. Comprovam
  transições do código; não são apresentadas como duas compras reais no servidor.
- **Evidência histórica:** Chrome autenticado das 8.4–8.6, conforme relatórios
  aprovados. Não foi repetida nesta rodada a compra autenticada ou escrita ADMIN.

Somente este relatório, evidências novas e artefatos de testes/build foram gerados.
Hashes de 103 arquivos existentes de código, dependências, configuração e planilha
foram comparados antes/depois: nenhum mudou. Não houve edição de fonte, schema,
contrato, dependências, .env ou configuração de serviços.

## 2. Defeitos encontrados

Severidade reflete impacto; prioridade indica a ordem proposta. Nenhum item foi corrigido.

### EST-001 — Alta / P0 / bloqueador de encerramento

**Recuperação antiga pode gerar uma nova chave e uma segunda compra lógica.**

Reprodução sobre `frontend/src/checkout/controller.js`:

1. Aba A revisa e envia a compra; o transporte perde a resposta. Estado pending.
2. Aba B recupera a mesma chave, confirma o pedido existente e limpa seus itens.
3. B usa a ação explícita de iniciar nova compra, removendo o diário compartilhado,
   e adiciona um carrinho idêntico para uma compra futura.
4. A continua mostrando Recuperar confirmação. Ao clicar, não encontra diário;
   como ainda tem preview/body/baseline antigos, cria outro UUID e envia novamente.

Resultado da reprodução: duas compras lógicas no transporte simulado, embora a
última ação em A fosse recuperar a primeira. O replay intermediário de B usou
corretamente a chave original. O problema é a nova chave criada por A depois do reset.

Causa: `confirm()` aceita `!entry` com preview/body existentes sem exigir um estado
de nova revisão nem vincular a recuperação à identidade imutável da tentativa
original. `reset()` em outra aba remove o diário; a instância antiga retém seu estado.
Web Lock serializa as operações, mas não impede essa sequência ordenada.

Referências: controller.js:62–71 e :83–86. Evidência:
`tests/evidence/stabilization-checkout-race.json`.
**Não houve pedido duplicado real no banco durante este diagnóstico.** O backend
aceitar uma chave nova para uma nova compra é parte do contrato; a causa identificada
está no ciclo de vida da tentativa no frontend, não na restrição de unicidade do banco.

Impacto potencial: pedido/baixa adicional de estoque sem uma nova confirmação
intencional. Pagamento é simulado, mas o registro e a baixa de estoque são relevantes.

### EST-002 — Média / P1

**Falha de Storage ao persistir rejeição deixa checkout preso em sending.**

Reprodução isolada: gravação inicial do diário funciona; a API simulada rejeita
com 409/INSUFFICIENT_STOCK; a segunda gravação, que marcaria rejected, falha.
O controlador publica o erro CHECKOUT_STORAGE, mas continua em sending, embora
a promessa HTTP já tenha terminado. O diário anterior permanece pending.

Causa: a gravação no catch pode lançar antes da publicação do estado de recuperação
em controller.js:79–80. CheckoutPage.jsx:33 desabilita a recuperação enquanto sending.
Recarregar permite reler pending, mas essa recuperação não é oferecida na tela atual.
Além disso, a mensagem genérica CHECKOUT_STORAGE afirma que nenhum novo envio foi
iniciado mesmo quando a falha ocorre depois de um envio; falta distinguir o contexto.

Evidência: `tests/evidence/stabilization-checkout-storage.json`.
Teste lógico com armazenamento/transporte simulados; nenhuma API real rejeitada
ou armazenamento do usuário foi danificado para reproduzi-lo.

### EST-003 — Baixa / P2

**ID de produto inválido no cliente é apresentado como indisponibilidade do serviço.**

No Chrome real, `#/produto/9223372036854775806` termina com “O serviço está
indisponível no momento”. O serviço de catálogo rejeita localmente o ID fora da
precisão segura de Number, antes da chamada HTTP; não foi uma indisponibilidade.
Produto inexistente com ID válido já tem tratamento específico de 404.

Causa: catalog.js:49 gera INVALID_PRODUCT_ID; ProductPage trata 404, mas os demais
erros seguem para o estado genérico, que descarta os metadados. Corrigir a mensagem
não significa remover a proteção contra perda de precisão ou alterar o BIGINT da API.
Evidência: observação invalidProductIdMessage em stabilization-public-browser.json.

## 3. Telas, protótipo, responsividade e acessibilidade

Identidade azul/branca, cantos arredondados, cartões e tabelas estão coerentes
entre loja, conta, checkout e ADMIN. A avaliação pública atual confirmou:

- Home: cinco categorias, quatro produtos reais e amostra estável na visualização.
- Catálogo: 12 itens, URL recarregável, busca, ordenação, filtros combinados,
  opções de tamanho da categoria completa e ausência de resultados.
- Produto/carrinho: escolha de cor, adição/quantidade, cotação oficial, persistência
  de referências e produto esgotado impedido de adicionar.
- Visitante: checkout e páginas privadas redirecionam ao login com retorno interno,
  mantendo o carrinho. Não foi efetuado login nesta verificação pública.
- Mobile a 390 e 320 px: Home, catálogo, produto, carrinho, login e cadastro sem
  overflow horizontal da página. Não equivale a teste de dispositivo físico.
- Consulta real do CEP 01001000 retornou HTTP 200 e autopreenchimento; não houve cadastro.
- Link de salto é o primeiro destino do teclado e foca main-content. Controles têm
  rótulos, ações nativas e foco visível; estados usam alert/status em pontos principais.

Após paginar, activeElement passa a BODY, mas o próximo Tab alcança o primeiro
produto novo. A página 2 apareceu no topo nessa reprodução. Portanto não foi
comprovado bloqueio de teclado nem defeito de rolagem: anunciar melhor título/página
é uma melhoria de contexto acessível, não um bloqueador. Não houve auditoria completa
de contraste, leitor de tela ou conformidade de acessibilidade.

Divergências previstas/aceitas, que **não são defeitos obrigatórios**:

- Ilustração CSS no banner, logotipo textual e placeholders em vez de fotos/logo
  definitivos; fontes do sistema. Os assets finais continuam dependentes de fornecimento.
- Frete sem mínimo, ausência de parcelamentos, promoções, avaliações e favoritos:
  regras aprovadas/API prevalecem sobre textos ilustrativos do protótipo.
- Uma imagem por produto; tamanho informativo, sem galeria/variante inventada.
- Login sem recuperação de senha, inexistente no contrato.
- ADMIN sem dashboard financeiro, gestão de usuários/categorias ou status de pedidos.
- Checkout com etapas próprias e prévia oficial; nenhuma coleta de dados de cartão.

Melhorias opcionais de apresentação: recolher filtros no mobile, reduzir a altura
da introdução de login/cadastro e aperfeiçoar o anúncio de navegação SPA. Não há
protótipo mobile detalhado aprovado para exigir fidelidade específica dessas composições.

## 4. Pendências herdadas e manutenção

| Tema | Situação consolidada |
| --- | --- |
| PostgreSQL/app, carga e catálogo inicialmente pendentes | Resolvidos pelas entregas posteriores e leituras atuais: 5 categorias/36 produtos |
| Cookies/CSRF/renovação/abas pendentes na 8.1–8.3 | Executados historicamente na 8.4; não registrar novamente como trabalho nunca realizado |
| Autenticação/checkout/ADMIN no Chrome atual | Cobertura histórica 8.4–8.6 e regressão automatizada atual; revalidar com fixtures reais após corrigir os achados |
| ViaCEP externo simulado na 8.4 | Consulta real atual funcionou para um CEP; não é garantia de disponibilidade contínua |
| Primeiro ADMIN permanente | Não criado deliberadamente; bootstrap interativo existe, com dados escolhidos pelo responsável |
| Assets finais | Imagens/logo/fonte continuam provisórios conforme autorização, sem bloquear funcionalidade por si só |
| TestClient/HTTPX | Um aviso de depreciação persiste; testes passam e pip check não encontrou requisitos quebrados |
| Busca ADMIN por ID/tamanhos do catálogo | Percorre páginas por limitação dos contratos; sem novo endpoint autorizado |
| Estoque absoluto ADMIN | Pode aplicar uma contagem após outra operação concorrente; segue o contrato, sem versionamento otimista |
| Produção/HTTPS/outros navegadores/carga | Não validados nesta rodada; não confundir execução local com prontidão para publicação ou Fase 4 |

Não foi constatado problema de arquitetura que exija refatoração ampla. Pontos
de manutenção opcionais: unificar a formatação monetária de catálogo e carrinho
(sem erro de preço observado), parametrizar paginações repetidas, remover props
sem uso como linkToCatalog/navigate e revisar a exposição das rotas técnicas
foundation/integration com textos da 8.1. Há avisos de “estado atual” envelhecidos
em relatórios históricos; consolidar um índice atual sem apagar o histórico.

## 5. Segurança, integridade e execução local

Pontos favoráveis observados: JWT somente na memória da sessão, cookie HttpOnly
no contrato, CSRF nos endpoints de cookie, origens exatas, backend como autoridade
de ADMIN/identidade, parâmetros SQL vinculados, valores Decimal, snapshots de
pedidos e transações/locks de estoque. Não foi identificado vazamento de token,
senha ou cookie nas novas evidências. A revisão não equivale a pentest ou garantia
de ausência de vulnerabilidades.

O risco EST-001 pode contornar a intenção da idempotência por troca de chave;
não há evidência de falha da idempotência da mesma chave no backend.
Sem BroadcastChannel/Web Locks há limitações de sessão já documentadas; não
adicionar fallback inseguro. Remover/recriar uma linha idêntica do carrinho também
não fornece um histórico de revisões: a limpeza condicional compara o estado
atual, conforme a capacidade aprovada do store. Não propor alteração do store
sem justificativa e autorização específica.

PostgreSQL 17 foi verificado no destino/papel app esperados, sem superuser.
listen_addresses='*' permanece: pode permitir escuta além de loopback, dependendo
de pg_hba/firewall. Não foi comprovado acesso remoto indevido e nenhuma configuração
foi alterada. Revisar antes de exposição externa, com autorização separada para
mudança sensível; não é evidência de exploração nem razão para mascarar BUG-001.

BUG-001 não foi reproduzido com os serviços ativos. Chamadas reais:

| Requisição | Resultado atual |
| --- | --- |
| Vite localhost:5173 | 200 |
| /docs e /openapi.json | 200 |
| GET /api/v1/categories | 200, cinco categorias |
| GET /api/v1/products?page_size=100 | 200, 36 produtos |
| GET /api/v1/orders e /api/v1/admin/products sem Bearer | 401, no-store |
| POST /api/v1/auth/refresh sem cookie, com CSRF | 401 esperado para visitante |
| Mesmo refresh sem cabeçalho CSRF | 403 esperado |
| GET /api/v1/postal-codes/01001000 | 200, API real/ViaCEP |

CORS respondeu com http://localhost:5173. localhost resolveu para ::1 e 127.0.0.1;
a integração atual funcionou, sem incompatibilidade comprovada entre esses endereços.
A origem efetiva do cliente é localhost:8000, pelo padrão central da configuração.
O procedimento correto continua: PostgreSQL ativo, terminal FastAPI mantido aberto
e terminal Vite mantido aberto. npm run dev sozinho não inicia o backend. Os
servidores temporários dos testes não substituem essa execução diária. Inicialização
conjunta automatizada seria melhoria operacional opcional, não correção necessária
para um serviço que não foi iniciado.

## 6. Resultados e evidências

- Frontend: **181/181 aprovados**, sem falhas/skips.
- Backend: **378/378 aprovados**, um aviso preexistente; conferências de preservação
  de dados/planilha da suíte aprovadas. Fixtures existentes podem avançar sequências
  identity com rollback/cleanup, sem redefinição ou mudança de dados oficiais.
- Build Vite: **aprovado**, 93 módulos; JS 332,54 kB (101,64 kB gzip) e CSS 39,09 kB.
- pip check: nenhum requisito quebrado. Nenhum pacote instalado/atualizado.
- Chrome público: integração real concluída, zero exceções não tratadas no fluxo
  final. Testes autenticados com escrita não repetidos nesta inspeção não destrutiva.
- Cobertura não foi medida novamente; percentuais anteriores não são atribuídos
  a este diagnóstico. A aprovação das suítes não cobre os dois novos cenários lógicos.

Evidências novas em tests/evidence/:

- stabilization-frontend-run.txt, stabilization-backend-run.txt,
  stabilization-backend-junit.xml e stabilization-build.txt.
- stabilization-live-api.json e stabilization-local-config.json.
- stabilization-public-browser.json: fluxo público final completo e medições mobile.
- stabilization-keyboard.json: foco após paginação e próximo Tab.
- stabilization-checkout-race.json e stabilization-checkout-storage.json:
  reproduções lógicas isoladas, explicitamente sem HTTP/banco.
- stabilization-baseline.json e stabilization-preservation.json: hashes e resultado
  de preservação de código/dependências/configuração/planilha.
- Screenshots stabilization-home-desktop.png, stabilization-catalog-desktop.png,
  stabilization-cart-desktop.png, stabilization-pagination-navigation.png e
  stabilization-{home,catalog,product,cart,login,register}-mobile.png.

Os primeiros comandos de inspeção do Chrome foram interrompidos por condição de
espera/codificação de seletor do comando, sem alteração no aplicativo. Os resultados
completos de referência são stabilization-public-browser.json e stabilization-keyboard.json,
não o JSON parcial da primeira tentativa de inspeção.

## 7. Plano priorizado, sujeito à aprovação

**P0 — Bloqueador, EST-001:** vincular a recuperação à tentativa original. Ausência
ou substituição do diário em outra aba não pode transformar recuperação em nova
compra. Não gerar nova chave/corpo nesse estado; exigir recuperação segura ou
revisão explícita apropriada. Considerar invalidação de estado antigo entre abas,
mas manter a guarda de identidade da tentativa independente da atualização visual.
Criar regressões para A/B, replay/reset, carrinho idêntico e diário removido/trocado.
Reproduzir depois em Chrome com fixtures reais isoladas, sem consumir estoque oficial.

**P1 — Defeito, EST-002:** garantir saída de sending mesmo se a persistência do
resultado falhar; preservar tentativa e permitir recuperação segura. Diferenciar
erro de Storage antes e depois do envio. Testar falhas antes do primeiro envio,
ao persistir rejeição e após resposta de confirmação, sem repetir limpeza indevida.

**P2 — Defeito baixo, EST-003:** apresentar ID/URL inválidos como entrada inválida
ou produto não encontrado, sem atribuir indisponibilidade ao backend saudável.
Preservar proteção contra perda de precisão e contrato da API.

**P2/P3 — Opcionais:** anunciar contexto de rota, compactar mobile, consolidar
formatadores/paginações e atualizar índice/rotas técnicas. Não misturar esses
itens com os bloqueadores nem exigir assets não fornecidos como defeitos novos.

Não foi identificada necessidade de dependência, migração, alteração de API ou
mudança do cartStore para os três defeitos. Qualquer necessidade diferente deve
ser justificada e aprovada antes da execução.

## 8. Critérios objetivos para encerrar a Fase 3

1. EST-001 corrigido e coberto: recuperar a tentativa antiga nunca envia uma nova
   chave ou confirma a intenção de outra aba; no cenário A/B há somente o pedido
   esperado e uma baixa correspondente, inclusive com resposta incerta.
2. EST-002 corrigido: toda operação concluída/expirada sai de sending para estado
   coerente, mesmo com erro de Storage; não perde a chave nem apaga alterações
   posteriores do carrinho. Mensagem corresponde à fase real do envio.
3. Sem defeitos críticos/altos abertos; médios relevantes corrigidos. EST-003 e
   demais baixos resolvidos ou explicitamente aceitos pelo responsável.
4. Suítes completas aprovadas com novos casos de regressão, build Vite aprovado e
   conferência de preservação do domínio/planilha. Não exigir um percentual isolado
   de cobertura como substituto dos cenários de negócio.
5. Revalidar fluxos de ponta a ponta com serviços reais e fixtures isoladas:
   navegação/catálogo, sessão/cookies/CSRF/renovação/logout/abas, carrinho, checkout
   e recuperação idempotente, pedidos próprios e ADMIN/negação por perfil.
   Sem respostas comerciais simuladas nessas verificações integradas.
6. Manter frete gratuito, pagamento simulado, valores oficiais, estoque não negativo,
   histórico preservado e nenhum token persistido/exposto. Sem mudanças de contrato
   ou dados oficiais para viabilizar testes.
7. Documentação consolidada com limitações aceitas, evidências identificadas e
   procedimento local reproduzível sem confundir backend ausente com erro de catálogo.
8. Aprovação explícita do responsável para encerrar a Fase 3. Nenhum início automático
   da Fase 4, de publicação ou de funcionalidades fora do escopo.

**Registro do diagnóstico inicial: aguardava aprovação para executar as correções.**

## 9. Correções autorizadas e validação final

Executadas exclusivamente EST-001 → EST-002 → EST-003. Sem refatoração geral,
instalação de dependências, alteração de contrato, código backend de aplicação,
migração, configuração sensível ou modificação de cartStore.js/session.js.
O procedimento operacional do BUG-001 não foi alterado nem o incidente reaberto.

### EST-001 — Corrigido

Causa: ausência do diário compartilhado era tratada como criação nova mesmo quando
a instância conservava uma tentativa pendente antiga.

O controlador agora distingue confirm() de recover(). Só uma revisão explícita,
sem tentativa anterior, permite gerar UUID. A identidade vinculada em memória
conserva a chave, o corpo e o snapshot originais. Recuperação verifica se o diário
existe e corresponde àquela mesma tentativa; remoção/substituição bloqueia a ação,
sem nova chave/POST, orientando consulta ao histórico e recarga. Uma instância
antiga não adota outra tentativa nem remove o diário dela por reset. Após recarga,
restore() vincula a instância ao registro durável antes de recuperar.

Regressões: sequência exata A pendente → B recupera → B inicia nova compra →
carrinho idêntico → A tenta recuperar; diário trocado; reset/restore de instância
antiga; recuperação sem registro; nova compra legítima somente após nova revisão.

Chrome real reproduziu a sequência A/B com resposta real atrasada além do timeout.
O replay de B usou chave/corpo idênticos. A recuperação antiga de A enviou **zero
POSTs adicionais**, mantendo **um pedido e uma baixa de uma unidade** da fixture.
O carrinho idêntico destinado à compra futura permaneceu intacto.

### EST-002 — Corrigido

Causa: persistência dentro do catch podia lançar antes da atualização do estado.

O estado da rejeição agora é publicado antes da gravação e mantido em memória
mesmo se Storage falhar. A finalização defensiva não deixa sending após erro.
Uma rejeição definitiva conhecida não é reenviada por recover(); o reset explícito
reconcilia o registro com segurança antes de iniciar outra revisão. Falha anterior
ao envio mantém a revisão, sem POST ou limpeza. Falha após envio usa mensagem
própria CHECKOUT_STORAGE_AFTER_SEND, sem afirmar que nenhum envio ocorreu.

Após confirmação, a limpeza só começa depois de persistir o recibo/reivindicação.
Se essa gravação falhar, o carrinho fica intacto e a recuperação conserva a chave
e o corpo originais. Se a falha ocorrer na gravação final **depois de uma limpeza
já autorizada por confirmação e reivindicação durável**, mantém-se confirmed com
cleanup claimed e aviso de conferência; não se restaura nem se repete a remoção,
protegendo adições posteriores. A falha de Storage em si nunca dispara limpeza.

Regressões específicas cobrem: antes do envio; persistência de rejeição 409;
persistência do recibo confirmado; gravação do resultado da limpeza; leitura
indisponível durante recuperação. Nenhum cenário fica indefinidamente em sending.

Chrome real confirmou:

- Storage negado antes de enviar: zero POSTs e carrinho preservado; posterior
  confirmação explícita com armazenamento saudável funciona.
- Storage negado após resposta real 201: interface recuperável, carrinho preservado,
  replay real 200 com chave/corpo idênticos, sem pedido/baixa adicionais.
- Rejeição real 409 após mudança de disponibilidade somente do produto XT da
  fixture: erro de persistência não mantém sending, não reenvia automaticamente
  e preserva o carrinho. Nenhum pedido foi criado pela rejeição.

### EST-003 — Corrigido

Causa: INVALID_PRODUCT_ID era descartado pelo carregamento genérico e exibido como
indisponibilidade. loadProductPage trata especificamente o erro antes dessa camada;
a página apresenta “URL de produto inválida”. A validação Number.isSafeInteger foi
preservada. Não há chamada de produto para ID inválido. 404 continua “Produto não
encontrado”; falha real de conectividade continua no estado de indisponibilidade.

Regressão unitária cobre IDs válidos, inexistentes, malformados, fora de precisão,
erro de conectividade e cancelamento; renderização verifica mensagens distintas.
Chrome validou o ID 9223372036854775806 sem requisição HTTP de produto, um produto
real válido, 404 e falha de conectividade por modo offline controlado do navegador.
O FastAPI normal do projeto não foi desligado para essa verificação.

### Testes executados e cobertura efetivamente medida

| Execução | Resultado |
| --- | --- |
| Regressões específicas EST-001/002/003 | 9 aprovadas, zero falhas/skips |
| Suíte completa frontend | 190 aprovados, zero falhas/skips |
| Suíte completa backend | 378 aprovados, um aviso preexistente Starlette/TestClient/HTTPX |
| Build Vite | Aprovado, 93 módulos, JS 334,33 kB / 102,43 kB gzip |
| Chrome real + FastAPI + PostgreSQL | ESTs, checkout/recuperação/histórico, sessão e isolamento aprovados |

Os nove testes novos são três casos EST-001, cinco EST-002 e um EST-003. Os testes
existentes de retomada foram ajustados para chamar explicitamente recover(); as
asserções de renderização do produto foram ampliadas. Os 52 testes originais do
cartStore permanecem inalterados.

Cobertura V8 somente dos módulos JavaScript explicitamente medidos:

| Módulo | Linhas | Ramificações | Funções |
| --- | ---: | ---: | ---: |
| checkout/controller.js | 100% | 90% | 96,55% |
| checkout/journal.js | 100% | 87,50% | 100% |
| checkout/model.js | 98,48% | 96,55% | 100% |
| services/catalog.js | 100% | 100% | 100% |
| Total medido | 99,67% | 93,66% | 98,61% |

JSX não integra essa porcentagem; possui verificações de renderização e Chrome.
A cobertura backend não foi medida novamente; sua suíte completa foi executada.
Testes unitários usam interfaces simuladas e são distintos da integração real.

### Evidências com serviços reais e proteção contra duplicação

O novo script usa Vite localhost:5176, FastAPI localhost:8003 e PostgreSQL, com
os handlers/contratos reais e nenhuma interceptação/substituição de respostas.
Todas as escritas são de fixtures isoladas sob transação externa revertida.

As falhas necessárias são controladas e explicitadas: atraso de 12 s da resposta
real após SQL, erro temporário do Storage do Chrome, alteração de estoque apenas
do XT de teste antes do handler real, relógio de verificação da fixture e navegador
offline para testar conectividade. O relógio do Windows, prazos JWT/cookie e código
de produção não foram alterados; não se aguardaram 30 minutos de relógio de parede.

Além dos três defeitos, foram revalidados:

- Carrinho de visitante, cadastro autenticado e retorno ao checkout com endereço;
  cotação/preços oficiais, confirmação, recuperação e histórico.
- Cookie HttpOnly, CSRF ausente rejeitado com 403, ausência de JWT/refresh legíveis
  em Storage/document.cookie. Tokens de acesso continuam somente em memória.
- JWT expirado de verdade sob o relógio da fixture retorna 401; duas abas renovam
  por dois POSTs serializados, concorrência máxima um e zero erros/loops.
- Logout remove cookie e é observado pela outra aba, ocultando dados privados.
- Segundo usuário não vê pedidos do primeiro; histórico próprio vazio e carrinho
  visitante preservado na troca de identidade.
- Produto válido/404/ID inválido/rede, catálogo real e carrinho com cotação.

Contagem real: primeiro cenário terminou com um pedido e estoque XT 49 (inicial 50).
Duas novas compras explicitamente revisadas terminaram com três pedidos e estoque
47. O replay não baixou outra unidade; a rejeição 409 não criou pedido. O ajuste
temporário de estoque usado na rejeição atingiu somente o XT da fixture e foi
restaurado ao saldo esperado, antes do rollback geral.

Snapshot de todas as tabelas de domínio e SHA-256 da planilha antes/depois do
rollback foram iguais: **36 produtos, estoques, usuários e pedidos oficiais
preservados; nenhum usuário/pedido de teste permanente**. Sequências identity
podem avançar normalmente em testes com rollback, sem redefinição.

Evidências novas em tests/evidence/:

- stabilization-fixes-specific-run.txt: nove regressões específicas.
- stabilization-fixes-frontend-run.txt, stabilization-fixes-frontend-junit.xml,
  stabilization-fixes-frontend-coverage.info.
- stabilization-fixes-backend-run.txt e stabilization-fixes-backend-junit.xml.
- stabilization-fixes-build.txt.
- stabilization-fixes-browser.json: resultados por defeito, igualdade de chave/corpo,
  contagens de pedidos/estoque, renovação e isolamento, sem tokens/corpos brutos.
- stabilization-fixes-browser-isolation.json e stabilization-fixes-preservation.json.
- stabilization-fixes-est001-blocked.png, stabilization-fixes-est002-recoverable.png,
  stabilization-fixes-est002-rejected.png e stabilization-fixes-est003-invalid.png.

### Arquivos criados e modificados nesta correção

Modificados:

- frontend/src/checkout/controller.js e model.js.
- frontend/src/pages/CheckoutPage.jsx e ProductPage.jsx.
- frontend/src/services/catalog.js.
- frontend/tests/checkout.test.js, productCart.test.js e reactProductCart.test.js.
- frontend/package.json: somente scripts de validação, sem dependências.
- Este relatório, README.md, docs/README.md e tests/README.md.

Criados:

- frontend/scripts/checkStabilizationBrowser.mjs.
- tests/support/stabilization_browser_server.py.
- Evidências stabilization-fixes-* listadas acima.

Comparação com o baseline do diagnóstico confirmou a preservação de 36 arquivos
protegidos: backend/contratos/migrações, sessão, cartStore, configurações, lockfile
e planilha. Nenhuma dependência instalada, alteração de permissão ou migração.

### Reprodução, limitações e pendências restantes

Em frontend/: npm run test:stabilization:coverage, npm run build e
npm run check:stabilization:browser. Regressões específicas:
node --test --test-name-pattern="EST-00[123]" tests/checkout.test.js tests/productCart.test.js.
Backend, na raiz: backend/.venv/Scripts/python.exe -B -m pytest -q.

O browser requer Chrome instalado, PostgreSQL configurado e portas 8003/5176 livres.
Os servidores de fixture encerram ao final; não substituem a inicialização diária.
BUG-001 permanece encerrado e os processos normais localhost:8000/5173 não são
substituídos ou desligados por esse script.

Os três defeitos estão corrigidos nas verificações executadas. Permanecem as
limitações já documentadas: assets provisórios, ausência de validação HTTPS de
produção/outros navegadores, revisão autorizada de listen_addresses e aviso de
depreciação de testes. Nenhuma melhoria opcional do diagnóstico foi implementada.

Falha de Storage após envio mantém a tentativa original e bloqueia caminhos
inseguros; indisponibilidade permanente exige consultar o histórico e restaurar
o acesso ao armazenamento. Se a gravação do resultado da limpeza falhar, o aviso
manual é conservador e a remoção não se repete. O teste com transação externa
revertida não representa um ensaio de falha após commit durável de produção.

**Aguardando aprovação do responsável para o encerramento da Fase 3. Não há
declaração automática de encerramento nem início da Fase 4.**
