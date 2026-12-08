# Fase 03 — Entrega 2: modelos e migração inicial

Data: 13/11/2026. Etapa executada após autorização; aguarda validação do responsável.
Nenhum avanço para catálogo público, frontend, autenticação funcional ou Fase 04.

Atualização posterior: esta etapa foi aprovada e a carga oficial foi autorizada e
executada. O relatório abaixo preserva o estado anterior à carga; o estado atual
está em `Fase_03_Importacao_Catalogo.md`, inclusive a regra de reexecução idempotente.

## Destino e condição de início

O login direto de proxima_parada_app funcionou pelo pgpass.conf já configurado,
sem alterar o arquivo ou exibir credenciais. Banco proxima_parada em localhost:5432,
loopback 127.0.0.1, schema proxima_parada. Confirmados USAGE e ausência de CREATE
no banco/public/schema do projeto e ausência de TEMPORARY.

Todas as operações subsequentes usaram exclusivamente esse banco. Runtime usa app;
Alembic usa owner. O proprietário do banco continua postgres. Não houve mudanças
em outros bancos, DBeaver, serviços, firewall ou configurações globais.

## Implementação

- backend/app/models.py: nove modelos, schema explícito e nomes de constraints.
- backend/app/database.py: carregamento do ambiente local, conexões separadas,
  destino fixo, PostgreSQL 17 e verificação da identidade real. Importar o módulo
  não abre conexão. URLs e parâmetros sensíveis não são registrados.
- backend/alembic/env.py: metadata dos modelos, reflexão restrita ao schema do
  projeto e controle de versão no mesmo schema. Durante a operação Alembic,
  search_path é ajustado apenas na transação para refletir o schema explicitamente;
  não é alteração global ou persistente do usuário.
- backend/alembic/versions/03cdc7d07d48_initial_schema.py: revisão inicial aplicada
  pelo owner, com grants explícitos por tabela e sequência; sem seeds.
- backend/scripts/import_catalog.py: leitura/validação da planilha, sem escrita
  por padrão; mecanismo de carga inicial preparado, mas não executado.
- backend/scripts/verify_database.py: inspeção operacional somente de leitura,
  repetível para conferir estrutura, privilégios efetivos e número de registros.
- backend/scripts/__init__.py, README da raiz, database/README.md e documento
  técnico atualizados/adicionados para registrar configuração e operação.

Dependências adicionadas em backend/requirements.txt e instaladas somente no venv:
Psycopg/psycopg-binary 3.3.9 e openpyxl 3.1.5, com dependências transitivas.
Nenhuma ferramenta global instalada; nenhum pacote de QA, JWT ou Argon2 foi
adicionado nesta etapa de persistência. Não houve alteração do frontend ou do .env.

## Modelagem física

Tabelas: users, user_addresses, categories, products, product_colors, auth_sessions,
refresh_tokens, orders e order_items; mais alembic_version para controle exclusivo
das migrações. Todas pertencem a proxima_parada_owner.

Características implementadas:

- IDs comerciais separados de BIGINT identity; UUIDs para sessão, refresh e chave
  de idempotência. Datas TIMESTAMPTZ e valores NUMERIC(12,2).
- E-mail normalizado e único; CPF textual opcional apenas para ADMIN técnico;
  endereço único por usuário. Unicidade de CPF não foi acrescentada.
- Estoque único por SKU; cores separadas sem preço/estoque próprio; tamanho fixo
  no produto. Categoria de menu separada de tipo; capacidade textual opcional.
- Sessão/revogações, digest único de refresh e vínculo de substituição preparados.
- Pedidos com snapshots JSONB de comprador/endereço e snapshots dos itens;
  método simulado, status Concluído, frete zero e totais consistentes.
- Constraint uq_orders_user_id_idempotency_key em (user_id, idempotency_key),
  ambas NOT NULL. A lógica HTTP/transacional de idempotência ainda não existe:
  esta etapa entrega sua garantia física de unicidade, não o fluxo de pedidos.
- Foreign keys sem exclusão em cascata que elimine histórico.

Regras de fluxo, dígitos verificadores do CPF, força/hash de senha, igualdade entre
total do pedido e soma dos itens, prazo de refresh limitado pela sessão e política
de autorização serão implementadas nos serviços das entregas correspondentes.
Os modelos não criam endpoints, contas, pagamentos, JWTs ou rotinas de checkout.

## Privilégios efetivos da aplicação

| Tabela | Privilégios |
| --- | --- |
| categories | SELECT |
| users, user_addresses | SELECT, INSERT, UPDATE |
| products | SELECT, INSERT, UPDATE |
| product_colors | SELECT, INSERT, UPDATE, DELETE |
| auth_sessions, refresh_tokens | SELECT, INSERT, UPDATE |
| orders, order_items | SELECT, INSERT |
| alembic_version | Nenhum |

USAGE somente nas seis sequências identity utilizadas para inserir via runtime;
sem SELECT/UPDATE nas sequências e sem acesso à sequência de categories. Categories
é preenchida pela futura carga de manutenção, não por um módulo público/admin.
Sem TRUNCATE, REFERENCES, TRIGGER ou MAINTAIN nas tabelas. A aplicação continua
sem propriedade ou CREATE. Não foram configurados grants amplos/default para
tabelas futuras. Papéis CLIENTE/ADMIN serão autorizados pela API futuramente;
os dois não são usuários PostgreSQL separados nesta arquitetura.

## Validações executadas

1. Login real de app e owner com destino, usuário, schema e versão conferidos.
2. Alembic upgrade head aplicado e current confirmou 03cdc7d07d48 (head).
3. Alembic check: nenhuma operação de upgrade adicional detectada.
4. Inspector SQLAlchemy conferiu nomes e tipos/nulabilidade de colunas, identity,
   colunas e destinos de PK/FK, unicidade e índices contra metadata aprovada.
5. Catálogos PostgreSQL confirmaram constraints validadas, índices válidos/prontos
   e propriedade dos objetos pelo owner.
6. Login de app validou matriz exata de privilégios, negação de todos os acessos
   ao controle Alembic e ausência de capacidade de criar objetos.
7. pip check: nenhuma dependência incompatível.

Resultado estrutural de domínio: **9 tabelas, 9 PKs, 9 FKs, 7 restrições únicas,
20 CHECKs e 10 índices adicionais** (além dos índices de PK/unicidade).
São sete sequências identity. Alembic adiciona uma tabela e sua PK de controle.

Todas as nove tabelas de domínio estão vazias, inclusive categories, products e
product_colors. Nenhum registro de negócio ou ADMIN foi criado. Não foi executado
downgrade nem criado um conjunto de automação formal de QA.

## Importação preparada, não executada

Executado apenas o modo padrão de validação do arquivo, que não abre conexão:

```powershell
# A partir de backend/
.\.venv\Scripts\python.exe -B -m scripts.import_catalog
```

Resultado: 36 SKUs válidos/únicos, categorias 5/5/4/5/17, quatro estoques zero e
sete entre 1 e 3. Preços Decimal; nomes de imagem preservados; cores separadas
por ponto e vírgula; capacidade — vira null. Campos, limites, categorias/tipos,
status, formato de SKU, estoque e duplicatas são validados antes de qualquer escrita.
Planilha aberta em modo somente leitura, sem salvamento ou alteração.

O modo --apply é uma ação futura sujeita a autorização. Usará conexão owner de
manutenção e uma transação com bloqueio das três tabelas de catálogo. Qualquer
registro prévio em categories/products/product_colors interrompe a carga, sem
atualizar estoque, preços ou catálogo existente. Qualquer erro desfaz a carga toda.
Não se executou esse modo, nem mesmo como tentativa de validação.

## Pendências e limite desta etapa

- Aprovação do responsável sobre os resultados e autorização separada para a carga.
- Importar os 36 produtos somente quando autorizado; depois reconciliar banco e planilha.
- Frontend, imagens/placeholders de interface e demais funcionalidades permanecem
  nas entregas seguintes; não foram implementados aqui.
- listen_addresses='*' permanece ponto de revisão futura, sem alteração.
