# Fase 03 — Entrega 7: Administração

Data: 13/11/2026. Implementação backend autorizada, aguardando validação final.
Entrega 6 aprovada. Entrega 8 não iniciada.

## Revisão e decisões mantidas

Revisados os contratos administrativos da Entrega 1, a Fase 2 original e os módulos
de catálogo, contas, carrinho e pedidos. A Fase 2 e a seção Administração das decisões
técnicas determinam cadastrar, editar e desativar produtos, ajustar estoque e
consultar pedidos; excluem gestão de clientes, categorias, status e dashboard.

Exclusão é lógica via PATCH com is_active=false para qualquer produto. O registro,
seu SKU e suas referências continuam existentes. Não foi criado DELETE, conforme
contrato já aprovado. Não houve mudança estrutural, de contrato, concessão de
privilégio, instalação de dependência ou alteração de frontend.

## Endpoints

Prefixo: /api/v1/admin. Todas as operações exigem Authorization: Bearer de sessão
válida e perfil ADMIN atual no PostgreSQL. Ausência/expiração/revogação de sessão
retorna 401; CLIENTE autenticado recebe 403. Cookie sozinho não autentica essas
rotas. Perfil no navegador ou dados extras do body não concedem privilégios.
Respostas administrativas usam Cache-Control: no-store.

| Método e rota | Resultado |
| --- | --- |
| GET /products | Produtos ativos e inativos com atributos, estoque e cores; paginação. |
| POST /products | Cadastro com SKU único e categoria existente; 201. |
| PATCH /products/{id} | Edição comercial, cores e ativação/desativação; 200. SKU é imutável e estoque tem rota própria. |
| PATCH /products/{id}/stock | Define stock absoluto inteiro não negativo; 200 com produto e saldo final. |
| GET /orders | Pedidos de todos os compradores, somente consulta; paginação. |
| GET /orders/{id} | Detalhes/snapshots históricos de qualquer pedido; 404 se inexistente. |

Listagens: page de 1 a 2147483647, padrão 1; page_size de 1 a 100, padrão 20.
Parâmetros desconhecidos são rejeitados. Produtos são ordenados por ID decrescente;
pedidos por created_at e ID decrescentes. Não há GET administrativo de produto
individual no contrato: a consulta ocorre na listagem e na resposta das escritas.

Exemplo de cadastro com valores ilustrativos (confira categoria e SKU disponíveis):

```json
{
  "sku": "XX-001",
  "name": "Produto de laboratório",
  "category_id": 1,
  "product_type": "Acessório",
  "description": "Descrição do produto de laboratório.",
  "price": "49.90",
  "size": "Único",
  "capacity": null,
  "colors": ["Preto", "Azul"],
  "stock": 10,
  "is_active": true,
  "image_filename": "xx-001.webp",
  "characteristics": "Características do produto de laboratório."
}
```

Resposta de produto inclui id, sku, name, category {id,name}, product_type,
description, price como string decimal com duas casas, size, capacity, colors,
stock, availability, image_url, characteristics, is_active, image_filename,
created_at e updated_at. Imagem ausente resolve para placeholder local existente.
Listagens retornam items, total, page e page_size.

Exemplos de edição: {"price":"59.90","colors":["Verde"]}; desativação:
{"is_active":false}; reativação: {"is_active":true}; ajuste absoluto de estoque:
{"stock":5}. Ajuste absoluto representa uma contagem informada pelo administrador,
não um incremento/decremento. Revise o saldo corrente antes de confirmar nova contagem.

Pedidos reutilizam OrderResponse e os snapshots da Entrega 6: comprador, endereço,
itens, totais, data, método simulado e Concluído. Não se consultam dados comerciais
atuais para reconstruir um pedido, nem se expõem hashes de senha/tokens de sessão.

Swagger: /docs; OpenAPI: /openapi.json, somente no ambiente de desenvolvimento.
Cópia atualizada: openapi_catalogo.json, 21 paths e 27 operações, das quais seis
administrativas, todas declarando HTTPBearer.

## Validações e erros

- SKU: duas letras maiúsculas, hífen e três dígitos; único inclusive para inativos.
- Categoria: ID positivo BIGINT, obrigatório existir; sem cadastro de categoria.
- Nome até 200 caracteres; tipo/tamanho/capacidade até 100; campos obrigatórios
  não aceitam vazio após trim. Apenas capacity pode ser null no PATCH.
- Preço Decimal positivo, até 9999999999.99 e duas casas decimais; NaN/infinito
  e precisão excedente são rejeitados. Sem arredondamento silencioso de entrada.
- Stock: inteiro estrito entre 0 e 2147483647; booleanos, strings, negativos e
  frações são rejeitados. Estoque zero não desativa o produto.
- Cores: lista não vazia, nomes até 50 caracteres, trim e Unicode NFC; rejeita
  repetições ignorando caixa. Uma cor permite seleção automática no carrinho.
  Tamanho continua fixo por produto; estoque único para todas as cores.
- image_filename: nome local de até 200 caracteres, início alfanumérico, restante
  alfanumérico/hífen/underscore e extensão .webp. Sem URL, diretório ou upload.
- is_active é booleano estrito. Campos extras são rejeitados; PATCH vazio ou
  null em campo obrigatório retorna 422. SKU e stock não são aceitos no PATCH comercial.

Erros públicos: 401 AUTH_REQUIRED, 403 FORBIDDEN, 404 PRODUCT_NOT_FOUND ou
ORDER_NOT_FOUND, 409 SKU_ALREADY_EXISTS, 422 VALIDATION_ERROR/INVALID_CATEGORY,
503 ADMIN_UNAVAILABLE ou ADMIN_RETRYABLE. Erros não exibem SQL ou credenciais.
Em resultado de escrita incerto, consulte o estado antes de repetir: o cadastro
não possui Idempotency-Key; a unicidade de SKU impede uma segunda criação igual.

## Transações, integridade e privilégios

As escritas reutilizam a infraestrutura transacional guardada do checkout:
READ COMMITTED, validação de identidade local/role, ausência de CREATE/TEMP/DDL,
lock_timeout local de 5 s e statement_timeout local de 10 s. Nenhuma configuração
global foi alterada. Resposta bem-sucedida é enviada depois do commit.

Edição/desativação e ajuste de estoque bloqueiam a mesma linha de produto com
FOR UPDATE usada pela confirmação do pedido. Alteração de cores também começa
pelo lock do produto, compatível com a ordem de locks do checkout. Operações são
serializadas; checkout revalida dados após obter seu lock, sem vender saldo negativo.
Uma contagem absoluta feita após uma venda aplica o novo saldo informado, conforme
o contrato de ajuste; não é uma operação de incremento relativo.

Troca das cores e edição comercial são atômicas; falha em qualquer insert desfaz
também alterações comerciais e remoção das cores anteriores. Cadastro e suas
cores pertencem à mesma transação/savepoint. SKU duplicado é tratado pela
restrição única real do PostgreSQL. Categorias existentes e FKs são preservadas.
Nenhuma exclusão física de products é executada pelo backend.

Todas as chamadas HTTP usam proxima_parada_app no banco local
localhost:5432/proxima_parada. As permissões atuais já atendem ao escopo; não houve
GRANT, DDL ou Alembic upgrade. O runtime continua sem DELETE de products e sem
UPDATE/DELETE de orders/order_items. A autorização ADMIN é da aplicação e não um
novo usuário PostgreSQL. Não foi criado endpoint de promoção de usuários.

## Primeiro administrador: procedimento local seguro

O script existente foi revisado: valida nome/e-mail/senha, solicita confirmação
oculta da senha, usa Argon2id e recusa fallback do terminal que exibiria a entrada.
Exige terminal interativo; não recebe senha por argumento, arquivo ou chat.
Confere destino/role local e serializa a criação por advisory lock; recusa existir
qualquer ADMIN ou o e-mail escolhido, sem promover conta existente.
CPF/endereço são opcionais somente neste bootstrap técnico aprovado.

No terminal local, dentro de backend/, com o venv e a autenticação local existentes:

```powershell
.\.venv\Scripts\python.exe -B -m scripts.create_admin --email "SEU_EMAIL" --first-name "SEU_NOME" --last-name "SEU_SOBRENOME"
```

Substitua os valores pelos dados escolhidos. Digite e confirme a senha nos prompts
ocultos (8–128 caracteres, maiúscula, minúscula e número). Ela não será exibida ou
registrada. O login posterior usa POST /api/v1/auth/login, com as proteções de
origem/CSRF já existentes, e retorna o token de acesso para uso em memória.
Não compartilhe senha, tokens ou respostas de login em relatórios.

Não se criou ADMIN permanente nesta execução. O procedimento foi exercitado com
fixtures revertidas, incluindo login do ADMIN sem CPF/endereço, recusa de segundo
ADMIN/e-mail existente, entrada inválida, confirmação divergente, conexão recusada,
terminal não interativo e indisponibilidade de entrada oculta.

## Testes e regressão

**378 testes Python aprovados** (291 de regressão e 87 de administração/bootstrap),
sem falhas ou skips, em 104,95 s. **52 testes JavaScript aprovados**, sem falhas.

Cobertura combinada de linhas/ramificações dos 14 módulos medidos: **99%**.
admin.py e admin_schemas.py: **100%** de linhas e ramificações;
scripts/create_admin.py: **94%** combinado (não exercitados o guard de comprimento
total de e-mail após EmailStr e a entrada direta __main__). orders.py mantém 96%;
demais módulos medidos, 100%. Não equivale à cobertura integral do repositório:
modelos, migrações, importador, configuração de banco e interfaces não são medidos.
O módulo localStorage permanece com 100% de linhas/funções e 97,33% de ramificações.

Testes cobrem as seis rotas para visitante, CLIENTE, cookie sem Bearer e token
inválido; expiração, logout, revogação do perfil atual, CRUD lógico, reativação,
preço/estoque e limites, categoria inexistente, SKU duplicado, imagem insegura,
cores inválidas, paginação, dados imutáveis, rollback após falha nas cores e
histórico preservado após mudanças comerciais/desativação. A regressão anterior
inclui catálogo, contas, carrinho, idempotência/concorrência/rollback de pedidos.

Teste concorrente real adicional coloca ajuste absoluto para zero e checkout
disputando o mesmo produto de fixture em conexões independentes: ajuste retorna
200, checkout 201 ou 409 conforme a ordem dos locks, saldo final zero e quantidade
de pedidos compatível com a venda efetiva.

Testes comuns usam transação externa com rollback. Para concorrência, fixtures
exclusivas precisam de commit para visibilidade entre conexões, com cleanup
restrito aos IDs/identidades das fixtures pelo owner. Somente usuário da fixture
é promovido temporariamente. Todas as chamadas HTTP usam app. Os 36 produtos
oficiais não são alvo de alterações; não se executam DDL ou migrações nos testes.
Snapshot de todas as tabelas de domínio e hash da planilha antes/depois confirmam
preservação. Sequências identity podem avançar com rollback, sem redefinição.

Comando executado na raiz:

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.admin --cov=app.admin_schemas --cov=scripts.create_admin --cov=app.orders --cov=app.order_schemas --cov=app.cart --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/admin-coverage.xml --junitxml=tests/evidence/admin-regression-junit.xml
```

Regressão do carrinho no frontend: npm test (sem alterar fonte, telas ou estilos).
Evidências: tests/evidence/admin-regression-junit.xml, admin-coverage.xml,
admin-initial-junit.xml, cart-storage-junit.xml e cart-storage-coverage.info.

## Estado final do banco e arquivos

Verificador somente leitura confirmou: nove tabelas de domínio, nove PKs, nove
FKs, sete restrições únicas, 20 CHECKs, dez índices e privilégios runtime OK.
Revisão Alembic: 04_auth_address_delete. Cinco categorias, 36 produtos e 76 cores;
zero usuários, endereços, sessões, refresh tokens, pedidos e itens ao final.
Fixtures removidas; todos os dados originais, inclusive estoque/updated_at, intactos.
SHA-256 da planilha preservada:
7132cc5be832a79068368710b5f69301739447dc490be72ed06b5b479fe795c4.

Arquivos criados:

- backend/app/admin.py
- backend/app/admin_schemas.py
- tests/api/test_admin.py
- docs/fases do desenvolvimento/fase-03/Fase_03_API_Administracao.md
- tests/evidence/admin-initial-junit.xml
- tests/evidence/admin-regression-junit.xml
- tests/evidence/admin-coverage.xml

Arquivos atualizados:

- backend/app/main.py: router, metadados da versão 0.7.0 e no-store administrativo.
- backend/app/errors.py: resposta sanitizada de indisponibilidade administrativa.
- backend/scripts/create_admin.py: confirmação oculta, comprimento de e-mail e recusa de eco.
- tests/api/conftest.py: omissão de material de autenticação em falhas da nova suíte.
- docs/openapi_catalogo.json, docs/fases do desenvolvimento/fase-03/Fase_03_Decisoes_Tecnicas.md.
- README.md, tests/README.md, database/README.md: índice e estado atual.
- tests/evidence/cart-storage-junit.xml e cart-storage-coverage.info: regressão existente.

Sem alterações em models.py, revisões Alembic, dependências, .env, privilégios,
frontend ou documentos originais PDF/XLSX. Sem acesso a bancos corporativos.

## Pendências

- Validação do responsável antes de iniciar a Entrega 8.
- Escolher localmente os dados/senha e executar o bootstrap se desejar uma conta
  administrativa permanente; nenhum segredo foi escolhido automaticamente.
- Persiste o aviso já conhecido de depreciação Starlette TestClient/HTTPX, sem
  falhas e sem troca de dependências nesta entrega.

Não foram implementados gestão de clientes/categorias, status de pedidos, dashboard,
upload ou interfaces administrativas, conforme os limites aprovados.

## Extensão da Fase 4 — Marca (30/11/2026)

POST administrativo de produto exige `brand`; PATCH aceita alteração parcial de `brand`. Espaços são normalizados e marcas existentes são reutilizadas ignorando caixa. Perfis e permissões não mudam.

[Contrato atualizado](../../contrato-marcas.json) · [Regras, marcas e evidências](../../marcas.html).
