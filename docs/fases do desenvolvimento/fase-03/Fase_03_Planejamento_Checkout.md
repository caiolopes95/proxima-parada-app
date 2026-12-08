# Fase 03 — Entrega 6: revisão e plano de checkout

Data: 13/11/2026. Entrega 5 aprovada e encerrada. Entrega 6 autorizada;
revisão inicial concluída. Este arquivo é um plano, não evidência de implementação.

## Decisão autorizada sobre a baixa de estoque

Atualização: o responsável aprovou expressamente alterações de stock e updated_at
em compras efetivamente confirmadas, preservando os demais atributos comerciais e
a planilha original. A pendência abaixo registra a revisão anterior e está resolvida.
A implementação e suas evidências estão em
[Entrega 6 — Checkout e Pedidos](Fase_03_API_Checkout_e_Pedidos.md).

O escopo autoriza criação de pedidos e atualização atômica de estoque, mas a
restrição também determina não alterar os 36 produtos. Uma compra confirmada
precisa alterar stock (e sua data técnica de atualização), mantendo intactos SKU,
nome, preço, descrição, cores, tamanho e demais dados comerciais e a planilha.
Foi solicitada confirmação explícita dessa exceção operacional. Nenhuma compra,
baixa de estoque, migração ou fixture de escrita foi executada nesta revisão.

Proposta: habilitar a baixa operacional para compras reais do laboratório, mas
preservar integralmente os 36 produtos nos testes. Testes comuns usarão rollback;
testes concorrentes precisarão de fixtures próprias visíveis a conexões distintas,
sem utilizar a última unidade de um produto oficial nem redefinir seu estoque.

## Revisão dos contratos e módulos existentes

- Entrega 1 define POST /api/v1/orders e GET de listagem/detalhe, Bearer,
  Idempotency-Key UUID, fingerprint e UNIQUE(user_id, idempotency_key).
- Fase 2 exige estoque revalidado, preços calculados no servidor, frete gratuito,
  pagamento simulado, histórico preservado e isolamento por comprador.
- Catálogo fornece produtos oficiais, cores e tamanho fixo, sem reserva.
- Contas fornecem usuário autenticado, sessão válida e endereço próprio.
- Carrinho recebe somente product_id/color/quantity e calcula Decimal; metadados
  locais e valores apresentados no navegador não são autoridade de checkout.
- orders/order_items já contêm snapshots, totais, método, status, fingerprint e
  chave de idempotência. A restrição de unicidade já está aplicada no PostgreSQL.
- Runtime já pode inserir/consultar pedidos e itens e atualizar estoque. Não há
  necessidade identificada de migração estrutural ou ampliação de privilégios.

## Estados e pagamento, sem ampliar o escopo

Manter o contrato aprovado: status persistido único Concluído. Transição permitida:
ausência de pedido para Concluído após commit bem-sucedido. Falha de validação ou
pagamento não selecionado não produz pedido. Rollback deixa o estado anterior.
Replay retorna o mesmo pedido Concluído, sem nova transição.

PIX, BOLETO e CREDIT_CARD representam apenas seleção simulada. Sem número de cartão,
CVV, validade, cobrança, gateway, webhook ou tabela financeira. Não criar estados
pendente/cancelado/estornado ou endpoints de alteração de status não aprovados.

## Contratos previstos

- POST /api/v1/checkout/preview: autenticado, valida itens/endereço/método e retorna
  revisão com valores oficiais, sem escrita, reserva ou confirmação de compra.
- POST /api/v1/orders: autenticado e Idempotency-Key obrigatório. 201 na criação,
  200 na repetição equivalente, 409 em conflito/estoque, 422 em dados inválidos,
  503 recuperável em timeout/deadlock, sem resultado parcial.
- GET /api/v1/orders: paginação, somente comprador atual, mais recentes primeiro.
- GET /api/v1/orders/{id}: somente comprador atual; inexistente/alheio retorna 404.

O body existente com address completo permanece válido. Seleção de endereço próprio
pode ser representada adicionalmente por address_id, mutuamente exclusivo de address;
o servidor resolve o endereço e verifica seu dono. CEP e todos os campos obrigatórios
continuam validados. Não depender de disponibilidade do ViaCEP para concluir a compra.
Snapshots preservam dados históricos mesmo após edição/exclusão do endereço.

## Consistência e idempotência

1. Validar sessão, header UUID e body sem preços/estoques/user_id/status/cartão.
2. Canonicalizar itens por produto/cor, consolidar quantidades e ordenar. Normalizar
   endereço ou referência de seleção e método. Calcular SHA-256 versionado, sem
   preço atual, estoque ou timestamp, para permitir retry depois de mudanças de catálogo.
3. Em transação READ COMMITTED, adquirir advisory lock transacional para o par
   usuário/chave e consultar pedido existente antes de revalidar catálogo mutável.
4. Mesmo fingerprint devolve snapshots originais. Conteúdo diferente devolve 409.
5. Sem pedido existente, bloquear produtos em ordem de ID e validar novamente
   cores, tamanho oficial, disponibilidade, quantidades agregadas e preços Decimal.
6. Gravar snapshots, pedido/itens e reduzir estoque na mesma transação. UPDATE
   condicional também exige stock >= quantidade; qualquer falha desfaz tudo.
7. UNIQUE por usuário/chave permanece defesa final. Violação específica exige
   rollback integral/savepoint de toda a operação antes da consulta de recuperação.
8. Resposta de sucesso somente depois do commit. Retry de resultado incerto conserva
   chave/body. Colisão do hash do advisory lock apenas serializa pares distintos;
   identificação e unicidade sempre usam usuário/UUID completos.

## Validação planejada

Casos positivos/negativos: autenticação, endereço alheio, CEP obrigatório, método
inválido, dados financeiros indevidos, cores/tamanhos, vazio, saldo insuficiente,
Decimal, snapshots, histórico isolado e regressões das Entregas 3–5.

Idempotência: replay idêntico, permutação/consolidação dos mesmos itens, conteúdo
divergente, chave inválida/ausente e mesma chave em usuários diferentes.
Concorrência real: mesma chave simultânea, chaves distintas disputando uma unidade,
e compra com múltiplos produtos bloqueados em ordem estável. Injetar falhas para
demonstrar rollback de estoque, pedido e itens, sem modificar produtos oficiais.

Fixtures concorrentes deverão ser identificadas de forma exclusiva, não integrar
o catálogo mestre, e ter preparação/limpeza restritas aos próprios registros.
A estratégia concreta de fixtures será apresentada se exigir esquema/permissão
adicional; nenhuma criação desse tipo está presumida nesta revisão.

Nenhum arquivo frontend será modificado. Não há integração financeira real ou
administração. A Entrega 7 permanece sem autorização para início.
