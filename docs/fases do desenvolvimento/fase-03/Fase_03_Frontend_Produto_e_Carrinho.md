# Fase 03 — Subetapa 8.3: Produto e Carrinho

Data: 14/11/2026. 8.2 aprovada. Implementação exclusiva da 8.3; 8.4, 8.5 e Fase 4
não iniciadas. Sem publicação, novas dependências, alteração de contrato ou banco.

## Contratos revisados e limites

Referências: Fase 1 (arquitetura local e separação de QA), Fase 2 (produto, carrinho,
sessão e estoque), Entregas 3 e 5, fundação 8.1, componentes 8.2 e os painéis Produto/
Carrinho de `docs/protótipo/Mockup da Loja de Viagens Próxima Parada.png`.

Mantidos: estoque total por SKU; cor identificada pela string canônica retornada
pela API; tamanho fixo/informativo; visitante pode adicionar; persistência de
referências/quantidades sem preços; frete gratuito; servidor calcula os valores;
carrinho não reserva estoque. Sem avaliações/favoritos/promessas de parcelamento.
Azul-marinho/azul/branco, placeholders, cantos arredondados e sombras da 8.2.

`cartStore.js` não foi modificado. Seus 52 testes e o adaptador `reactCart.js`
também foram preservados. Não foi necessária aprovação para substituir/alterar store.
Não há login/cadastro, checkout, pedidos ou administração novos nesta entrega.

## Páginas, componentes e endpoints

Rotas sobre o mesmo hash router:

- `#/produto/{id}`: detalhe por URL direta, recarga e histórico do navegador.
- `#/carrinho`: interface do carrinho de visitante.
- Catálogo/Home mantidos; nomes e imagens dos cards agora abrem o detalhe.
- Cabeçalho recebe acesso ao carrinho e contagem de unidades.
- `#/integration`: destino técnico existente do botão de prosseguir, sem compra.

Produto: nome, SKU, descrição, categoria, preço oficial, imagem/placeholder, tamanho
informativo, capacidade/características quando retornadas, opções de cor e
quantidade. Cores múltiplas exigem seleção explícita; cor única vem selecionada.
Nenhum ID de variante, cor extra ou tamanho selecionável foi inventado.
Quantidade inteira positiva e soma das unidades do produto, entre todas as cores,
são confrontadas com o estoque conhecido. API revalida a proposta antes de gravar.
Esgotado permanece visível, mas o botão fica desabilitado. Há estados de carregamento,
erro com retry, 404, indisponibilidade e sucesso com acesso ao carrinho.

Carrinho: itens separados por produto/cor, atualização explícita da quantidade,
remoção, preços por unidade, subtotal por item, subtotal/frete/total oficiais e
continuar comprando. Sem cotação válida, valores antigos ficam ocultos e prosseguir
fica desabilitado. Produtos indisponíveis podem ser removidos. Remoção funciona sem
API; carrinho vazio tem retorno ao catálogo. Erro de Storage não apaga dados.

Componentes: `ProductImage`, `QuantityControl`, `CartLink`, `CartItem` e
`CartSummary`; `ProductDetails` compõe o formulário de compra da página de produto.
São reutilizados layout, breadcrumbs, indicadores de estoque e AsyncState da 8.2.
Inputs têm labels; cores usam radios rotulados; mensagens usam alert/status; ações
são acessíveis por teclado e mantêm foco visível. Responsividade básica com prioridade
desktop; colunas empilhadas em mobile.

| Endpoint | Integração |
| --- | --- |
| GET `/api/v1/products/{id}` | Produto e recuperação das informações dos itens quando a cotação inteira é rejeitada |
| POST `/api/v1/cart/quote` | Store existente: add, updateQuantity e refresh; preços, subtotais, total e disponibilidade oficiais |
| GET `/api/v1/categories`, GET `/api/v1/products` | Navegação e catálogo existentes preservados |

Não é chamado checkout-access, endpoint de criação de pedido ou autenticação para
adicionar/cotar. O botão prosseguir renova a cotação e abre `#/integration` somente
se o carrinho continuar válido e com as mesmas referências/quantidades. Se os preços
mudarem nessa renovação, mantém o usuário no carrinho para revisar antes de prosseguir.

## Estado, concorrência e valores comerciais

`createCartView` acrescenta estado de apresentação sobre o adaptador React existente.
As mutações e locks continuam exclusivamente no store original. A cotação fica
somente em memória, associada às referências/quantidades atuais. Eventos de Storage
invalidam imediatamente a cotação; a página solicita nova validação sem usar valores
de localStorage. Ações pendentes são serializadas, refresh simultâneo compartilha
trabalho e ações concorrentes diferentes são recusadas enquanto ocupado.

A operação é liberada antes de publicar o estado que pede nova cotação após remoção;
um teste específico cobre essa ordem para não associar refresh à remoção sem quote.
Uma resposta incompatível com o snapshot atual não é publicada. Descartar a interface
não cancela uma mutação já autorizada pelo usuário: o store mantém seus locks,
timeout e verificação de alterações externas; resultados de uma view descartada
não são publicados. O store não recebe uma nova API de cancelamento.

`useCartView` usa useSyncExternalStore e renova quando o estado fica desatualizado,
sem loop após falha. Consultas de detalhes/metadados usam o cliente compartilhado,
AbortSignal e proteção de respostas fora de ordem já existente na 8.2.

POST quote rejeita o carrinho inteiro com 409 quando qualquer linha é inválida.
Por isso, os detalhes de cada produto distinto são consultados separadamente para
identificar/remover os itens problemáticos. Se não houver nome oficial disponível,
a UI usa mensagem neutra e a referência local, sem inventar informação comercial.
Um erro de rede de metadados é distinguido de 404. A cotação continua sendo a
autoridade dos valores e da permissão de prosseguir.

`formatMoney` formata as strings decimais diretamente, usando BigInt somente na
parte inteira. Não multiplica preço por quantidade, soma subtotais ou converte
dinheiro em ponto flutuante. Todos os valores monetários do carrinho vêm de quote.
Detecção de mudança de preço compara strings da cotação anterior em memória e
avisa o usuário; não consulta nem persiste um preço histórico local.

Erros públicos usam mensagens conhecidas para estoque insuficiente/esgotado,
produto/cor inválidos, mudança em outra aba e falhas de lock/armazenamento. Não
reproduzem body, diagnósticos ou mensagens arbitrárias da API.

## Testes e cobertura final

**124 testes frontend aprovados**, zero falhas/skips: 107 da regressão anterior
(expectativas dos cards atualizadas) e 17 novos. Incluem contrato do detalhe/404,
cores, limites de quantidade e estoque agregado, formatação decimal de valores
grandes, consolidação de variantes, persistência sem preços, falhas sem perda de
itens, remoção offline, mudança de preços, invalidação por outra aba, concorrência,
respostas antigas, metadados, erros sanitizados e renderização SSR dos componentes.
Os 52 testes originais do cartStore continuam intactos e aprovados.

| Módulos JS medidos | Linhas | Ramificações | Funções |
| --- | --- | --- | --- |
| cart/cartView.js | 55/55 — 100% | 50/53 — 94,34% | 16/16 — 100% |
| cart/metadata.js | 11/11 — 100% | 9/9 — 100% | 3/3 — 100% |
| cart/presentation.js | 51/51 — 100% | 37/37 — 100% | 12/12 — 100% |
| Três módulos novos juntos | 117/117 — 100% | 96/99 — 96,97% | 31/31 — 100% |
| Todos os 14 módulos JS diretos | 830/830 — 100% | 620/632 — 98,10% | 180/181 — 99,45% |

V8 mede apenas os arquivos JS importados diretamente; JSX e hooks carregados via
Vite SSR não integram esses percentuais. Componentes/efeitos têm verificações SSR
e Chrome, sem alegação de cobertura numérica integral do DOM. As ramificações não
cobertas estão registradas no LCOV e incluem caminhos defensivos de descarte/erro.

**Regressão backend: 378 testes aprovados**, zero falhas/skips, em 104,31 segundos.
14 módulos: 1083/1088 linhas e 199/204 ramificações, **99% combinado**. Permanecem
as lacunas anteriores em orders/create_admin. Fixtures existentes verificaram
snapshots de domínio e hash da planilha antes/depois, com transações/cleanup restrito
da regressão já autorizada. Não houve alteração de dados oficiais, schema ou fontes backend.

**Build Vite aprovado**: 69 módulos, CSS 28,10 kB (7,16 kB gzip), JS 275,11 kB
(86,30 kB gzip). Nenhuma instalação; package-lock preservado. Persistem os avisos
conhecidos de Starlette/TestClient/HTTPX e Node TestsStream com múltiplos reporters,
sem falhas. Node 26.13.1; Python 3.12.6.

## Chrome real e evidências

Chrome 157.0.8103.51 instalado, headless/CDP, perfil temporário isolado. Vite existente
em localhost:5173 reutilizado; backend iniciado apenas para as verificações.
Sem usar o carrinho do perfil pessoal ou criar login/conta/pedido.

**10 grupos de verificações produto/carrinho passaram**, zero exceções JS não tratadas:

1. Catálogo → produto, campos oficiais, cor obrigatória, quantidade, consolidação
   da mesma cor e separação entre duas cores.
2. Carrinho com valores exatos comparados ao POST quote real e frete zero.
3. Recarga direta, voltar/avançar e persistência do visitante.
4. Atualização de quantidade e remoção de uma variante com nova cotação.
5. Sincronização entre **duas abas reais**, usando Web Locks e eventos de Storage.
6. Prosseguir com revalidação para a rota técnica, sem checkout/esvaziamento.
7. Falhas de quote: preservação dos itens, ocultação de valores obsoletos, bloqueio
   de prosseguir e recuperação por retry.
8. Remover o último item sem depender de quote e apresentar carrinho vazio.
9. Produto esgotado visível/bloqueado e URL de produto inexistente com 404.
10. Produto/carrinho em viewport mobile de 390px, sem overflow horizontal do documento.

No grupo 7, OUT_OF_STOCK, INSUFFICIENT_STOCK, PRODUCT_UNAVAILABLE e falha de rede
foram **simulados por interceptação CDP exclusivamente no browser isolado**; não
se alterou estoque/produto/banco para causar falhas. Fluxos normais e totais usam
a API real. Mudança de preço foi verificada em teste de módulo controlado, sem
alterar preços oficiais. Saldo/preço do produto real usado no fluxo foram conferidos
inalterados depois das adições/cotações.

As sete capturas foram inspecionadas; desktop 1440px e mobile emulado 390px. Não
representam dispositivo físico, Firefox/Safari ou auditoria completa de acessibilidade.
Também foram reexecutados os **11 grupos de regressão pública de Home/catálogo**
da 8.2, aprovados após os novos links e o acesso ao carrinho no cabeçalho.

Novas evidências em tests/evidence/:

- `product-cart-frontend-junit.xml`, `product-cart-frontend-coverage.info`,
  `product-cart-frontend-run.txt`.
- `product-cart-backend-junit.xml`, `product-cart-backend-coverage.xml`.
- `product-cart-build.txt`, `product-cart-browser.json`.
- `product-cart-product-desktop.png`, `product-cart-product-mobile.png`,
  `product-cart-product-sold-out.png`.
- `product-cart-cart-desktop.png`, `product-cart-cart-mobile.png`,
  `product-cart-cart-unavailable.png`, `product-cart-cart-empty.png`.

As capturas store-home/store-catalog e store-catalog-browser.json da regressão
pública também foram atualizadas. Não há instalação de navegador, Playwright ou
infraestrutura formal da Fase 4.

## Arquivos criados e modificados

Criados:

- `frontend/src/cart/cartView.js`
- `frontend/src/cart/metadata.js`
- `frontend/src/cart/presentation.js`
- `frontend/src/hooks/useCartView.js`
- `frontend/src/components/ProductImage.jsx`
- `frontend/src/components/QuantityControl.jsx`
- `frontend/src/components/CartLink.jsx`
- `frontend/src/components/CartItem.jsx`
- `frontend/src/components/CartSummary.jsx`
- `frontend/src/pages/ProductPage.jsx`
- `frontend/src/pages/CartPage.jsx`
- `frontend/tests/productCart.test.js`
- `frontend/tests/reactProductCart.test.js`
- `frontend/scripts/browserSession.mjs`
- `frontend/scripts/checkProductCartBrowser.mjs`
- Este relatório e os 14 arquivos product-cart-* acima.

Modificados:

- `frontend/src/App.jsx`: composição das páginas nas rotas existentes.
- `frontend/src/routing/router.js`: rotas de detalhe/carrinho e helpers de URL.
- `frontend/src/services/catalog.js`: leitura/validação do detalhe por ID.
- `frontend/src/services/runtime.js`: composição do estado de apresentação do carrinho.
- `frontend/src/components/ProductCard.jsx`: links de imagem/nome para detalhes.
- `frontend/src/components/StoreLayout.jsx`: acesso ao carrinho no cabeçalho.
- `frontend/src/components/Icon.jsx`: ícone de carrinho local.
- `frontend/src/index.css`: produto/carrinho responsivos e estados visuais.
- `frontend/tests/reactCatalog.test.js`: expectativa dos links e contexto do layout.
- `frontend/package.json`: scripts específicos, sem novas dependências.
- `README.md`, `docs/README.md`, `tests/README.md`.
- Evidências atualizadas da regressão pública: store-catalog-browser.json,
  store-home-desktop.png, store-home-mobile.png, store-catalog-desktop.png,
  store-catalog-mobile.png, store-catalog-empty.png, store-catalog-unavailable.png.

Sem metadados Git nesta cópia; lista registra os arquivos escritos nesta execução.
Hashes SHA-256 antes/depois, preservados:

| Arquivo | SHA-256 |
| --- | --- |
| cartStore.js | 7413feb044de618212fdb632e29d6fc4644824b568c65cc8a6d17f47af316445 |
| cartStore.test.js | 6829e4f6c5ed9e14d4659d8694474ba339d00dd07d308301f73ec93d80075ac5 |
| session.js | 27c040a7d4280a49a24246fe4e3b7e40fb29c2e0e1c60a3778742eaf23ccd838 |
| Planilha oficial | 7132cc5be832a79068368710b5f69301739447dc490be72ed06b5b479fe795c4 |

## Reprodução

Em frontend/:

```powershell
npm test
npm run test:product-cart:coverage
npm run build
```

Com API em localhost:8000 e Vite em localhost:5173:

```powershell
npm run check:product-cart:browser
npm run check:catalog:browser
```

Os scripts de browser usam o Chrome instalado no caminho Windows declarado e um
perfil temporário em tests/.tmp, verificando o caminho antes da limpeza recursiva.
Não alteram o perfil/carrinho pessoal do usuário. Capturas/relatórios são salvos
somente em tests/evidence.

Na raiz, regressão backend:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.admin --cov=app.admin_schemas --cov=scripts.create_admin --cov=app.orders --cov=app.order_schemas --cov=app.cart --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/product-cart-backend-coverage.xml --junitxml=tests/evidence/product-cart-backend-junit.xml
```

## Limitações e pendências

- Aprovação antes de iniciar 8.4. Não há login/cadastro, checkout completo, pedidos
  ou administração implementados nesta subetapa; 8.5/Fase 4 não foram iniciadas.
- Validação **autenticada** de cookies HttpOnly, CSRF, refresh/logout e concorrência
  de sessão entre abas continua obrigatória para estabilização. As duas abas
  verificadas aqui cobrem apenas o carrinho do visitante.
- Imagens/logotipo definitivos permanecem pendentes. API possui uma imagem por
  produto; não foram inventadas galerias de outras vistas ou fotos por cor.
- Cotação não reserva estoque nem garante o valor de uma compra futura.
- Em rejeição global de quote, não se calculam totais parciais: valores ficam ocultos
  até corrigir/remover itens e obter resposta válida. Metadados podem exigir um GET
  adicional por produto distinto.
- Falha/corrupção de Storage preserva os dados, sem descarte automático nem fallback
  volátil. Recuperação manual explícita continua necessária nesses casos.
- Web Locks continua obrigatório para mutações seguras, conforme o store original.
