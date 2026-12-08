# Fase 03 — Entrega 2: importação do catálogo oficial

Data: 13/11/2026. Carga autorizada pelo responsável, executada e validada.
Aguarda aprovação dos resultados antes de qualquer início da Entrega 3.

## Escopo e origem

Somente o banco `proxima_parada` em `localhost:5432`, loopback `127.0.0.1`, schema
`proxima_parada`. Carga executada como `proxima_parada_owner` pela conexão de
manutenção; conferência de leitura e privilégios também pelo usuário da aplicação.
Sem acesso a outros bancos, conexões DBeaver ou credenciais corporativas.

Única origem dos dados: `docs/Proxima_Parada_Catalogo_36_Produtos.xlsx`, aba Catalogo.
A planilha foi lida sem salvamento. SHA-256 igual antes e depois da carga:

```text
7132cc5be832a79068368710b5f69301739447dc490be72ed06b5b479fe795c4
```

## Carga transacional e idempotência

O importador já preparado foi ajustado para reexecução idempotente:

- Valida a origem antes de abrir a transação de escrita.
- Bloqueia categories, products e product_colors em modo SHARE ROW EXCLUSIVE,
  serializando cargas e impedindo alterações concorrentes durante a conferência.
- Em catálogo vazio, insere categorias, produtos e cores e reconcilia todos os
  atributos antes do commit. Qualquer falha desfaz a carga inteira.
- Em catálogo já preenchido e integralmente idêntico, retorna sucesso sem INSERT,
  UPDATE ou DELETE. Conteúdo parcial, adicional ou divergente é recusado; não
  restaura estoques ou preços alterados posteriormente pela aplicação.
- Preserva SKU, textos, tamanho, capacidade, características e nome de imagem.
  Preços usam Decimal; cores são separadas por ponto e vírgula; capacidade — vira null.

Execução autorizada dentro de backend/:

```powershell
.\.venv\Scripts\python.exe -B -m scripts.import_catalog --apply
```

O comando foi executado duas vezes: primeira execução confirmou a carga; a segunda
identificou catálogo idêntico e não fez escritas. Comparação integral antes/depois
da segunda execução confirmou preservação de registros, IDs, created_at/updated_at
e estado das três sequências do catálogo.

## Quantidades e comparação com a planilha

| Categoria | Planilha | Banco | Divergência |
| --- | --- | --- | --- |
| Malas | 5 | 5 | 0 |
| Mochilas | 5 | 5 | 0 |
| Almofadas | 4 | 4 | 0 |
| Carteiras | 5 | 5 | 0 |
| Acessórios | 17 | 17 | 0 |
| Total | 36 | 36 | 0 |

- Cinco categorias e 36 SKUs distintos, todos ativos.
- 76 registros de cores disponíveis vinculados aos respectivos produtos.
- Quatro produtos com estoque zero: MC-005, CT-004, TG-002 e GT-005.
- Sete produtos com estoque entre 1 e 3: ML-005, MC-004, MD-001, CT-003,
  GT-003, OR-003 e PB-003.
- Estoque total: 297 unidades. Preços entre R$ 19,90 e R$ 749,90.
- Comparação de todos os atributos previstos por SKU, incluindo categoria, cores,
  descrição, tipo, preço, estoque, status, imagem, tamanho e capacidade: zero divergências.
- Produtos sem categoria e cores sem produto: zero referências órfãs.

## Estrutura, permissões e migrações

Executados `scripts.verify_database`, `alembic current` e `alembic check`:

- Nove tabelas de domínio, 9 PKs, 9 FKs, 7 restrições únicas, 20 CHECKs e 10 índices
  adicionais conferidos. Nenhuma restrição não validada ou índice inválido detectado.
- Propriedade dos objetos permanece com o owner. Privilégios runtime correspondem
  à matriz aprovada, sem CREATE/DDL e sem acesso ao controle Alembic.
- Revisão preservada: `03cdc7d07d48 (head)`; nenhum novo upgrade necessário.
- Nenhuma nova revisão, alteração de schema ou concessão de privilégios nesta carga.

Contagens finais:

| Tabela | Registros |
| --- | --- |
| categories | 5 |
| products | 36 |
| product_colors | 76 |
| users | 0 |
| user_addresses | 0 |
| auth_sessions | 0 |
| refresh_tokens | 0 |
| orders | 0 |
| order_items | 0 |

Nenhum usuário, pedido, pagamento ou conta ADMIN foi inserido. O registro de
controle do Alembic é técnico e permanece separado dos dados de negócio.

## Arquivos alterados e limites

- backend/scripts/import_catalog.py: comparação integral e retorno sem escrita em
  reexecução idêntica, com conferência antes do commit inicial.
- README.md e database/README.md: estado atualizado do catálogo e operação.
- docs/fases do desenvolvimento/fase-03/Fase_03_Decisoes_Tecnicas.md e relatório anterior: referência ao estado atual.
- Este relatório: evidências e resultados consolidados.

Frontend, planilha, PDFs originais, configurações e credenciais foram preservados.
Não foram instaladas dependências nem iniciada a Entrega 3 ou a Fase 04.
