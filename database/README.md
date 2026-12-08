# Banco de dados

## Configuração local de desenvolvimento

O [roteiro de instalação local](../docs/Instalacao_Local.md) contém os comandos de provisionamento para uma instância nova. Para executar testes de API ou cenários de navegador que escrevem dados, use o [executor de QA descartável](../tests/README.md).

Provisione PostgreSQL 17 em loopback, na porta 5432, com o banco e o schema `proxima_parada`. Crie os papéis de login `proxima_parada_owner` e `proxima_parada_app`. O primeiro deve possuir o schema e os objetos das migrações. O segundo precisa de conexão ao banco, `USAGE` no schema e dos privilégios por tabela e sequência definidos nas migrações. Mantenha o runtime sem privilégios administrativos, criação de objetos ou associação ao papel owner.

Use o [exemplo de ambiente](../backend/.env.example) para configurar as duas URLs de conexão com `search_path=proxima_parada` e fuso UTC. O procedimento de migração e carga inicial está no [README principal](../README.md). O head versionado é `06_favorites`. O banco descartável de QA deve ter identidade e credenciais próprias, mesmo quando estiver em loopback. Na validação histórica de QA, a collation ICU pt-BR foi usada para reproduzir buscas com acentos. [Baseline 4.1](../docs/fases%20do%20desenvolvimento/fase-04/Fase_04_Preparacao_Publicacao.md).

## Registros históricos da Fase 3

As revisões e quantidades abaixo registram o estado das entregas correspondentes.

PostgreSQL 17 local, banco existente `proxima_parada`, schema `proxima_parada`.
Modelos: `backend/app/models.py`. Migrações: `backend/alembic/versions/`.
Não manter uma segunda definição de tabelas em scripts SQL avulsos.

A migração inicial está aplicada. O catálogo oficial foi carregado: cinco categorias,
36 produtos e 76 registros de cores. Usuários, sessões, pedidos e itens de pedidos
permanecem vazios após os testes revertidos. Revisão Alembic: `04_auth_address_delete`.
Essa revisão concede apenas DELETE em user_addresses ao runtime para o novo
endpoint de exclusão autorizada; a estrutura das tabelas não foi modificada.

O catálogo mestre permanece em docs/ e não é modificado pelo importador.
Execute `python -m scripts.import_catalog` dentro de backend/ para validar somente
o arquivo, sem conexão ao banco. O modo de escrita `--apply` requer autorização
específica e usa manutenção pelo owner em transação única. Foi executado na etapa
final da Entrega 2. Reexecução com catálogo integralmente idêntico não faz escritas;
catálogo divergente ou parcial é recusado, sem sobrescrever preços ou estoques.

Validações e quantidades estão em `docs/fases%20do%20desenvolvimento/fase-03/Fase_03_Importacao_Catalogo.md`.

Não usar bancos corporativos. Não versionar `.env`, arquivos pgpass ou senhas.

Entrega 6: nenhuma migração, modelo ou privilégio adicional. Pedidos usam transação
atômica, locks ordenados e UNIQUE(user_id, idempotency_key) existente. Compras
confirmadas podem alterar somente stock/updated_at dos produtos, conforme aprovação.
Testes usam produtos próprios; concorrência usa fixtures com commit e limpeza
restrita, preservando todos os dados oficiais ao final. Verificações completas:
docs/fases%20do%20desenvolvimento/fase-03/Fase_03_API_Checkout_e_Pedidos.md. Revisão permanece 04_auth_address_delete.

Entrega 7: administração usa os privilégios existentes de app, sem DDL/migração.
Desativação é UPDATE is_active=false; não há DELETE de products. Edição de cores
e produto é atômica; ajustes absolutos de stock >= 0 usam o mesmo lock de produto
do checkout. Snapshots/FKs dos pedidos são preservados. Após regressão, continuam
cinco categorias, 36 produtos, 76 cores e nenhum usuário/pedido/fixture persistido.
Procedimento local de primeiro ADMIN e evidências em
docs/fases%20do%20desenvolvimento/fase-03/Fase_03_API_Administracao.md; nenhuma conta permanente criada na execução.
