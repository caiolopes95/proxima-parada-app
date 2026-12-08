# Fase 03 — Subetapa 8.2: Loja e Catálogo

Data: 14/11/2026. Implementação restrita à autorização de 8.2. A 8.1 foi aprovada.
8.3 e Fase 4 de QA não iniciadas. Execução local; sem publicação, novas dependências
ou alterações no backend, banco, contratos, planilha e produtos oficiais.

## Referência visual e telas

Referência: `docs/protótipo/Mockup da Loja de Viagens Próxima Parada.png`, painéis
Home e Catálogo. Azul-marinho/azul vivo, branco/cinza-claro, cantos arredondados e
sombras discretas. Logotipo textual provisório; tipografia usa fontes locais.
Banner com ilustração provisória em CSS; produtos usam o placeholder do backend
e fallback SVG local. Categorias usam ícones genéricos provisórios.

Home: cabeçalho, busca, navegação pelas cinco categorias retornadas, banner
principal, benefícios sem promessas comerciais indevidas, categorias, banner
secundário discreto, quatro produtos aleatórios e rodapé fictício. Frete gratuito
sem valor mínimo; sem avaliações, favoritos, marcas, promoções ou parcelamentos.
Amostra aleatória é criada no carregamento bem-sucedido, não durante renderização;
permanece estável na visualização. Uma nova visita à Home pode gerar outra amostra.

Catálogo reutilizável para todas as categorias: busca por submissão sem autocomplete,
preço mínimo/máximo, tamanho único, ordenação nome A–Z/Z–A e preço crescente/
decrescente, 12 produtos por página. Preços em BRL, nomes, categorias, tamanhos e
estoques vêm exclusivamente da API. Esgotados continuam visíveis, com imagem
atenuada e texto vermelho. Estoque de 1 a 3 exibe “Últimas unidades!”.
Cards do catálogo não abrem detalhes nesta subetapa; os destaques da Home abrem
uma consulta de catálogo correspondente. Não há telas de conta/carrinho/checkout/admin.

## Componentes e integração

- `StoreLayout`: cabeçalho, logotipo, menu dinâmico, link para conteúdo e rodapé.
- `SearchForm`: busca submetida com Enter/botão, limite de 200 caracteres.
- `CategoryTiles`: atalhos com os IDs retornados, sem IDs comerciais fixos.
- `ProductCard` / `ProductGrid`: apresentação dos dados e feedback de estoque.
- `CatalogFilters`: categoria, intervalo de preço, tamanho, limpar/aplicar filtros.
- `Pagination`: página atual, anterior/próxima e janela de páginas.
- `AsyncState`: carregamento/indisponibilidade e tentativa explícita.
- `Icon`: SVGs locais, sem dependência ou download de fontes.

Endpoints públicos integrados:

| Endpoint | Uso |
| --- | --- |
| GET `/api/v1/categories` | Navegação, categorias da Home e seletor do catálogo |
| GET `/api/v1/products` | Busca, filtros, quatro ordenações e paginação de 12 |
| GET `/api/v1/products?page_size=100&page=...` | Conjunto completo para sorteio e opções de tamanho; categoria quando aplicável |

Todas as páginas de atributos são percorridas até o `total` retornado; não há
suposição de que o catálogo terá sempre 36 produtos ou caberá em uma página.
Tamanhos são derivados do conjunto completo da categoria, sem busca/preço/tamanho
aplicados. Não dependem dos 12 itens visíveis. Teste com 205 produtos simulados
verifica tamanhos exclusivos das páginas 2 e 3. A API existente atende à necessidade;
nenhuma alteração de backend foi necessária.

Mudança de total, IDs duplicados ou sequência incompleta durante a coleta causa
falha explícita e permite repetir. Não há snapshot atômico entre requisições
paginadas; alterações concorrentes que preservem total/IDs podem ocorrer entre
leituras. Essa limitação não motivou novo endpoint ou mudança de contrato.

## Navegação, requisições e preservação da 8.1

O roteador por fragmento existente foi estendido, sem um segundo roteador:

- `#/`: Home.
- `#/catalogo?...`: listagem compartilhável com q/category_id/price_min/price_max/
  size/sort/page. Exemplo: `#/catalogo?category_id=1&sort=price_asc&page=2`.
- `#/foundation` e `#/integration`: estruturas técnicas preservadas.
- Rotas desconhecidas e links com filtros inválidos têm mensagem/retorno.

O snapshot do hash é uma string estável assinada por `useSyncExternalStore`.
A URL é a fonte dos filtros aplicados; React guarda apenas rascunhos de formulário,
mensagens de validação e estado de carregamento. Alterar busca/filtro/ordenação
retorna à página 1. Paginação preserva os demais parâmetros. Voltar/avançar e
recarregar recuperam a seleção. Validação rejeita parâmetros repetidos/desconhecidos,
página inválida, categoria fora de BIGINT, preço negativo/invertido ou com mais
de duas casas e ordenação não suportada. Comparação de limites usa centavos BigInt.

O cliente HTTP da 8.1 ganhou `query` separado do caminho, com allowlist de parâmetros
somente para GET products. Usa URLSearchParams, sem concatenar dados no caminho,
sem liberar URLs externas, headers arbitrários, redirects ou credenciais em query.
Cookies/CSRF/Bearer/cancelamento e sanitização existentes permanecem preservados.
As consultas públicas não enviam Bearer nem cookies.

`createResource` aborta a consulta anterior e verifica uma geração antes de publicar
sucesso/erro. Mesmo um transporte que ignore aborto não sobrescreve uma consulta
nova. `useResource` esconde resultados de chaves antigas durante a troca de URL e
cancela no desmonte, inclusive no ciclo de efeitos do StrictMode.

`cartStore.js`, seus 52 testes originais e `session.js` não foram alterados; hashes
antes/depois conferidos. Integração de autenticação continua a da 8.1.

## Testes e cobertura

Resultado final: **107 testes frontend aprovados**, zero falhas/skips, incluindo
os 77 anteriores (expectativas de navegação atualizadas) e 30 novos testes.
Novos testes cobrem queries, contratos, codificação, ordenação/paginação, opções
de tamanho completas, mudanças entre páginas de coleta, sorteio sem mutação,
respostas fora de ordem, aborto/desmonte/retry, disponibilidade e renderização SSR.
Os testes SSR desativam o WebSocket próprio para evitar conflito de porta.

Cobertura V8 dos módulos JS importados diretamente:

| Módulo novo em 8.2 | Linhas | Ramificações | Funções |
| --- | --- | --- | --- |
| catalog/presentation.js | 100% | 100% | 100% |
| catalog/query.js | 100% | 98,18% | 100% |
| services/catalog.js | 100% | 100% | 100% |
| services/resource.js | 100% | 100% | 100% |
| Quatro módulos novos juntos | 167/167 — 100% | 133/134 — 99,25% | 41/41 — 100% |
| Onze módulos JS medidos, incluindo 8.1 | 697/697 — 100% | 501/510 — 98,24% | 145/146 — 99,32% |

JSX e hooks carregados pelo Vite SSR não entram nesses percentuais. Seus caminhos
foram exercitados por SSR e verificações no Chrome, sem alegar cobertura numérica
de todo o frontend/DOM. A ramificação não medida de query é o fallback defensivo
para erro inesperado ao interpretar o link. LCOV registra as demais lacunas da 8.1.

**Regressão backend: 378 testes aprovados**, zero falhas/skips, em 107,84 segundos.
14 módulos medidos: 1083/1088 linhas e 199/204 ramificações, 99% combinado.
Lacunas anteriores em orders/create_admin preservadas. Os fixtures existentes
validaram snapshots completos das tabelas e SHA-256 da planilha antes/depois;
usam as transações/fixtures/cleanup restrito já autorizados na regressão existente.
Não houve alteração de schema, catálogo ou fontes backend.

**Build Vite aprovado**: 58 módulos; CSS 22,07 kB (5,99 kB gzip); JS 258,45 kB
(81,59 kB gzip). Nenhuma dependência instalada; package-lock preservado.
Avisos: depreciação Starlette/TestClient/HTTPX anterior e MaxListenersExceededWarning
do TestsStream do Node com três reporters, sem falhas. Saída final preservada.

## Verificação em navegador real

Google Chrome instalado, headless, controlado pelo protocolo CDP nativo sem
instalar bibliotecas. Perfil temporário isolado, sem login ou credenciais reais.
Backend local existente iniciado apenas para a verificação; Vite já estava
servindo este projeto em localhost:5173 e foi reutilizado sem encerrar seu processo.

**11 grupos de verificações passaram**, sem exceções JS não tratadas:

1. Home desktop: cinco categorias, quatro destaques estáveis e busca sem autocomplete.
2. Catálogos das cinco categorias com IDs da API e tamanhos completos.
3. As quatro ordenações acionadas pelo seletor e comparadas ao backend.
4. Paginação de 12 itens com próxima, recarga, voltar e avançar.
5. Busca por submissão, reset de página e estado sem resultados.
6. Combinação categoria/preço/tamanho e validação de preço invertido.
7. Todas as páginas do catálogo: nomes/ordem/preços comparados à API, esgotados e
   últimas unidades presentes; seletor contém todos os tamanhos do catálogo.
8. Página além do fim e link compartilhado inválido.
9. Indisponibilidade, carregamento e recuperação por retry com rede emulada no browser.
10. Falha das imagens do backend com fallback local, sem loop.
11. Home e catálogo em viewport mobile de 390px, sem overflow horizontal do documento.

Capturas desktop em 1440px e mobile em 390px foram abertas e inspecionadas.
Mobile significa viewport emulado no Chrome desktop; não é dispositivo físico.
Não foram verificados Firefox/Safari, leitor de tela ou conformidade integral de
acessibilidade. Há labels, foco visível, link de salto e indicadores textuais.

**Permanece obrigatória para estabilização a validação autenticada em navegador
real de cookies, CSRF, refresh/logout e múltiplas abas.** A navegação pública aqui
validada não encerra essa pendência. Não foram criadas contas para esta verificação.

## Evidências e reprodução

Em `tests/evidence/`:

- `store-catalog-frontend-junit.xml`, `store-catalog-frontend-coverage.info` e
  `store-catalog-frontend-run.txt`.
- `store-catalog-backend-junit.xml` e `store-catalog-backend-coverage.xml`.
- `store-catalog-build.txt` e `store-catalog-browser.json`.
- `store-home-desktop.png`, `store-home-mobile.png`.
- `store-catalog-desktop.png`, `store-catalog-mobile.png`.
- `store-catalog-empty.png`, `store-catalog-unavailable.png`.

Frontend, dentro de frontend/:

```powershell
npm test
npm run test:catalog:coverage
npm run build
```

Browser, com Vite em localhost:5173 e backend em localhost:8000:

```powershell
npm run check:catalog:browser
```

O script requer o Chrome instalado no caminho Windows declarado. Cria apenas
perfil isolado em tests/.tmp, verifica o caminho antes de limpar esse perfil e
salva as evidências citadas. Não instala navegador ou ferramentas de QA formal.

Backend, na raiz:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.admin --cov=app.admin_schemas --cov=scripts.create_admin --cov=app.orders --cov=app.order_schemas --cov=app.cart --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/store-catalog-backend-coverage.xml --junitxml=tests/evidence/store-catalog-backend-junit.xml
```

## Arquivos criados e modificados

Criados:

- `frontend/src/catalog/query.js`
- `frontend/src/catalog/presentation.js`
- `frontend/src/services/catalog.js`
- `frontend/src/services/resource.js`
- `frontend/src/hooks/useResource.js`
- `frontend/src/components/Icon.jsx`
- `frontend/src/components/AsyncState.jsx`
- `frontend/src/components/SearchForm.jsx`
- `frontend/src/components/StoreLayout.jsx`
- `frontend/src/components/ProductCard.jsx`
- `frontend/src/components/ProductGrid.jsx`
- `frontend/src/components/CategoryTiles.jsx`
- `frontend/src/components/CatalogFilters.jsx`
- `frontend/src/components/Pagination.jsx`
- `frontend/src/pages/HomePage.jsx`
- `frontend/src/pages/CatalogPage.jsx`
- `frontend/public/product-placeholder.svg`
- `frontend/tests/catalog.test.js`
- `frontend/tests/reactCatalog.test.js`
- `frontend/scripts/checkCatalogBrowser.mjs`
- Este relatório e os 13 arquivos de evidência acima.

Modificados:

- `frontend/src/App.jsx`: composição de Home/catálogo e rotas técnicas preservadas.
- `frontend/src/index.css`: identidade visual e responsividade.
- `frontend/src/components/TechnicalNavigation.jsx`: link da fundação mantido na rota técnica.
- `frontend/src/routing/router.js`: rotas públicas, snapshot do hash e navegação.
- `frontend/src/services/http.js`: parâmetros públicos controlados para GET products.
- `frontend/src/services/runtime.js`: composição do serviço público de catálogo.
- `frontend/package.json`: scripts específicos de cobertura/browser, sem dependências.
- `frontend/tests/foundation.test.js`: expectativas do roteador atualizado.
- `frontend/tests/reactFoundation.test.js`: regressão do shell atualizado e isolamento SSR.
- `README.md`, `docs/README.md`, `tests/README.md`: estado, comandos e índice.

Sem metadados Git nesta cópia; lista registra os arquivos escritos nesta execução.
SHA-256 preservados:

| Arquivo | SHA-256 |
| --- | --- |
| cartStore.js | 7413feb044de618212fdb632e29d6fc4644824b568c65cc8a6d17f47af316445 |
| cartStore.test.js | 6829e4f6c5ed9e14d4659d8694474ba339d00dd07d308301f73ec93d80075ac5 |
| session.js | 27c040a7d4280a49a24246fe4e3b7e40fb29c2e0e1c60a3778742eaf23ccd838 |
| Planilha oficial | 7132cc5be832a79068368710b5f69301739447dc490be72ed06b5b479fe795c4 |

## Pendências e limites

- Aprovação antes de iniciar 8.3; Fase 4 permanece não iniciada.
- Imagens definitivas, logotipo final e eventual fonte específica não foram fornecidos.
- Validação autenticada em browser/múltiplas abas continua obrigatória.
- Detalhes de produto, carrinho visual, login, checkout e administração continuam
  fora desta subetapa, sem links para telas inexistentes no catálogo.
- Opções completas de tamanho exigem leituras adicionais de até 100 produtos por
  página. Adequado ao catálogo atual; sem cache persistente ou endpoint de facetas novo.
