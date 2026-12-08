# Fase 03 — Entrega 3: API pública do catálogo

Data: 13/11/2026. Implementação concluída, aguardando aprovação do responsável.
Entrega 2 encerrada por aprovação explícita. Nenhum início da Entrega 4.

Atualização posterior: Entrega 3 aprovada e encerrada. A Entrega 4 foi autorizada
e implementada; docs/openapi_catalogo.json agora inclui contas. Este relatório
preserva as evidências do catálogo; estado atual em Fase_03_API_Autenticacao_e_Contas.md.

## Escopo entregue

FastAPI com SQLAlchemy sobre os dados oficiais do PostgreSQL 17 local. Foram
implementadas somente consultas públicas e documentação OpenAPI. Sem autenticação,
carrinho, checkout, administração ou integração financeira. Nenhuma alteração de
modelagem, migração, privilégios, credenciais, planilha ou dados do catálogo.
Frontend permanece intacto. Testes automatizados de API foram autorizados
explicitamente para esta entrega; não iniciam o restante da Fase 04.

## Execução local e documentação interativa

A partir de backend/, com .env e pgpass já configurados:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Base HTTP: http://localhost:8000. Em APP_ENV=development, padrão local:

- Swagger: http://localhost:8000/docs
- OpenAPI JSON: http://localhost:8000/openapi.json
- Cópia do contrato para revisão: `docs/openapi_catalogo.json`.

Em APP_ENV=production, Swagger/OpenAPI ficam desabilitados. Não há ReDoc ou página
inicial na raiz da API. Os arquivos estáticos servem apenas assets locais do backend;
não existe upload. As imagens definitivas ainda não existem: os 36 produtos usam
`/static/product-placeholder.svg`, sem mudar os nomes de imagem no banco.

## Endpoints e contratos

### GET /api/v1/categories

Retorna array com as cinco categorias, ordenadas pelo ID, sem paginação:

```json
[
  {"id": 1, "name": "Malas"},
  {"id": 2, "name": "Mochilas"},
  {"id": 3, "name": "Almofadas"},
  {"id": 4, "name": "Carteiras"},
  {"id": 5, "name": "Acessórios"}
]
```

IDs acima são os verificados no ambiente local; o cliente deve usar os IDs
retornados pela API, sem assumir IDs fixos em outros ambientes.

### GET /api/v1/products

Retorna somente produtos ativos. Produtos ativos sem estoque continuam visíveis;
não há filtro implícito que remova esgotados.

| Parâmetro | Regra |
| --- | --- |
| q | Busca literal parcial por nome, descrição ou categoria; ignora caixa; 1–200 caracteres após trim |
| category_id | ID positivo até o limite BIGINT; categoria inexistente retorna lista vazia |
| price_min, price_max | Limites inclusivos, não negativos, até 9999999999.99 e duas casas; mínimo não pode superar máximo |
| size | Tamanho cadastrado; correspondência exata ignorando caixa, até 100 caracteres |
| color | Cor disponível, correspondência exata ignorando caixa, até 50 caracteres |
| product_type | Tipo cadastrado, correspondência exata ignorando caixa, até 100 caracteres |
| capacity | Capacidade textual, correspondência exata ignorando caixa, até 100 caracteres |
| sort | price_asc, price_desc, name_asc ou name_desc; padrão name_asc |
| page | Inteiro entre 1 e 2147483647; padrão 1 |
| page_size | Inteiro entre 1 e 100; padrão 20 |

Os filtros são combinados com AND; q combina os três campos pesquisáveis com OR.
Não há sugestões na digitação ou busca nas características. Filtros textuais vazios
são inválidos. Acentos não são removidos; comparação usa a collation existente
Portuguese_Brazil.1252. Percentual e underscore são literais, não curingas.
Parâmetros desconhecidos são recusados com 422, evitando filtros ignorados.
Tamanho é único por produto, não variação selecionável ou lista de tamanhos.

Os filtros adicionais color/product_type/capacity implementam os demais atributos
aplicáveis autorizados nesta entrega, sem mudanças de modelo. Não foram criados
filtros administrativos, de pagamento ou novos atributos comerciais.

Ordenação de nomes segue a collation do PostgreSQL. Todas as opções usam ID
crescente como desempate. Total representa a quantidade filtrada antes da paginação;
página além do fim retorna 200, items vazio e total preservado.

Exemplos:

```text
/api/v1/products?q=MALA&page=1&page_size=10
/api/v1/products?category_id=1&price_min=200&price_max=600&sort=price_asc
/api/v1/products?color=Azul&size=Grande&product_type=Mala
/api/v1/products?capacity=500%20mL
```

Resposta real para q=Mala%20Compacta%20Mini:

```json
{
  "items": [
    {
      "id": 1,
      "sku": "ML-001",
      "name": "Mala Compacta Mini",
      "category": {"id": 1, "name": "Malas"},
      "product_type": "Mala",
      "description": "Mala compacta rígida com alça telescópica e rodas duplas, ideal para viagens curtas.",
      "price": "199.90",
      "size": "Mini",
      "capacity": "20 L",
      "colors": ["Preto", "Azul"],
      "stock": 12,
      "availability": "AVAILABLE",
      "image_url": "/static/product-placeholder.svg",
      "characteristics": "Material: ABS; 4 rodas"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 20
}
```

### GET /api/v1/products/{id}

ID positivo até BIGINT. Retorna o mesmo objeto de produto da listagem, sem o
envelope de paginação. Produto inexistente ou inativo retorna 404. Preços são
strings decimais com duas casas; capacity pode ser null; colors é lista de strings.

Disponibilidade: estoque zero = OUT_OF_STOCK, 1–3 = LOW_STOCK, acima de 3 = AVAILABLE.
O catálogo atual contém quatro esgotados e sete com estoque baixo, todos presentes
nas consultas públicas. A indisponibilidade não altera is_active ou os estoques.

## Erros

422 para parâmetros inválidos, 404 para produto inexistente/inativo, 405 para
tentativas de escrita em rotas públicas e 503 para indisponibilidade do banco ou
conexão runtime fora da política. Respostas seguem o envelope aprovado, sem SQL,
URLs de conexão, stack trace ou valores de entrada:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Parâmetros da requisição inválidos.",
    "fields": [
      {"field": "price_max", "message": "price_min deve ser menor ou igual a price_max."}
    ]
  }
}
```

Produto inexistente usa PRODUCT_NOT_FOUND. Falha de banco usa CATALOG_UNAVAILABLE.
Erros de parâmetros incluem apenas identificação do campo e mensagem segura.

## Acesso ao banco e proteção dos dados

Runtime cria engine exclusivamente por DATABASE_URL com usuário proxima_parada_app.
Nunca usa MIGRATION_DATABASE_URL, owner ou postgres. O destino é validado antes
de conectar e novamente na conexão real: localhost:5432/proxima_parada, hostaddr
127.0.0.1, schema proxima_parada e PostgreSQL 17.

Cada requisição usa REPEATABLE READ READ ONLY; count, itens e cores compartilham
snapshot, sem escritas ou reserva de estoque. Timeout SQL de cinco segundos é
local à transação. Runtime recusa CREATE no banco, TEMPORARY e CREATE nos schemas
public/proxima_parada. Acesso de leitura ao controle Alembic permanece negado.
Os privilégios existentes não foram modificados. SQL usa parâmetros vinculados,
e a consulta de cores é em lote, sem consulta adicional por produto.

## Testes e evidências

Dependências de desenvolvimento isoladas em backend/requirements-dev.txt:
pytest 9.2.0, HTTPX 0.28.1 e pytest-cov 7.1.0, instaladas apenas no venv existente.
`pip check` confirmou ausência de dependências quebradas.

Comando executado na raiz:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/catalog-coverage.xml --junitxml=tests/evidence/catalog-junit.xml
```

Resultado: **134 passed, 0 failures, 0 errors, 0 skipped**, em 24,18 segundos
(JUnit registra duração total de 24,195 segundos).

| Cobertura medida | Resultado |
| --- | --- |
| app.catalog | 100% |
| app.schemas | 100% |
| app.errors | 100% |
| app.main | 100% |
| Total | 195/195 linhas executáveis e 38/38 ramificações |

Evidências: `tests/evidence/catalog-junit.xml` e
`tests/evidence/catalog-coverage.xml`. Cobertura se refere somente aos quatro
módulos novos da API, não ao repositório inteiro ou funcionalidades futuras.

Casos cobertos:

- Cinco categorias e comparação de todos os atributos nos detalhes dos 36 produtos.
- Paginação padrão/limites, última página, página vazia, ausência de duplicação e
  estabilidade entre chamadas.
- Quatro ordenações, incluindo desempate por ID em produtos de mesmo preço.
- Busca por nome, descrição e categoria ignorando caixa; acentos preservados,
  trim, texto literal, tentativas de wildcard/injeção e resultados vazios.
- Filtros individuais e combinados, igualdade nos limites de preço e filtros
  incompatíveis, sem duplicar produtos por suas cores.
- Estoques zero/baixo, status de disponibilidade e total de 297 unidades preservado.
- Parâmetros inválidos, vazios, excessivos, desconhecidos, NaN/Infinity, IDs fora
  dos limites, sort inválido e produto inexistente.
- Swagger/OpenAPI no desenvolvimento, desativação fora dele e placeholder local.
- Método de escrita recusado, identidade app real e transação read-only; falhas
  controladas de banco, identidade inesperada e privilégios inseguros, sem DDL.
- Tratamento seguro de caminhos de imagem.

Os testes usam FastAPI TestClient com HTTPX e PostgreSQL real, sem iniciar servidor
HTTP separado. Não há fixtures de escrita, create_all, seeds ou migrações. Falhas
de conexão/privilégios são simuladas somente em memória, sem mudar o servidor.
Snapshots das nove tabelas de domínio antes/depois da suíte foram idênticos.
SHA-256 da planilha continuou:

```text
7132cc5be832a79068368710b5f69301739447dc490be72ed06b5b479fe795c4
```

## Limitações e pendências

- Um aviso StarletteDeprecationWarning informa depreciação do uso de HTTPX no
  TestClient da versão instalada de Starlette. Os 134 testes passam; acompanhar
  migração da integração de testes para o transporte recomendado pela biblioteca.
  O aviso não foi ocultado nem tratado como falha de negócio.
- Todos os produtos oficiais são ativos. A exclusão de inativos está na consulta,
  mas não foi criada uma fixture inativa no banco real, preservando a restrição de
  não modificar produtos. Cobertura de código não equivale a todos os estados de dados.
- Imagens definitivas e frontend permanecem pendentes nas entregas correspondentes.
- Sem testes de carga, CI/CD, observabilidade ou entrega de autenticação/admin.
- listen_addresses='*' continua como ponto de revisão futura, sem alteração aqui.
- Aprovação desta entrega e autorização específica antes de iniciar a Entrega 4.

## Arquivos e referências

Criados: app/catalog.py, app/schemas.py, app/errors.py, placeholder SVG no backend,
requirements-dev.txt, pytest.ini, tests/api/conftest.py, tests/api/test_catalog.py,
evidências XML, contrato OpenAPI e este relatório.
Atualizados: app/main.py, backend/.env.example, .gitignore, README.md,
tests/README.md e documentação técnica. Models, migrações, .env local, catálogo
e frontend permaneceram intactos.

- [FastAPI: testes com TestClient](https://fastapi.tiangolo.com/tutorial/testing/)
- [FastAPI: validação de parâmetros](https://fastapi.tiangolo.com/tutorial/query-params-str-validations/)
- [SQLAlchemy: operadores e escape de buscas](https://docs.sqlalchemy.org/en/20/core/operators.html)

## Extensão da Fase 4 — Marca (30/11/2026)

Produtos públicos incluem `brand`; filtro repetível `brand` com OU, antes da paginação. `GET /api/v1/brands` lista marcas distintas de produtos ativos, independentemente da página atual.

[Contrato atualizado](../../contrato-marcas.json) · [Regras, marcas e evidências](../../marcas.html).
