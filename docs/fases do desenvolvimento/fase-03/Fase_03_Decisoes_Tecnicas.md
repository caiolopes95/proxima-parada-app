# Fase 03 — Decisões técnicas e contratos iniciais

Data: 12/11/2026. Atualização: 13/11/2026. Entrega 1 de 8.

Situação: Entrega 1 e documentação técnica aprovadas pelo responsável, incluindo
JWT em memória, refresh opaco HttpOnly, PyJWT, argon2-cffi, CSRF e Idempotency-Key
com unicidade por usuário e tratamento seguro de concorrência. A Entrega 2 avançou,
mediante autorizações específicas, até provisionamento, modelos e migração inicial.
O estado implementado e as validações estão no relatório
`Fase_03_Modelos_e_Migracoes.md`; seções anteriores registram o histórico
de decisões e pendências de cada etapa. A importação oficial foi posteriormente
autorizada e concluída; ver `Fase_03_Importacao_Catalogo.md`. Após aprovação do
encerramento da Entrega 2, a API pública da Entrega 3 foi autorizada e implementada,
incluindo testes automatizados específicos solicitados pelo responsável. A Entrega 3
foi encerrada por aprovação e a Entrega 4 foi autorizada e implementada.
Contratos de contas, ajuste mínimo de permissão e evidências atuais:
`Fase_03_API_Autenticacao_e_Contas.md`. Entrega 4 encerrada por aprovação.
As Entregas 5 (incluindo localStorage) e 6 foram aprovadas e encerradas.
A Entrega 7 foi autorizada e implementada, aguardando validação final.
Estado, contratos e evidências atuais: `Fase_03_API_Administracao.md`.
Entrega 8 não iniciada. Seções históricas abaixo mantêm o contexto de cada etapa.

## 1. Referências e limites

- `../fase-01/Fase_01_Planejamento_Arquitetura_QA.md`: arquitetura e separação entre fases.
- `../fase-02/Fase_02_Planejamento_Funcional.md`: escopo funcional.
- `Proxima_Parada_Catalogo_36_Produtos.xlsx`: catálogo mestre, abas Catalogo e Guia e categorias.
- Decisões explícitas do responsável na aprovação da Entrega 1.

Os PDFs e a planilha permanecem intactos. Execução local, inicialmente sem Docker.
Não haverá pagamento real, marketplace, gestão de clientes, dashboard analítico,
cancelamento de pedidos ou alteração administrativa de status. Automação, plano
formal de QA, CI/CD, carga e observabilidade pertencem à Fase 04.

## 2. Decisões confirmadas

| Tema | Decisão aprovada |
| --- | --- |
| Banco | PostgreSQL 17, único SGBD; reutilizar banco local existente `proxima_parada`, sem criar duplicata |
| Isolamento | Apenas instância local localhost:5432 e banco do projeto; novas conexões/alterações exigem aprovação; bancos e credenciais corporativos excluídos |
| Driver | Psycopg 3, dialeto SQLAlchemy `postgresql+psycopg` |
| Stack | React, JavaScript, Vite, Tailwind, Python 3.12, FastAPI, SQLAlchemy e Alembic |
| Autenticação | JWT de acesso por 30 minutos; refresh token por 7 dias, com rotação, revogação no logout e armazenamento seguro |
| Senhas | Argon2id; nenhuma senha em texto puro persistida ou registrada em logs |
| Primeiro ADMIN | Script local, sem credenciais fixas e sem cadastro público de administradores |
| Carrinho | Persistência em localStorage; servidor valida preços e estoque |
| Produto | Estoque único por SKU; escolha de cor quando aplicável; tamanho fixado pelo produto |
| CEP | ViaCEP, timeout de 5 segundos; preenchimento manual se indisponível |
| Pagamentos | Apenas simulação, sem processamento financeiro real |
| Imagens | Placeholders locais enquanto imagens definitivas não existirem |
| API de desenvolvimento | Swagger e OpenAPI habilitados no ambiente de desenvolvimento |

As decisões posteriores prevalecem sobre o exemplo SQLite do esqueleto. Nenhuma
configuração será trocada nesta entrega.

## 3. Estado observado e diferenças a resolver

- Frontend já possui React/Vite/Tailwind, `package-lock.json`, `node_modules` e `.env`.
  A interface é somente uma mensagem inicial; não há roteamento ou integração HTTP.
- Backend possui `.venv` com FastAPI, Uvicorn, SQLAlchemy, Alembic e python-dotenv.
  Não há endpoints, modelos ou revisões. Swagger/OpenAPI estão desabilitados.
- `backend/.env` e `.env.example` ainda usam SQLite. O código da aplicação não
  abre conexão na inicialização. O Alembic tem `target_metadata = None`.
- Psycopg 3 ainda não foi identificado entre as dependências instaladas.
- Na análise anterior, Node.js 26.13.1 e Python 3.12.6 estavam disponíveis;
  o serviço Windows `postgresql-x64-17` estava em execução. Isso não confirma
  versão efetiva do servidor, credenciais, autorização ou capacidade de criar banco.
- O README da raiz ainda declara dependências não instaladas; será atualizado
  quando a preparação correspondente for executada.
- Não foi encontrada pasta `.git` nesta raiz. Nenhuma inicialização ou publicação
  de repositório faz parte desta entrega.
- Protótipos azuis de oito telas citados na Fase 02 não estão em `docs/`.
  A identidade visual textual continua como referência; fidelidade aos protótipos
  dependerá de sua disponibilidade. Placeholders resolvem a ausência das imagens
  de produtos, mas não substituem a referência de layout.

## 4. Catálogo e transformação dos dados

A conferência da planilha identificou 36 SKUs únicos, 13 colunas preenchidas,
5 categorias, 4 produtos com estoque zero e 7 com estoque entre 1 e 3.
Quantidades: Malas 5; Mochilas 5; Almofadas 4; Carteiras 5; Acessórios 17.
Todos estão ativos; ativo e disponível são conceitos independentes.

Proposta de importação futura:

- Preservar SKU, textos, categoria, tipo, tamanho, capacidade, preço e estoque.
- Separar as cores pelo delimitador `;`, removendo apenas espaços nas extremidades.
- Tratar capacidade `—` como ausência (`null`); conservar as demais capacidades
  como texto, inclusive litros, mL, mAh e `4 frascos de 60 mL`.
- Usar Decimal no backend e NUMERIC(12,2) no banco; BRL é a moeda única.
- Manter categoria do menu separada de tipo. Máscaras continuam em Almofadas;
  doleira continua em Carteiras, conforme a fonte mestre.
- Manter características como texto nesta versão; não criar filtros novos.
- Conservar o nome `.webp` previsto; resolver imagem ausente para placeholder local.
- Importação inicial deve rejeitar SKU duplicado e dados inválidos antes da escrita.
  Uma nova execução não poderá sobrescrever estoque/preços já alterados na loja:
  interromper se houver conflito e exigir decisão explícita sobre a carga.

Não serão criadas variantes de estoque nem novos produtos a partir das cores.

## 5. Modelagem relacional proposta

IDs internos: BIGINT gerado pelo banco. Datas: TIMESTAMPTZ em UTC; exibição local
é responsabilidade da interface. Chaves estrangeiras e restrições acompanham as
migrações. Nomes abaixo são proposta de implementação, não tabelas existentes.

| Entidade | Campos e restrições principais |
| --- | --- |
| `users` | id, first_name, last_name, email normalizado e único, cpf como texto de 11 dígitos, password_hash, role CLIENTE/ADMIN, created_at, updated_at |
| `user_addresses` | id, user_id único, postal_code, street, neighborhood, city, state, number como texto, complement opcional; endereço de cadastro único, sem gestão de múltiplos endereços |
| `categories` | id, name único; cinco categorias iniciais, sem módulo administrativo de categorias |
| `products` | id, sku único e estável, name, category_id, product_type, description, price NUMERIC(12,2), size, capacity opcional, stock inteiro, is_active, image_filename, characteristics, created_at, updated_at |
| `product_colors` | id, product_id, name; unicidade por produto e nome; sem preço ou estoque próprios |
| `auth_sessions` | id UUID, user_id, created_at, expires_at, revoked_at opcional; família da sessão e limite absoluto de sete dias |
| `refresh_tokens` | id UUID, session_id, token_hash único, created_at, expires_at, used_at, revoked_at, replaced_by_id opcionais; preservar token consumido para detectar reutilização |
| `orders` | id, user_id NOT NULL, idempotency_key UUID NOT NULL, request_fingerprint NOT NULL, UNIQUE(user_id, idempotency_key), status fixo Concluído, payment_method PIX/BOLETO/CREDIT_CARD, subtotal, shipping_total zero, total, snapshot dos dados essenciais do comprador/endereço, created_at |
| `order_items` | id, order_id, product_id, snapshot de SKU/nome/cor/tamanho, unit_price, quantity, line_total |

Regras de integridade propostas:

- Preço maior que zero, estoque não negativo, quantidade positiva; totais não negativos.
- E-mail único sem distinção de caixa. CPF validado por formato e dígitos verificadores;
  unicidade de CPF não será imposta, pois não consta como requisito.
- CLIENTE precisa de todos os campos obrigatórios do cadastro. O ADMIN técnico
  criado por script pode não ter CPF/endereço; essa exceção deve ficar restrita ao script.
- Senhas com mínimo de oito caracteres, maiúscula, minúscula e número.
- Produto é desativado, sem exclusão física; histórico conserva snapshots mesmo
  após alteração de nome, cor, preço ou disponibilidade.
- Cor selecionada deve pertencer ao produto. Uma única cor pode ser preenchida
  automaticamente. Tamanho é informativo e não é selecionável.
- Carrinho não terá tabela: localStorage guarda somente product_id, cor e quantidade,
  em formato versionado. Dados de autenticação, CPF e endereço não ficam nele.
- Não haverá tabela de transações financeiras nem campos de cartão.

### Consistência da confirmação

O servidor carrega produtos e bloqueia as linhas envolvidas em ordem de ID dentro
de uma transação PostgreSQL. Revalida produto ativo, cor e estoque, consulta preço
atual, calcula totais, grava pedido/itens e baixa estoque. Qualquer falha desfaz a
operação inteira. Não existe reserva no carrinho. Em duas compras da última unidade,
somente uma pode concluir. Ajustes administrativos também precisam preservar
estoque não negativo e respeitar a concorrência da confirmação.

### Idempotência por usuário e concorrência

`Idempotency-Key` é obrigatória no POST de pedido e deve ser UUID válido; ausência
ou formato inválido retorna 422. O usuário vem da sessão, nunca do body.
A constraint PostgreSQL `uq_orders_user_id_idempotency_key` será definida como
`UNIQUE (user_id, idempotency_key)`, com ambas as colunas NOT NULL. A chave não é
global: usuários distintos podem usar o mesmo UUID. A verificação na API não
substitui a restrição no banco.

O fingerprint é SHA-256 de representação canônica e versionada dos dados validados:
itens consolidados por produto/cor e ordenados de forma estável, quantidades,
endereço normalizado e método de pagamento. Campos opcionais equivalentes recebem
representação única. Preços atuais do catálogo e timestamps ficam fora do hash,
pois podem mudar entre tentativas da mesma compra. Não registrar o body em logs.

Fluxo proposto em transação READ COMMITTED:

1. Validar autenticação, chave e dados; calcular fingerprint.
2. Obter `pg_advisory_xact_lock` para chave de 64 bits derivada deterministicamente
   do par usuário/UUID. Todas as criações usam esse protocolo. Colisões do hash
   apenas serializam pares diferentes; unicidade e consulta usam o par completo.
3. Após obter o lock, consultar o pedido pelo par. Mesmo fingerprint retorna 200
   com o pedido persistido, sem revalidar estoque/preço atual e sem nova baixa.
   Conteúdo diferente retorna 409, código `IDEMPOTENCY_KEY_REUSED`.
4. Se não existir, bloquear produtos em ordem de ID e confirmar a compra. Gravar
   pedido, itens, chave, fingerprint e baixa na mesma transação; retornar 201
   somente após commit.
5. Requisições simultâneas do mesmo par aguardam o lock e, após commit, recuperam
   o mesmo pedido ou recebem 409 conforme o conteúdo. Se a primeira fizer rollback,
   não restam chave ou baixa e a seguinte pode criar normalmente.

A constraint única é a defesa final: violação especificamente dessa constraint
exige rollback integral, inclusive estoque, antes de consultar o pedido em nova
transação e comparar fingerprint. Não continuar em transação abortada nem tratar
outra falha de integridade como replay. Timeout de lock/falha transitória retorna
503 com código `ORDER_RETRYABLE`, sem efeitos parciais; repetir com a mesma chave.
Resposta perdida depois do commit é recuperável pelo mesmo par e conteúdo.

O frontend gera uma chave por confirmação lógica e a conserva nas repetições.
Resultado incerto não permite gerar outra chave automaticamente. Antes de alterar
itens/endereço/método e iniciar nova confirmação, resolver a tentativa anterior.
Não apagar carrinho em erro ou incerteza. Chave e fingerprint permanecem junto ao
histórico, sem expiração que permita duplicação futura. Não há nova etapa de compra.

## 6. Autenticação e armazenamento seguro — proposta detalhada

- Bibliotecas aprovadas: PyJWT para JWT e argon2-cffi para Argon2id; Psycopg 3
  com extra binary para instalação no venv sem compiladores administrativos.
  Não foram instaladas ou adicionadas aos manifests nesta entrega.
- JWT de acesso: expiração de 30 minutos; claims sub, sid, jti, iat, exp, iss e aud.
  Assinatura HS256 com segredo aleatório exclusivo em ambiente; algoritmo aceito
  fixo no servidor. Nunca aceitar algoritmo indicado pelo cliente sem validação.
- Token de acesso fica apenas na memória do frontend e segue no header
  Authorization: Bearer. Ao recarregar a página, renovar acesso usando o refresh.
- Refresh token aprovado: valor opaco criptograficamente aleatório, não um JWT;
  validade máxima de sete dias desde o login/cadastro, sem janela deslizante.
  Guardar no banco somente digest SHA-256 do token de alta entropia, nunca seu valor.
- Cookie refresh HttpOnly, SameSite=Lax, sem Domain e Path=/api/v1/auth.
  Secure obrigatório em HTTPS; somente no desenvolvimento HTTP em loopback
  poderá ser desabilitado por configuração explícita.
- Cookies não contêm senha ou dados pessoais. Refresh não aparece no JSON.
  Respostas de autenticação usam Cache-Control: no-store.
- Cada refresh consome o token antigo e emite outro em transação com bloqueio.
  Reutilização de token consumido revoga a família da sessão e retorna 401.
  O frontend serializa renovações, inclusive entre abas, para evitar concorrência
  legítima ser interpretada como reutilização.
- Logout revoga sessão e refresh tokens e limpa o cookie. APIs autenticadas validam
  também sessão ativa pelo sid; assim o JWT já emitido perde acesso após logout,
  mesmo antes dos 30 minutos. Papel ADMIN é conferido no servidor pelo usuário atual.
- Como refresh/logout usam cookie, validar Origin contra allowlist exata e exigir
  header customizado X-CSRF-Protection: 1. Negar origem ausente ou não autorizada
  nesses fluxos do navegador. Não colocar segredos nesse header.
- Desenvolvimento padronizado em localhost para frontend e API, evitando mistura
  com 127.0.0.1 nos cookies. CORS permite apenas a origem configurada do Vite,
  com credentials e headers necessários; sem wildcard com credenciais.
- Argon2id com salt aleatório por senha e parâmetros no hash codificado. Ponto de
  partida: memória 19 MiB, duas iterações e paralelismo 1; confirmar custo local
  antes de implementar. Verificar necessidade de rehash no login.

O script local do primeiro ADMIN solicita e-mail, nome e senha com entrada oculta,
valida a senha e gera o hash. Não recebe senha em argumento de linha de comando,
não imprime segredos, não promove conta existente silenciosamente e interrompe
se já houver ADMIN. Não cria endpoint de bootstrap. Sem senha padrão em seeds.

### Renovação em múltiplas abas

- Cada aba mantém JWT apenas em memória; o cookie HttpOnly é compartilhado na
  mesma origem. Não persistir tokens em localStorage, sessionStorage, IndexedDB,
  URLs ou logs. localStorage continua reservado ao carrinho.
- Dentro de cada aba, todas as chamadas aguardam uma única promessa de refresh.
  Entre abas, usar lock exclusivo da Web Locks API, com nome fixo da aplicação,
  antes de chamar refresh. Login e logout também participam da coordenação para
  não disputar cookie com uma rotação.
- BroadcastChannel da mesma origem comunica geração, sid e eventos de sessão.
  Pode distribuir acesso JWT e expiração somente em mensagens transitórias em
  memória, nunca refresh. Ao obter o lock, a aba verifica se já recebeu acesso
  válido da mesma sessão enquanto aguardava e evita renovação redundante.
- Aba recém-aberta que perdeu a mensagem pode renovar sob o lock com o cookie
  mais recente. Nunca executar duas chamadas de refresh simultâneas pelo frontend
  suportado. Mensagens/resultados antigos não podem restaurar sessão encerrada
  ou substituir a de outro usuário após novo login; validar geração e sid.
- Logout notifica todas as abas, que limpam acesso/estado de conta e preservam
  carrinho. Operações antigas são invalidadas e suas respostas ignoradas.
- O navegador libera lock de aba encerrada. Aba suspensa pode reter o lock:
  limitar espera e exibir recuperação, sem ignorar lock para renovar em paralelo.
  Verificar suporte a Web Locks/BroadcastChannel no navegador local. Sem suporte,
  informar limitação e exigir login em vez de fallback inseguro por localStorage.

### Falhas de refresh e prevenção de loops

- No carregamento, tentar recuperar sessão no máximo uma vez, sob coordenação.
  Refresh ausente/inválido/expirado/reutilizado retorna 401: limpar acesso e estado
  de conta, notificar abas e exigir login apenas para ações protegidas. Navegação
  pública e carrinho continuam disponíveis.
- Expiração ou 401 de API protegida admite uma renovação coordenada; repetir a
  requisição original no máximo uma vez após obter acesso. Novo 401 encerra o
  fluxo e exige login. POST de pedido conserva body e Idempotency-Key na repetição.
- Login, cadastro, refresh e logout ficam fora do interceptor de renovação.
  Seus erros não chamam refresh recursivamente. 403 de permissão/CSRF não dispara
  refresh; mostrar erro correspondente. Não tratar qualquer erro como expiração.
- Rede, timeout ou 5xx no refresh podem ocorrer após a rotação ter sido confirmada
  no servidor. Não repetir refresh automaticamente nem reutilizar token antigo.
  Suspender ações protegidas, descartar JWT em memória e solicitar login explícito
  após recuperar conexão, preservando carrinho. Não afirmar revogação da sessão
  no servidor: ela pode permanecer ativa até expirar ou ser revogada.
- Falha terminal/resultado incerto é comunicado às abas. Encerrar timers e filas
  pendentes; impedir novas tentativas automáticas até login explícito, evitando
  ciclos de refresh, 401 e redirecionamentos. Ao entrar novamente, reiniciar o
  estado coordenado; não reenviar automaticamente compras pendentes.
- Logout limpa estado local imediatamente, invalida resultados antigos e coordena
  sua chamada com eventual refresh em andamento. Se a chamada falhar, informar
  que revogação não foi confirmada, sem declarar logout seguro concluído ou
  reiniciar bootstrap automático. Não persistir credenciais para recuperar a falha.

## 7. Convenções dos contratos de API propostos

- Prefixo `/api/v1`, JSON em snake_case; IDs numéricos e datas ISO 8601 UTC.
- Preços/totais enviados como strings decimais com duas casas, por exemplo "199.90".
- Listagens: `{ "items": [], "total": 0, "page": 1, "page_size": 20 }`;
  page >= 1, page_size de 1 a 100. Ordenações usam ID como desempate.
- Erros: `{ "error": { "code": "...", "message": "...", "fields": [] } }`.
  Cada item de fields identifica campo e mensagem, sem ecoar senha/token.
- 400 para solicitação malformada; 401 para credencial ausente/inválida/expirada;
  403 para falta de permissão; 404 para recurso inexistente; 409 para conflito;
  422 para validação de campos. Pedido de outro cliente responde 404 para não
  revelar sua existência. Erros internos não expõem SQL, conexão ou stack trace.
- Cadastro público rejeita campos role, is_admin e similares; não os ignora.
- Swagger em `/docs`, OpenAPI em `/openapi.json`, apenas em desenvolvimento.
  Isso será configurado posteriormente; nada foi habilitado nesta entrega.

### Catálogo público

| Método e caminho | Entrada | Saída/comportamento |
| --- | --- | --- |
| GET /categories | — | Lista de id/name das cinco categorias |
| GET /products | q, category_id, price_min, price_max, size, sort, page, page_size | Produtos ativos, incluindo esgotados; busca por nome/categoria/descrição sem distinção de caixa; filtros combinados |
| GET /products/{id} | id | Detalhe ativo ou 404; cores, tamanho, capacidade, características e disponibilidade |

sort: price_asc, price_desc, name_asc ou name_desc; padrão name_asc. Limites de
preço inclusivos; price_min maior que price_max é 422. Pesquisa sem sugestões.
Ausência de resultados devolve 200 com items vazio. Acentos não recebem regra nova.

Produto público: id, sku, name, category {id,name}, product_type, description,
price, size, capacity, colors (lista de nomes), stock, availability
(AVAILABLE/LOW_STOCK/OUT_OF_STOCK), image_url e characteristics.
LOW_STOCK representa 1–3; OUT_OF_STOCK representa zero. image_url aponta a
arquivo local ou placeholder. Valores de size vêm dos produtos da categoria,
sem homogeneizar "Compacta" e "Compacto" automaticamente.

Home seleciona cards uma vez por carregamento e mantém a seleção enquanto a
página estiver visível. Não se propõe endpoint exclusivo para banners ou destaques.
Quantidade de cards e composição visual serão definidas na entrega de catálogo.

### Conta e sessão

| Método e caminho | Entrada | Saída |
| --- | --- | --- |
| POST /auth/register | first_name, last_name, email, cpf, password, address | 201, usuário público + access_token, token_type bearer, expires_in 1800; cookie refresh; e-mail duplicado 409 |
| POST /auth/login | email, password | 200 com mesmo envelope de sessão; falha genérica 401 |
| POST /auth/refresh | Cookie refresh e proteção CSRF; sem token no body | 200 com novo acesso e cookie rotacionado; inválido/expirado/reutilizado 401 |
| POST /auth/logout | Cookie refresh e proteção CSRF | 204, revoga sessão e limpa cookie; ausência de sessão também limpa cookie |
| GET /auth/me | Bearer | 200 com id, first_name, last_name, email, role e endereço cadastrado; sem hash/token/CPF na resposta |
| PATCH /auth/me | Bearer; first_name, last_name, email ou cpf | Perfil próprio atualizado; 409 para e-mail duplicado; papel e senha não editáveis nesta rota |
| GET /addresses | Bearer | Lista de zero ou um endereço próprio |
| POST /addresses | Bearer; endereço completo | 201; 409 se já existir endereço para a conta |
| GET /addresses/{id} | Bearer | Endereço próprio; 404 para inexistente ou de outro usuário |
| PATCH /addresses/{id} | Bearer; campos parciais | Endereço próprio atualizado; permite remover complemento |
| DELETE /addresses/{id} | Bearer | 204; não altera usuários, pedidos ou endereços alheios |

address: postal_code (8 dígitos), street, neighborhood, city, state (UF), number,
complement opcional. O escopo adicional autorizado na Entrega 4 inclui edição do
perfil e CRUD do endereço único, preservando a modelagem aprovada. Recuperação e
troca de senha, confirmação de e-mail e múltiplos endereços continuam fora do escopo.
Dados de desenvolvimento permanecem fictícios.

### CEP

Proposta: GET /postal-codes/{postal_code}, público, chama ViaCEP no backend com
timeout total de cinco segundos. Resposta 200 com campos de endereço retornados;
422 para formato inválido, 404 para CEP não encontrado e 503 para indisponibilidade,
timeout ou resposta externa inválida. Não expor o corpo bruto de erro externo.
Campos ausentes permanecem vazios e editáveis. Falha externa não bloqueia
cadastro/checkout se todos os campos obrigatórios forem preenchidos manualmente.
A confirmação de cadastro/pedido não depende de nova consulta bem-sucedida ao ViaCEP.

### Pedidos do cliente

| Método e caminho | Entrada | Saída/comportamento |
| --- | --- | --- |
| POST /orders | Bearer; items [{product_id,color,quantity}], address, payment_method; Idempotency-Key UUID obrigatória | 201 na criação; 200 no replay equivalente; 409 para chave reutilizada com conteúdo diferente, estoque insuficiente ou produto indisponível; 422 para dados/chave inválidos; 503 para falha transitória recuperável |
| GET /orders | Bearer; page/page_size | Somente pedidos do cliente, mais recentes primeiro |
| GET /orders/{id} | Bearer | Pedido próprio com snapshots, itens, endereço, totais e status |

O servidor não aceita preço, total, user_id, status ou estoque como fonte do pedido.
Itens repetidos com mesma combinação produto/cor são consolidados; disponibilidade
é validada pela soma de todas as cores do mesmo produto. color deve ser uma opção
válida; quando houver somente uma, pode ser inferida; tamanho não vem na requisição.
Carrinho só é esvaziado após confirmação bem-sucedida. Pagamento exige apenas
seleção do método simulado, sem número/CVV/cartão real, cobrança ou webhook.

### Administração (Bearer de ADMIN obrigatório em todas as rotas)

| Método e caminho | Entrada | Saída/comportamento |
| --- | --- | --- |
| GET /admin/products | page/page_size | Produtos ativos e inativos, com estoque e atributos |
| POST /admin/products | Dados comerciais, SKU, categoria existente, cores e estoque inicial | 201; SKU duplicado 409 |
| PATCH /admin/products/{id} | Campos comerciais, cores, image_filename e is_active | 200; SKU permanece estável; estoque tem rota própria |
| PATCH /admin/products/{id}/stock | stock inteiro >= 0 | 200 com saldo final; atualização transacional |
| GET /admin/orders | page/page_size | Consulta de pedidos de todos os clientes |
| GET /admin/orders/{id} | id | Detalhes históricos do pedido |

Desativação usa is_active=false; não existe DELETE de produto. Nenhuma rota
administra clientes, promove papéis ou altera status de pedidos. Imagens usam
nomes de arquivos locais validados, sem caminhos arbitrários; não haverá upload
ou serviço externo de imagens nesta versão. Respostas administrativas não incluem
hashes ou tokens de autenticação.

Atualização da Entrega 7: as seis operações desta tabela foram implementadas sem
mudança de contrato ou estrutura. Estoque é definido por contagem absoluta, inteiro
entre zero e 2147483647. Edição e ajuste usam lock de produto compatível com checkout;
desativação preserva FKs e snapshots históricos. Primeiro ADMIN continua por script
local interativo, agora com confirmação oculta e recusa de fallback com eco.
Nenhum ADMIN permanente foi criado. Regressão: 378 testes Python e 52 JavaScript
aprovados; detalhes no [relatório](Fase_03_API_Administracao.md).

## 8. Plano detalhado da Entrega 2 — somente após aprovação

### 8.1 Descobertas, evidências e mudança de destino

O planejamento passa a aproveitar `localhost:5432/proxima_parada` e o usuário
existente `proxima_parada_app`. A criação de `proxima_parada_dev` foi cancelada;
não renomear banco nem criar outro usuário de aplicação.

**Observado diretamente pelo agente na inspeção anterior:** binários PostgreSQL
17.11 em `C:\Program Files\PostgreSQL\17`, serviço `postgresql-x64-17` ativo,
dados em `C:\Program Files\PostgreSQL\17\data`, porta 5432 e processo postgres.
psql, pg_isready, createdb, createuser e pg_ctl estão disponíveis fora do PATH.
`listen_addresses = '*'` é ponto de segurança a revisar, sem alteração nesta etapa;
isso isoladamente não comprova acesso remoto efetivo.

Uma tentativa anteriormente autorizada em localhost:5432/postgres, usuário postgres,
falhou com `fe_sendauth: no password supplied`. Nenhuma consulta foi executada.
O erro significa senha ausente, não comprova senha incorreta. Essa autorização
foi para uma tentativa, já encerrada, e não autoriza novas conexões.

**Confirmado pelo responsável no DBeaver, sem reinspeção do agente:**

| Informação relatada | Resultado |
| --- | --- |
| Instância local | PostgreSQL 17.11 em localhost:5432 |
| Banco do projeto | proxima_parada |
| Usuário da aplicação | proxima_parada_app |
| Proprietário do banco | postgres |
| Atributos de app | Não superusuário, sem CREATEDB ou CREATEROLE |
| information_schema.tables | Nenhuma tabela visível na consulta realizada com app |
| Credencial app | DBeaver conecta com senha salva; senha não lembrada |
| Credencial administrativa | Senha de postgres não lembrada |

Não foi aberto o DBeaver nem acessado seu armazenamento de credenciais. Não
extrair/exportar senhas ou examinar conexões corporativas. Senha salva funcional
não significa que o backend tenha acesso à credencial.

Resultado vazio de information_schema.tables não comprova banco vazio: a view
mostra apenas tabelas/views acessíveis ao usuário, e o filtro da consulta também
precisa ser conhecido. Não comprova ausência de objetos de outros proprietários,
sequências, funções ou dados. Dono do banco e donos dos objetos podem ser distintos.

### 8.2 Verificações adicionais — leitura futura, sujeita a autorização

1. Confirmar current_database(), current_user, session_user, versão, endereço e
   porta do servidor na conexão localhost:5432/proxima_parada. Exigir loopback,
   sem conexão remota, túnel, proxy ou uso de credenciais corporativas.
2. Confirmar com o responsável exclusividade do banco e papel para este projeto;
   não inferir exclusividade pelo nome nem enumerar outros bancos para investigá-la.
3. Inventariar metadados de schemas, tabelas, partições, views, sequências, funções,
   extensões e respectivos proprietários no banco alvo (pg_namespace, pg_class,
   pg_proc e pg_extension), sem ler registros desconhecidos. Verificar eventual
   alembic_version e conflitos de nomes; acesso administrativo pode ser necessário
   para completar o diagnóstico. Objetos inesperados exigem interrupção e revisão.
4. Conferir encoding, collation, timezone, search_path e schema pretendido, sem
   presumir que public esteja vazio ou disponível para criação segura.
5. Conferir privilégios efetivos de app: CONNECT/CREATE/TEMP no banco, USAGE/CREATE
   em schemas, DML e sequências, ownerships, privilégios padrão, funções SECURITY
   DEFINER acessíveis e memberships diretas/indiretas, incluindo INHERIT e SET ROLE.
   Ausência de SUPERUSER/CREATEDB/CREATEROLE não exclui poderes herdados.
6. Confirmar existência, origem e privilégios de proxima_parada_owner antes de propor
   criação. Não recriar, reutilizar ou redefinir credencial automaticamente.
7. Após recuperação autorizada do acesso administrativo, confirmar privilégios do
   administrador e dependências do papel app. Não consultar hashes de senha ou pg_authid.
8. Definir backup recuperável antes de DDL futuro. Se houver objetos/dados, preservar
   o estado e submeter plano específico; não limpar, recriar ou sobrescrever conteúdo.

As consultas acima são planejamento, não foram executadas nesta atualização.
O responsável pode realizar verificações manuais na conexão local identificada
após aprovação; o agente não utilizará a conexão salva do DBeaver.

### 8.3 Migrações com privilégios mínimos — proposta revisada

- Reutilizar proxima_parada_app para runtime e manter usuário distinto para Alembic.
  Criar proxima_parada_owner apenas após confirmar ausência e obter aprovação.
- Manter inicialmente postgres como proprietário do banco existente. Não é
  necessário transferir o banco inteiro para separar migrações e execução.
- Administrador local provisiona schema exclusivo no banco proxima_parada, com
  owner proxima_parada_owner. Owner recebe CONNECT e propriedade/DDL nesse schema;
  não precisa de CREATE no banco se o administrador já criar o schema.
- Owner sem SUPERUSER, CREATEDB, CREATEROLE, REPLICATION ou BYPASSRLS. App sem
  associação ao owner, sem propriedade, CREATE no schema ou acesso ao controle Alembic.
- App recebe CONNECT, USAGE e DML apenas nos objetos necessários, além de USAGE
  nas sequências exigidas. Privilégios padrão seguem o papel que realmente cria
  os objetos; alembic_version deve ficar fora das concessões de runtime.
- Verificar grants via PUBLIC e memberships antes de afirmar isolamento efetivo.
  Papéis são objetos do cluster: o nome exclusivo não os confina a um banco.
- Toda concessão/revogação futura será apresentada para aprovação e limitada ao
  projeto; não alterar outros bancos, papéis compartilhados ou configurações globais.
- Credenciais runtime/migrações distintas; nunca usar postgres no runtime ou
  entregar à aplicação a senha do owner. Nenhuma credencial em código ou logs.

Se as permissões impedirem a separação, apresentar impedimento e alternativa
para aprovação. A simplificação possível é reutilizar app nas migrações com
propriedade apenas do schema do projeto, reconhecendo capacidade de DDL e menor
isolamento. Não promover o usuário nem criar duplicatas automaticamente. Falta
de senha administrativa não justifica ampliar privilégios de app.

### 8.4 Recuperação de acesso local — alternativas não executadas

Senha administrativa e senha app são problemas distintos. A sessão app salva não
concede administração. Nenhuma senha deve ser compartilhada no chat, extraída do
DBeaver ou procurada entre credenciais corporativas.

| Alternativa | Condições e limites |
| --- | --- |
| Registro/cofre pessoal autorizado do responsável | Consultar apenas o registro da instalação local e digitar senha diretamente no ambiente local |
| Sessão administrativa local já autenticada ou administrador local autorizado | Confirmar destino e privilégios; eventual nova senha via prompt seguro exige aprovação específica; não presumir existência da sessão |
| Autenticação integrada local já configurada | Verificar se está disponível e autorizada; não habilitar mapeamentos nem presumir privilégio SQL por ser administrador Windows |
| Recuperação assistida com autenticação temporária restrita | Último recurso; plano e aprovação separados para configuração/credenciais, permissões Windows necessárias e janela controlada |

No último caso, avaliar apenas regra limitada a loopback, usuário postgres e banco
de manutenção especificamente autorizado, nunca trust amplo/remoto. Mesmo uma
exceção local permite processos locais assumirem esse usuário e exige supervisão.
No Windows, mudanças em pg_hba.conf afetam novas conexões imediatamente; não
presumir que dependam de reinício. Planejar confirmação do arquivo efetivo, cópia
segura, ordem das regras, restauração imediata, validação da autenticação por senha
e encerramento das sessões de recuperação. Nenhuma regra ou comando de reset
será aplicado nesta etapa. Não modificar listen_addresses junto com a recuperação.

Não reinstalar PostgreSQL, reinicializar o diretório de dados ou apagar o banco
para contornar senha esquecida. Se necessário, recorrer à assistência local autorizada.

Depois de recuperar administração, uma rotação aprovada da senha app permitiria
configurar nova credencial no ambiente do projeto e na conexão local do responsável.
Confirmar consumidores antes: isso afeta novas conexões que ainda usem a senha
antiga. Uma sessão app autenticada pode eventualmente permitir trocar a própria
senha, conforme política do servidor, mas também exige aprovação e não resolve
o acesso administrativo ou o provisionamento do papel de migrações.

### 8.5 Continuação e arquivos futuros — somente após aprovação

1. Autorizar inspeção de leitura em proxima_parada e concluir inventário/privilégios.
2. Escolher e aprovar recuperação administrativa e, separadamente, acesso app.
3. Aprovar criação/configuração do papel de migrações, schema e grants mínimos.
   Não executar CREATE DATABASE nem CREATE ROLE para proxima_parada_app.
4. Autorizar Psycopg 3 somente no venv, conexão SQLAlchemy/Alembic, migrações e
   importação transacional dos 36 produtos sem sobrescrever dados existentes.
5. Conferir destino, migrações, permissões e catálogo; submeter conclusão da Entrega 2
   antes da próxima entrega, sem iniciar Fase 04.

Arquivos previstos na continuação: backend/requirements.txt, .env.example e .env
local não versionado, conexão/modelos do backend, ambiente e revisões Alembic,
procedimento em database/ e README. URLs usarão postgresql+psycopg, banco
proxima_parada e credenciais separadas. O exemplo SQLite ainda não foi alterado.
Nesta etapa, somente este Markdown muda; código, dependências, credenciais,
configurações, banco, PDFs e planilha permanecem preservados.



## 9. Pendências para validação

### Atualização: provisionamento autorizado e executado em 13/11/2026

Esta atualização substitui as pendências de criação do owner/schema acima; não
autoriza tabelas, migrações ou importação. Foram usados somente localhost:5432 e
o banco proxima_parada, com autenticação administrativa pelo pgpass.conf existente.

Antes das revogações, aclexplode confirmou CREATE em public concedido diretamente
a proxima_parada_app por pg_database_owner e TEMPORARY no banco concedido a PUBLIC
por postgres. Foram executados em uma transação:

- Criação de proxima_parada_owner com LOGIN, sem SUPERUSER, CREATEDB, CREATEROLE,
  REPLICATION ou BYPASSRLS; credencial aleatória, armazenada somente no .env local
  ignorado pelo Git, sem senha fixa no código ou neste documento.
- Criação do schema proxima_parada, de propriedade do novo owner.
- CONNECT para owner/app e USAGE no schema para app.
- Revogação do CREATE explícito de app em public.
- Revogação de TEMPORARY de PUBLIC apenas no banco proxima_parada, eliminando a
  capacidade herdada de criar objetos temporários sem alterar outros bancos.

O banco continua de propriedade de postgres. Nenhuma associação entre papéis foi
criada. PUBLIC conserva CONNECT no banco e USAGE em public; essas permissões não
concedem criação de objetos e não foram modificadas. Não foram concedidos DML ou
privilégios padrão sobre tabelas futuras: concessões específicas serão definidas
quando a criação de tabelas for autorizada, mantendo Alembic fora do runtime.

Validações SQL de leitura confirmaram:

| Privilégio | app | owner |
| --- | --- | --- |
| CONNECT no banco | Sim | Sim |
| CREATE schema no banco | Não | Não |
| TEMPORARY no banco | Não | Não |
| CREATE em public | Não | Não |
| USAGE no schema proxima_parada | Sim | Sim |
| CREATE no schema proxima_parada | Não | Sim |

Também confirmados: zero associações dos dois usuários e zero relações não
sistêmicas (sem tabelas, views ou sequências da aplicação). Login direto do owner
funcionou em 127.0.0.1:5432/proxima_parada, schema proxima_parada e timezone UTC.

Conexões separadas foram configuradas em backend/.env e exemplificadas sem
segredos em backend/.env.example: DATABASE_URL usa app e arquivo pgpass existente;
MIGRATION_DATABASE_URL usa owner. Ambas fixam schema proxima_parada e UTC nas
opções da conexão, sem alterar configurações globais. backend/alembic/env.py passa
a exigir a URL do owner, validar destino local e configurar version_table_schema;
nenhum comando Alembic foi executado e target_metadata permanece None.

Pendência concreta: o pgpass.conf tem entrada compatível com postgres, mas não com
proxima_parada_app. A tentativa de login app via esse arquivo falhou por ausência
de credencial compatível; sua senha não foi alterada e o arquivo não foi modificado.
Os privilégios app foram validados pela sessão administrativa, mas o login direto
da aplicação ainda não foi validado. O responsável deverá acrescentar localmente
a entrada específica localhost:5432:proxima_parada:proxima_parada_app, sem enviar
a senha ao chat, antes dessa validação. Psycopg 3 continua não instalado.

Nenhuma tabela, revisão Alembic, carga de catálogo ou alteração de outro banco foi
executada. Serviços, firewall, PATH e listen_addresses permanecem inalterados.
Os itens anteriores desta seção são planejamento histórico onde esta atualização
registra explicitamente sua conclusão; próximos passos exigem nova autorização.

- Entrega 1 e documentação aprovadas, incluindo JWT em memória, refresh opaco,
  PyJWT, argon2-cffi, CSRF e Idempotency-Key. Validar os detalhamentos desta
  atualização sobre múltiplas abas, falhas de sessão e concorrência no banco.
- Separação de papéis permanece preferencial; alternativa simplificada requer
  impedimento demonstrado e aprovação específica antes da execução.
- A inspeção inicial da Entrega 2 foi realizada; novas conexões, provisionamento,
  recuperação de credenciais, dependências, migrações e código aguardam aprovação.
- Concluir inventário do banco proxima_parada e confirmar exclusividade/ownerships/
  privilégios; resultado vazio de information_schema.tables não prova banco vazio.
- Resolver acesso administrativo e app por procedimento aprovado, sem senhas no chat.
- Confirmar collation e parâmetros finais de Argon2id no ambiente local.
- Disponibilizar protótipos se fidelidade visual a eles for exigida; sua ausência
  não autoriza inventar novas telas ou módulos.

## 10. Referências técnicas consultadas

Atualização de execução — 13/11/2026: Entregas 2–5 aprovadas e encerradas.
Checkout/pedidos da Entrega 6 implementados conforme autorização, incluindo baixa
atômica de estoque e updated_at, frete zero, pagamentos simulados e Concluído.
Preservação dos demais atributos comerciais e da planilha mantida; testes somente
com fixtures próprias. Nenhuma migração/privilégio adicional necessário, revisão
04_auth_address_delete mantida. Regressão: 291 testes Python e 52 JavaScript aprovados.
Detalhes, contratos, cobertura e limitações no
[relatório da Entrega 6](Fase_03_API_Checkout_e_Pedidos.md).
Pendências históricas acima devem ser lidas com os relatórios posteriores de
conclusão; autenticação local e dependências já estão funcionais. A Entrega 6 foi
posteriormente aprovada e a Entrega 7 autorizada e implementada; veja seu relatório.
A validação final da Entrega 7 e a autorização da Entrega 8 permanecem pendentes.

- [PostgreSQL 17: criação de banco](https://www.postgresql.org/docs/17/manage-ag-createdb.html)
- [PostgreSQL 17: CREATE ROLE](https://www.postgresql.org/docs/17/sql-createrole.html)
- [Psycopg: instalação binary](https://www.psycopg.org/install/)
- [SQLAlchemy: dialeto PostgreSQL/Psycopg](https://docs.sqlalchemy.org/en/21/dialects/postgresql.html)
- [OWASP: armazenamento de senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [OWASP: gerenciamento de sessão](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [PostgreSQL 17: visibilidade em information_schema.tables](https://www.postgresql.org/docs/17/infoschema-tables.html)
- [PostgreSQL 17: associações entre papéis](https://www.postgresql.org/docs/17/role-membership.html)
- [PostgreSQL 17: ALTER ROLE](https://www.postgresql.org/docs/17/sql-alterrole.html)
- [PostgreSQL 17: pg_hba.conf e comportamento no Windows](https://www.postgresql.org/docs/17/auth-pg-hba-conf.html)
