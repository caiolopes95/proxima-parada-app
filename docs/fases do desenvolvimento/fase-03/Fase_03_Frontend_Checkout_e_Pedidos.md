# Fase 03 — Subetapa 8.5: Checkout e Pedidos

Entrega em 16/11/2026. Implementação exclusiva da 8.5; encerramento sujeito à
aprovação. Sem novas dependências, alterações de contratos, código backend,
migrações ou configurações sensíveis. 8.6 e Fase 4 não iniciadas.

Revisados: contratos das Fases 1/2, Entrega 6, infraestrutura 8.1–8.4 e painel
`docs/protótipo/Mockup da Loja de Viagens Próxima Parada.png`. Preservados os
componentes existentes, azul-marinho/azul/branco, bordas arredondadas e sombras.

## Páginas, componentes e endpoints

- `#/checkout`: endereço único, pagamento simulado e revisão. Visitante vai ao
  login com retorno ao checkout; carrinho preservado durante autenticação.
- Endereço por serviços existentes de conta; reutiliza AddressForm/AddressFields,
  CEP obrigatório, atualização e fallback manual. Excluir endereço permanece na
  área de conta, sem oferecer ação sem handler dentro do checkout.
- PIX, boleto e cartão exclusivamente simulados, sem campos de cartão/bancários.
- `POST /api/v1/checkout/preview`: referências dos itens, address_id e pagamento.
  Valores oficiais, frete gratuito sem mínimo e nenhuma reserva de estoque.
- `POST /api/v1/orders`: corpo revisado e Idempotency-Key UUID.
- `#/confirmacao/{id}`: identificador, status Concluído, itens, valores oficiais,
  endereço e pagamento; recarga consulta o pedido existente.
- `#/pedidos`: `GET /api/v1/orders`, página na URL, 12 registros por página.
- `#/pedido/{id}`: `GET /api/v1/orders/{id}`; pedido alheio/inexistente não aparece.
- Conta inclui Meus pedidos; carrinho revalida cotação antes de abrir checkout.

Componentes novos: CheckoutPage, OrdersPage, OrderPage, PurchaseSummary,
DeliveryAddress e hook useCheckout. Carregamento, erro, vazio, recuperação e
confirmação explícitos, controles nativos, rótulos, alertas e foco visível.
Adaptação básica ao celular. Formatação decimal usa strings/BigInt do módulo
existente; nenhum cálculo comercial com ponto flutuante.

## Idempotência e resposta incerta

O controlador bloqueia envios simultâneos dentro da instância e usa Web Lock por
usuário entre abas. Consulta o diário novamente dentro do lock. Antes do primeiro
envio, persiste UUID e corpo exato em diário local separado por usuário. O diário
contém somente referências, quantidades, ID do endereço, pagamento, chave e estado
técnico. Não contém preços, JWT, senha, cookies, CPF, e-mail ou endereço textual.
Token de acesso permanece exclusivamente em memória na sessão existente 8.1/8.4;
cookies HttpOnly, CSRF, renovação e invalidação de sessão continuam preservados.

Timeout, falha de rede, 5xx ou conflito de chave não geram nova chave nem limpam
o carrinho. Após recarga/login da mesma conta, recuperação repete chave/corpo
exatos, sem nova prévia: o backend recupera o pedido mesmo se endereço ou catálogo
tiverem mudado. Erros definitivos 404/409/422, exceto conflito de chave, exigem
revisão explícita. Iniciar outra compra após confirmação/rejeição também é uma
ação explícita. Antes de um envio novo, prévia e carrinho são novamente conferidos;
mudanças de preço/endereço exigem nova conferência.

O usuário autorizou expressamente a extensão mínima cartStore.removeConfirmed.
Métodos anteriores e formato persistido preservados. Sob Web Lock existente,
remove apenas linhas confirmadas ainda idênticas ao snapshot enviado e mantém
quantidades/cores/linhas alteradas em outra aba. O diário reivindica a limpeza
antes de executá-la. Uma interrupção nessa janela pode conservar itens e exigir
conferência manual; a limpeza não é repetida em replay, protegendo adições futuras.

## Validação executada

- Frontend completo: **157 aprovados**, zero falhas, incluindo os 52 testes
  originais do cartStore, inalterados. Novos casos cobrem contratos, chave/corpo,
  timeout/recarga, concorrência entre controladores/abas, quota de armazenamento,
  identidade, mudanças durante prévia, limpeza condicional/interrompida, erros
  sanitizados e renderização dos novos componentes.
- Backend completo: **378 aprovados**, PostgreSQL real e fixtures isoladas.
  Um aviso preexistente de depreciação Starlette/TestClient/HTTPX.
- Build Vite final aprovado: **85 módulos transformados**.
- Chrome real + Vite 5174 + FastAPI 8001 + PostgreSQL, sem interceptação/mocks:
  carrinho visitante, redirecionamento/retorno após cadastro, endereço pela API,
  três pagamentos simulados confirmados, revisão/frete zero, clique duplo,
  confirmação/recarga, histórico/detalhes/voltar, celular e duas contas isoladas.
- Resposta incerta: fixture atrasa por 12 segundos a resposta do handler real,
  após sua operação SQL; cliente excede timeout real de 10 segundos. Após recarga,
  replay com chave/corpo idênticos retorna **HTTP 200** do backend. Estoque da
  fixture baixado uma única vez; quantidade alterada em outra aba preservada.
- Regressão Chrome de produto/carrinho: **10 grupos aprovados**, incluindo novo
  redirecionamento ao login. Esse script anterior também injeta falhas simuladas,
  identificadas separadamente em seu próprio relatório; não são prova real de API.

Testes unitários JavaScript usam interfaces simuladas. Integração Chrome usa
handlers/SQL reais, com conexão transacional de fixture. O atraso é injeção de
falha de transporte, sem substituir respostas/preços/regras comerciais. Não foi
realizada compra persistente no banco oficial.

Cobertura V8 dos módulos JavaScript explicitamente medidos:

| Módulo | Linhas | Ramificações | Funções |
| --- | ---: | ---: | ---: |
| cart/cartStore.js | 100% | 99,48% | 100% |
| checkout/controller.js | 100% | 88,24% | 95,83% |
| checkout/journal.js | 100% | 87,50% | 100% |
| checkout/model.js | 98,44% | 96,49% | 100% |
| services/orders.js | 100% | 100% | 100% |
| Total medido | 99,79% | 95,86% | 99,04% |

JSX tem testes de renderização/Chrome e não integra essa porcentagem. A cobertura
backend não foi medida novamente; a suíte completa foi executada.

Evidências em tests/evidence/: checkout-frontend-run.txt,
checkout-frontend-junit.xml, checkout-frontend-coverage.info,
checkout-backend-run.txt, checkout-backend-junit.xml, checkout-build.txt,
checkout-browser-result.json, checkout-browser-isolation.json,
checkout-product-cart-browser-run.txt. Screenshots: checkout-review-desktop.png,
checkout-confirmation-desktop.png, checkout-orders-desktop.png,
checkout-uncertain-desktop.png, checkout-recovered-preserved-cart.png,
checkout-orders-mobile.png e checkout-payment-mobile.png.

Snapshot completo das tabelas do domínio e hash da planilha comparados antes/depois
do rollback: **preservados**. Os 36 produtos oficiais e estoques não foram alterados;
usuários/pedidos/produto XT da fixture não permaneceram no banco.

## Arquivos criados e modificados

Criados:

- frontend/src/checkout/model.js, journal.js e controller.js.
- frontend/src/services/orders.js e frontend/src/hooks/useCheckout.js.
- frontend/src/components/PurchaseSummary.jsx.
- frontend/src/pages/CheckoutPage.jsx e OrdersPage.jsx.
- frontend/tests/checkout.test.js e reactCheckout.test.js.
- frontend/scripts/checkCheckoutBrowser.mjs.
- tests/support/checkout_browser_server.py.
- Este relatório e as evidências checkout- acima.

Modificados:

- frontend/src/App.jsx e frontend/src/routing/router.js.
- frontend/src/services/runtime.js e http.js.
- frontend/src/account/navigation.js.
- frontend/src/pages/CartPage.jsx e AccountPage.jsx.
- frontend/src/cart/cartStore.js, somente extensão autorizada.
- frontend/src/index.css e frontend/package.json, somente scripts novos.
- frontend/tests/foundation.test.js: checkout deixa de ser rota inexistente.
- frontend/scripts/checkProductCartBrowser.mjs: novo destino autenticado.
- README.md, docs/README.md e tests/README.md.

## Reprodução e limitações

Em frontend/: npm run test:checkout:coverage, npm run build e
npm run check:checkout:browser. Na raiz:
backend/.venv/Scripts/python.exe -B -m pytest -q.

Chrome instalado e PostgreSQL configurado necessários. Portas 8001/5174 livres;
serviços temporários encerram ao final. Não substituem inicialização diária em
localhost:8000/5173 documentada no README.

Sem Web Locks ou persistência segura, confirmação é bloqueada. Limpar manualmente
os dados locais perde a identificação de tentativa incerta: consultar histórico
antes de outra compra. Não existe consulta por chave; recuperação usa POST
idempotente aprovado. Prévia não congela preço/estoque; confirmação do servidor
é autoritativa, sem adicionar reserva ou price lock ao contrato.
O teste de transporte usa savepoints sob transação externa revertida; não mede
falha após commit durável em produção. Validação visual básica, sem certificação
completa de acessibilidade e sem iniciar Fase 4.

Aguardando aprovação para qualquer avanço à 8.6.
