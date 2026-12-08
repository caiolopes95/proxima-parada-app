# Fase 03 — Entrega 6: Checkout e Pedidos

Data: 13/11/2026. Implementação backend autorizada. Entrega 7 não iniciada.

## Contratos implementados

Todas as rotas exigem Authorization: Bearer com sessão válida. Cookies de refresh
sozinhos não autenticam checkout ou pedidos; a proteção CSRF das rotas de sessão
permanece a da Entrega 4. Respostas de checkout/pedidos usam Cache-Control: no-store.

| Método e rota | Comportamento |
| --- | --- |
| POST /api/v1/checkout/preview | Valida endereço, itens e método; revisa valores sem reservar ou reduzir estoque. |
| POST /api/v1/orders | Confirma compra simulada; exige um único header Idempotency-Key UUID; 201 na criação, 200 no replay equivalente. |
| GET /api/v1/orders | Histórico próprio, page >= 1 e page_size de 1 a 100 (padrão 20), recentes primeiro. |
| GET /api/v1/orders/{id} | Confirmação e snapshots próprios; pedido inexistente/alheio retorna 404. |

Body de revisão/confirmação (IDs ilustrativos, substitua por produtos reais):

```json
{
  "items": [{"product_id": 1, "color": "Preto", "quantity": 1}],
  "address": {
    "postal_code": "01001000", "street": "Praça da Sé", "number": "10",
    "neighborhood": "Sé", "city": "São Paulo", "state": "SP", "complement": null
  },
  "payment_method": "PIX"
}
```

Alternativamente envie address_id de endereço próprio no lugar de address.
Os dois campos são mutuamente exclusivos. CEP continua obrigatório; não é
necessário consultar ViaCEP para usar um endereço preenchido manualmente.
Itens aceitam somente product_id, color e quantity; tamanho fixo é lido do produto.
Preços, estoque, user_id, status e dados de cartão enviados no body são rejeitados.

Exemplo parcial de confirmação:

```json
{
  "id": 123,
  "status": "Concluído",
  "payment_method": "PIX",
  "payment_simulated": true,
  "currency": "BRL",
  "subtotal": "19.90",
  "shipping_total": "0.00",
  "total": "19.90"
}
```

A resposta completa contém buyer, address, items e created_at. Cada item contém
product_id, SKU/nome/cor/tamanho históricos, unit_price, quantity e line_total.
Valores monetários são strings com duas casas, calculados com Decimal; Location
indica o detalhe do pedido. O OpenAPI completo atualizado está em
openapi_catalogo.json (16 paths e 21 operações), também disponível em /docs e
/openapi.json no ambiente de desenvolvimento. Para testar uma confirmação no
Swagger use uma chave UUID nova; retries devem conservar chave e conteúdo.

## Regras e consistência

- Frete zero. PIX, BOLETO e CREDIT_CARD são somente opções simuladas com confirmação
  imediata, sem gateway, cobrança ou armazenamento de dados sensíveis de cartão.
- Única transição persistida: ausência de pedido → Concluído após commit. Falhas
  deixam o estado anterior; replay não cria transição. Sem cancelamento/estorno
  ou edição de status, conforme contrato aprovado.
- Banco exclusivo localhost:5432/proxima_parada. Todas as operações HTTP usam
  proxima_parada_app, validando identidade e ausência de CREATE/TEMP/DDL.
- Confirmação usa uma transação READ COMMITTED; locks de produtos são adquiridos
  em ordem de ID, seguidos de locks das cores. Valores e disponibilidade são
  recalculados após os locks. Quantidades das cores compartilham o estoque do SKU.
- UPDATE condicional exige stock >= quantidade e produto ativo; somente stock
  e updated_at do produto são atualizados. Pedido, itens e baixa pertencem à mesma
  transação. Qualquer erro reverte a operação; commit precede a resposta de sucesso.
- Limites locais de lock (5 s) e statement (10 s) evitam esperas indefinidas;
  timeout, deadlock e falha de serialização retornam 503 ORDER_RETRYABLE, sem
  resultado parcial. Repita com a mesma chave/conteúdo, inclusive se a resposta
  original foi perdida. Nenhuma configuração global foi modificada.
- Snapshots de comprador/endereço/itens preservam o histórico sem depender de
  endereço editado/excluído ou dados comerciais atuais. Listagem/detalhe sempre
  filtram pelo usuário autenticado; outro comprador recebe 404.

## Idempotência

UNIQUE(user_id, idempotency_key), já existente no PostgreSQL, permanece a defesa
final. Advisory lock transacional derivado do par usuário/UUID serializa pedidos
simultâneos da mesma chave. Colisões do hash apenas serializam pares distintos;
a consulta e a restrição usam sempre os valores completos.

Fingerprint SHA-256 versionado inclui método, endereço e itens canonicalizados:
cores normalizadas sem distinção de caixa, Unicode NFC, duplicatas consolidadas,
ordem estável e complemento vazio convertido em null. Não inclui preços/estoque
mutáveis. Para address_id registra a referência selecionada; reenvio da mesma
referência retorna o snapshot original mesmo após edição/exclusão do endereço.
Uma alteração intencional exige chave nova.

O pedido existente é consultado antes da validação do catálogo/endereço atuais:
mesmo fingerprint devolve o pedido original (200), sem desconto adicional; conteúdo
divergente retorna 409 IDEMPOTENCY_KEY_REUSED. O tratamento da violação da restrição
única reverte um savepoint que engloba toda a baixa e os inserts antes de buscar
o pedido vencedor. Outras violações não são interpretadas como replay.

## Validações e evidências

Evidências finais: tests/evidence/orders-regression-junit.xml e orders-coverage.xml;
regressão do módulo localStorage em cart-storage-junit.xml e cart-storage-coverage.info.
Execução final: **291 testes Python aprovados** (250 de regressão e 41 de pedidos),
sem falhas, em 77,57 s; **52 testes JavaScript aprovados**, sem falhas.
Cobertura combinada de linhas/ramificações dos 11 módulos medidos: **99%**;
orders.py: **96%**, order_schemas.py: **100%**, demais nove módulos: **100%**.
O relatório indica três linhas e três caminhos defensivos ainda não exercitados
em orders.py: propagação de DBAPIError não transitório, UPDATE sem linha após
validação bloqueada e consulta sem resultado após violação da chave única.
Isso não equivale a cobertura integral do repositório ou prova formal de concorrência.
No módulo localStorage: 100% linhas/funções e 97,33% ramificações, sem alterações.

Casos exercitados: três pagamentos, Decimal, endereço manual/selecionado, ausência
de reserva na revisão, dados extras/inválidos, CEP, quantidade/estoque, cores,
tamanho cadastrado inválido, teto monetário, isolamento/paginação, replay após
mudança do catálogo/endereço, fingerprint equivalente/divergente, UUID/header,
restrição única efetiva e falha injetada após a baixa, com rollback de tudo.

Concorrência usa PostgreSQL real com conexões independentes: quatro requisições
com a mesma chave criam um único pedido; quatro chaves disputando uma unidade
produzem uma venda; mesma chave em usuários diferentes é independente; produtos
enviados em ordem inversa são bloqueados em ordem estável; timeout real de lock
não consome estoque e permite repetir a chave com sucesso.

Testes comuns usam transação externa com rollback e savepoints. Testes concorrentes
precisam de commits de fixtures próprias para visibilidade entre conexões: somente
SKUs XT exclusivos e usuários com identificadores aleatórios são criados. Cleanup
pelo owner valida destino e identidade dos produtos e elimina exclusivamente os
IDs das fixtures. Requisições continuam usando app. Não se alteram produtos oficiais.
Snapshots de todas as nove tabelas de domínio e hash da planilha antes/depois da
suíte garantem preservação final, inclusive estoque e updated_at oficiais.
Sequências identity podem avançar mesmo com rollback; não são redefinidas.

Comando de regressão na raiz:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.orders --cov=app.order_schemas --cov=app.cart --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/orders-coverage.xml --junitxml=tests/evidence/orders-regression-junit.xml
```

Regressão JavaScript: npm test dentro de frontend/ (52 testes existentes).
A cobertura medida é dos módulos de API, schemas, segurança e main indicados
no comando; não abrange modelos, migrações, importador, bootstrap ou interfaces.

## Banco e arquivos

Nenhuma migração, DDL, alteração de modelo, dependência ou privilégio foi necessária.
Revisão Alembic continua 04_auth_address_delete. Verificador confirmou nove tabelas,
nove PKs, nove FKs, sete UNIQUEs, 20 CHECKs, dez índices e privilégios runtime OK.
Estado final: cinco categorias, 36 produtos, 76 cores; zero usuários, endereços,
sessões, refresh tokens, pedidos e itens. Fixtures removidas e snapshots íntegros.
SHA-256 da planilha: 7132cc5be832a79068368710b5f69301739447dc490be72ed06b5b479fe795c4.

Criados: backend/app/orders.py, backend/app/order_schemas.py, tests/api/test_orders.py
e este relatório. Atualizados: backend/app/main.py (router/CORS/cache/version),
backend/app/errors.py (erro seguro de pedidos), tests/api/conftest.py (supressão
de segredos em falhas de testes), OpenAPI, plano da Entrega 6 e índices de documentação
(README.md, tests/README.md, database/README.md, decisões técnicas), além das evidências.

Nenhum arquivo do frontend ou planilha original foi modificado. Não houve compra
nos produtos oficiais, acesso a bancos corporativos ou criação de ADMIN.

## Pendências

Validar esta entrega antes de autorizar a Entrega 7. Integração visual permanece
fora desta implementação. Persiste o aviso de depreciação Starlette TestClient/HTTPX
já documentado; nenhum pacote foi instalado/trocado para ocultá-lo.

Referências: [locks PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html),
[isolamento](https://www.postgresql.org/docs/17/transaction-iso.html) e
[transações/savepoints SQLAlchemy](https://docs.sqlalchemy.org/en/20/orm/session_transaction.html).
