# Fase 03 — Entrega 5: carrinho de compras

Data: 13/11/2026. Entrega 4 aprovada e encerrada pelo responsável.
**Estado: backend e módulo localStorage implementados e validados, aguardando
aprovação final. Entrega 6 não iniciada. Nenhuma tela ou estilo foi alterado.**

## Revisão dos requisitos e limite de autorização

Revisados ../fase-02/Fase_02_Planejamento_Funcional.md, seções 4.3, 4.4,
4.6, 4.7 e regras transversais, e Fase_03_Decisoes_Tecnicas.md.

Regras mantidas: visitante pode manipular carrinho, persistência em localStorage,
preservação após login, estoque único por SKU, tamanho fixo no produto e seleção
de cor; frete gratuito, sem reserva de estoque e nova validação na futura confirmação.

A primeira etapa preservou todo o frontend por restrição do responsável. Após
autorização explícita adicional, foi implementado exclusivamente o módulo de
persistência e seus testes. Não há tela ou botão de carrinho implementado; App.jsx,
main.jsx, index.css e index.html permaneceram byte a byte iguais.

## Arquitetura implementada

- Não existe tabela, sessão ou identificador de carrinho no servidor.
- Cliente envia o estado completo proposto, com product_id, color e quantity.
- API consulta somente o PostgreSQL local proxima_parada com proxima_parada_app,
  usando a dependência existente de transação REPEATABLE READ READ ONLY.
- Servidor normaliza cores, consolida duplicatas, valida disponibilidade/estoque
  e calcula valores Decimal a partir dos preços oficiais, sem aceitar preços do cliente.
- Nenhuma escrita no banco, reserva, migração, alteração de permissões ou de produtos.
- Cotação não significa compra ou garantia de disponibilidade futura.

As ações adicionar/remover/alterar quantidade são representadas pelo novo array
completo enviado à cotação, sem endpoints CRUD para um recurso inexistente no banco.
Itens removidos simplesmente não aparecem no array seguinte; carrinho vazio é válido.

## Endpoints

### POST /api/v1/cart/quote — público

Não exige login, cookie ou CSRF, pois não usa autoridade de cookie e não altera
estado do servidor. Recebe até 100 linhas por requisição:

```json
{"items": [{"product_id": 1, "color": "Preto", "quantity": 2}]}
```

Resposta do catálogo atual:

```json
{
  "items": [{
    "product_id": 1, "sku": "ML-001", "name": "Mala Compacta Mini",
    "color": "Preto", "size": "Mini", "quantity": 2, "stock": 12,
    "unit_price": "199.90", "line_total": "399.80",
    "image_url": "/static/product-placeholder.svg"
  }],
  "currency": "BRL", "subtotal": "399.80", "shipping_total": "0.00",
  "total": "399.80", "can_proceed": true, "stock_reserved": false
}
```

IDs do exemplo correspondem ao ambiente local; clientes devem usar os IDs públicos
obtidos no catálogo. Preços e totais são strings com duas casas. Size vem do banco,
não do navegador; sua preservação ocorre pela identidade do produto.

Regras de validação:

- product_id inteiro estrito positivo até BIGINT; quantity inteiro estrito de 1
  a 2147483647. Booleanos, strings numéricas e frações são recusados.
- Produto inexistente/inativo não pode compor cotação válida. Estoque zero impede
  adição, mas não remove o produto do catálogo público.
- Cor é validada contra as opções oficiais, ignorando caixa e retornando a grafia
  canônica. Sem cor, só há inferência se existir exatamente uma opção.
- Duplicatas de produto/cor são consolidadas. A soma de todas as cores do mesmo
  SKU deve caber no estoque total, impedindo contornar o limite com múltiplas linhas.
- Price, stock, total, size, user_id e demais campos não previstos são rejeitados
  com 422 em vez de serem usados como autoridade.
- Valores calculados com Decimal, sem floats; subtotal soma linhas, frete é zero,
  total igual ao subtotal. Carrinho vazio retorna 0.00 e can_proceed=false.

Erros seguem o envelope comum: 422 para estrutura/parâmetros; 409 para
PRODUCT_UNAVAILABLE, OUT_OF_STOCK, COLOR_REQUIRED, INVALID_COLOR ou INSUFFICIENT_STOCK.
O erro não altera o carrinho local nem qualquer registro de banco. Falhas do banco
usam 503 pelo handler existente, sem expor credenciais ou SQL.

### POST /api/v1/cart/checkout-access — pré-validação autenticada

Mesmo body de quote; exige Authorization: Bearer com JWT e sessão válidos.
Sem autenticação retorna 401; carrinho vazio retorna 409 EMPTY_CART. Caso válido,
retorna a mesma cotação oficial, sem duplicar ou transferir itens.

É apenas uma barreira de autenticação/validação para o futuro botão de prosseguir:
**não implementa checkout**, não seleciona endereço/pagamento, não cria pedidos,
não baixa estoque e não retorna confirmação de compra. can_proceed na cotação
pública significa apenas carrinho válido, não dispensa essa autenticação.
Continuar comprando usa os endpoints públicos existentes de catálogo.

## Persistência local implementada

Módulo: frontend/src/cart/cartStore.js. Chave exclusiva proxima-parada.cart.v1.
O formato versionado preserva as referências SKU e tamanho solicitadas na
autorização adicional, sem alterar o contrato HTTP existente:

```json
{"version": 1, "items": [{"product_id": 1, "sku": "ML-001", "color": "Preto", "size": "Mini", "quantity": 2}]}
```

Somente referências e quantidade persistem. SKU/tamanho não são autoridade:
adições são conferidas contra a resposta da cotação; tamanho continua fixo por
produto, sem introdução de variações no modelo. O formato anterior com somente
ID/cor/quantidade continua aceito e é enriquecido no refresh. Preços, saldo, totais,
dados pessoais, JWT e refresh token não são aceitos na estrutura local.

Comportamentos implementados:

- JSON/versão/campos/limites validados; corrupção é informada sem apagar o conteúdo.
  clear é a ação explícita de descarte/recuperação. Nenhum backup de dados inválidos
  é copiado para outra chave. Quota e armazenamento bloqueado geram erros tipados.
- add e updateQuantity cotam o candidato antes de gravar; erro de API/rede/timeout
  preserva o estado anterior. O payload HTTP continua apenas ID/cor/quantidade.
- remove funciona offline e clear só afeta a chave do projeto. Ambos retornam
  quote=null: nenhum total antigo deve ser reutilizado; refresh obtém nova cotação.
- Duplicatas produto/cor são consolidadas, ignorando caixa; SKU/tamanho divergentes
  em uma seleção são recusados. Referências antigas podem ser atualizadas pelo servidor.
- Login/logout não são acoplados ao módulo. Recriar a instância usa a mesma chave,
  sem mesclar/somar cópias. Na futura integração, chamar refresh depois do login.
- Gravações usam Web Locks e releitura do storage sob lock. Sem essa API, leitura
  funciona, mas mutações falham explicitamente. Não há fallback de atomicidade fictícia.
- Uma alteração externa observada durante a cotação gera CART_CHANGED e não é
  sobrescrita. Todos os escritores devem usar o mesmo protocolo de lock; não há
  promessa de atomicidade com scripts externos que ignorem o módulo.
- subscribe acompanha eventos storage da chave/área correta e emite cópias; há
  unsubscribe/dispose. Não lê ou altera outras chaves da origem.
- Fetch usa apenas /api/v1/cart/quote na API local configurada, credentials=omit,
  sem headers de autenticação. Não persiste a resposta financeira. Timeout padrão
  de 10 segundos, configurável até 30; requisições falhas não apagam itens.

API de integração, sem componente visual:

```javascript
import { createCartStore, CartStoreError } from './cart/cartStore.js';
const cart = createCartStore({ apiBaseUrl: 'http://localhost:8000' });
const result = await cart.add({ product_id: 1, sku: 'ML-001', color: 'Preto', size: 'Mini', quantity: 1 });
// result.cart contém referências; result.quote contém preços oficiais transitórios.
await cart.updateQuantity({ product_id: 1, color: 'Preto' }, 2);
await cart.remove({ product_id: 1, color: 'Preto' });
const saved = cart.getCart();
// Após autenticar, usar a mesma instância/chave: await cart.refresh().
```

Chamadas devem tratar CartStoreError por code; erros HTTP de cotação incluem status
e reason seguro. Não usar o texto de exceção bruta como log. IDs precisam ser inteiros
seguros em JavaScript; o catálogo atual está nesse intervalo. Limites de storage:
100 linhas e 64 KiB. Não há conexão com auth, navegação ou checkout implementada no
frontend. Tela futura deverá encaminhar 401 da pré-validação ao login, recotar o mesmo
snapshot e manter a chave; não limpar carrinho por login/logout.

O isolamento por origem é o do localStorage e do Web Locks nativos do navegador.
O módulo não tenta acessar storage de outro host/protocolo/porta. Origens diferentes,
inclusive localhost e 127.0.0.1, não compartilham carrinho. Dados locais são não
confiáveis: toda disponibilidade e cálculo financeiro continuam no backend.

## Testes e evidências do backend

Regressão: 250 testes passaram, zero falhas/erros/skips, em 52,20 segundos.
São 26 testes de carrinho e 224 de regressão das Entregas 3 e 4.

Cobertura: 100% das linhas e ramificações de app.cart (90 statements/22 branches)
e dos nove módulos API medidos no conjunto (671 statements/130 branches).
Essa cobertura se refere ao backend; a medição do módulo local está abaixo.

Casos incluem visitante, adicionar/alterar/remover por snapshot, vazio, totais
decimais, cores/tamanho, duplicatas, saldo agregado entre cores, limites exatos,
excesso de estoque, indisponíveis, inativo simulado em memória, parâmetros
forjados, autenticação da pré-validação e preservação da cotação após login.

Concorrência: quatro requisições simultâneas reais ao backend para a última unidade
de CT-003 retornaram cotação válida e saldo 1, sem reserva. Isso é esperado: carrinhos
concorrentes não compram nem reservam. A disputa transacional por confirmação de
pedido pertence à Entrega 6, não foi implementada ou alegada como validada aqui.

Fixtures mantêm snapshots das nove tabelas e SHA-256 da planilha antes/depois.
Contas de teste usam transações externas revertidas. Nenhum produto foi alterado
para simular cenários. O aviso conhecido de depreciação TestClient/HTTPX permanece.

Evidências: tests/evidence/cart-regression-junit.xml e cart-coverage.xml.
Execução reproduzível na raiz:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.cart --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/cart-coverage.xml --junitxml=tests/evidence/cart-regression-junit.xml
```

## Testes do módulo local e preservação visual

Executor nativo node:test, sem bibliotecas ou dependências novas. As interfaces de
Storage, Web Locks, eventos e Fetch são injetadas nos testes; não houve execução
de browser E2E ou integração visual. Testes cobrem persistência/recriação da instância,
metadados, duplicatas, alteração/remoção/clear, corrupção e versão futura, formato
anterior, limites, adulteração de preço/token, erros de API/rede/quota, isolamento de
áreas, atualização concorrente entre instâncias e eventos/unsubscribe.

Comando simples: npm test em frontend/. Evidências de testes e cobertura:
tests/evidence/cart-storage-junit.xml e cart-storage-coverage.info (LCOV).
Resultado final do módulo: **52 testes passaram**, zero falhas, erros ou skips.
Cobertura LCOV: **266/266 linhas (100%), 46/46 funções (100%) e 182/187
ramificações (97,33%)**. Com os 250 testes de backend, são 302 testes aprovados.
O build Vite existente passou, sem mudanças em componentes, estilos ou dependências.
Os hashes SHA-256 dos quatro arquivos visuais foram comparados antes/depois.

Reprodução da geração de evidências em frontend/:

```powershell
node --test --experimental-test-coverage --test-coverage-include=src/cart/cartStore.js --test-reporter=junit --test-reporter-destination=../tests/evidence/cart-storage-junit.xml --test-reporter=lcov --test-reporter-destination=../tests/evidence/cart-storage-coverage.info tests/cartStore.test.js
```

## Alterações e pendências

Criados app/cart.py, tests/api/test_cart.py, este relatório e evidências.
Atualizados main.py (router/versão), proteção de diagnósticos dos testes, README,
documentação técnica e contrato OpenAPI exportado na etapa de backend.
Na conclusão autorizada: criados frontend/src/cart/cartStore.js e
frontend/tests/cartStore.test.js; alterado somente o script test em frontend/package.json,
além de documentação e evidências. Package-lock, contratos HTTP, backend e arquivos
visuais não foram alterados nesta conclusão. Nenhuma dependência instalada,
migração executada ou permissão alterada.

Backend e persistência prontos para aprovação. Integração visual e browser E2E
permanecem fora do escopo autorizado; o módulo não está ligado às telas.
Browsers precisam de Web Locks em contexto seguro (localhost ou HTTPS).
O aviso de depreciação TestClient/HTTPX do backend segue como pendência anterior.
Não foram feitos checkout, pagamento, pedidos ou alterações de dados de negócio;
as regressões de contas usam o rollback já documentado (sequências identity podem
avançar, sem redefinição ou criação de contas persistentes). Entrega 6 não iniciada.

Referências: [localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage),
[Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API),
[executor de testes Node](https://nodejs.org/api/test.html).
