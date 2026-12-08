# Fase 03 — Entrega 4: autenticação e contas

Data: 13/11/2026. Entrega 3 encerrada e Entrega 4 autorizada pelo responsável.
Implementação e validação concluídas; aguarda aprovação antes da Entrega 5.

## Escopo e preservação

Contas, sessão, autorização por usuário, perfil e CRUD de endereço. Sem frontend,
carrinho, checkout ou endpoints administrativos. Catálogo de 36 produtos, cinco
categorias e 76 cores preservado, incluindo preços, estoques e demais atributos.
Sem conexão a banco corporativo ou uso de DBeaver. Todas as conexões são ao
PostgreSQL 17 local, localhost:5432/proxima_parada, schema proxima_parada.

O modelo aprovado mantém **um endereço por conta**. Cadastro exige endereço;
a exclusão autorizada pode deixar a conta sem endereço até novo cadastro.
Não foi introduzida gestão de múltiplos endereços nem alterada a unicidade existente.

## Endpoints implementados

Todos usam prefixo /api/v1 e respostas de erro no envelope error/code/message/fields.

| Método e rota | Autenticação/proteção | Comportamento |
| --- | --- | --- |
| POST /auth/register | Origin permitido e X-CSRF-Protection: 1 | Cria somente CLIENTE; 201 com sessão automática e cookie refresh |
| POST /auth/login | Origin permitido e X-CSRF-Protection: 1 | E-mail e senha; 200 com sessão; credenciais inválidas geram 401 genérico |
| POST /auth/refresh | Cookie HttpOnly e CSRF | Rotaciona refresh; 200 com novo acesso e cookie; inválido/expirado/reutilizado retorna 401 e limpa cookie |
| POST /auth/logout | Cookie e CSRF | Revoga sessão/família e limpa cookie; 204, inclusive sem cookie |
| GET /auth/me | Authorization: Bearer | Consulta perfil próprio e endereço, sem CPF/hash/senha |
| PATCH /auth/me | Authorization: Bearer | Atualiza nome/sobrenome/e-mail/CPF próprios; não altera papel ou senha |
| GET /addresses | Authorization: Bearer | Retorna zero ou um endereço da conta |
| POST /addresses | Authorization: Bearer | Cadastra endereço após exclusão; 409 se já houver um |
| GET /addresses/{id} | Authorization: Bearer | Detalhes do endereço próprio |
| PATCH /addresses/{id} | Authorization: Bearer | Atualiza campos e permite complemento null |
| DELETE /addresses/{id} | Authorization: Bearer | Exclui somente o endereço próprio; 204 |
| GET /postal-codes/{postal_code} | Público | Consulta ViaCEP com prazo total de cinco segundos |

IDs devem ser positivos e caber em BIGINT. Endereço alheio/inexistente retorna 404;
autenticação ausente/inválida retorna 401; falta de papel ou CSRF retorna 403.
Falha de banco/política runtime nas contas usa 503 e código ACCOUNT_UNAVAILABLE,
sem expor SQL ou parâmetros.
Não existe parâmetro que permita escolher outro usuário na consulta/edição.

No desenvolvimento, Swagger em /docs e OpenAPI em /openapi.json. O botão Authorize
aceita o JWT de acesso. Nas quatro operações que definem/utilizam refresh cookie,
preencher X-CSRF-Protection com 1; o navegador fornece Origin e gerencia o cookie
HttpOnly. Documentação exportada para docs/openapi_catalogo.json, agora incluindo contas.
Em produção, documentação continua desabilitada.

## Validação de dados e exemplos de contrato

Cadastro exige first_name, last_name, email, cpf, password e address. Senha: 8–128
caracteres, maiúscula, minúscula e número. E-mail é normalizado para minúsculas e
protegido pela constraint única PostgreSQL, inclusive sob disputa entre cadastros.
CPF aceita 11 dígitos ou formato XXX.XXX.XXX-XX e valida os dois dígitos verificadores;
CPF repetido não é rejeitado por unicidade, conforme decisão original.

Address exige postal_code de oito dígitos, street, neighborhood, city, state (UF
válida) e number textual; complement opcional. Nome/UF/textos são normalizados
nos limites do modelo. Campos desconhecidos, role/is_admin/user_id e alterações
de identidade por body são recusados com 422. PATCH vazio ou null em campo
obrigatório também é recusado.

Resposta de cadastro/login/refresh, ilustrativa e sem credencial real:

```json
{
  "user": {
    "id": 1,
    "first_name": "Pessoa",
    "last_name": "Fictícia",
    "email": "cliente@example.com",
    "role": "CLIENTE",
    "address": {
      "id": 1, "postal_code": "01001000", "street": "Rua fictícia",
      "neighborhood": "Centro", "city": "São Paulo", "state": "SP",
      "number": "10", "complement": null
    }
  },
  "access_token": "<JWT retornado apenas ao cliente>",
  "token_type": "bearer",
  "expires_in": 1800
}
```

GET/PATCH /auth/me retorna apenas o objeto user desse exemplo, sem tokens.
CPF pode ser atualizado, mas não é devolvido nesse contrato, conforme Entrega 1.
Perfil/endereço e erros dessas rotas usam Cache-Control: no-store.

## Senhas, tokens e transações

- Argon2id: memória 19 MiB, duas iterações, paralelismo 1, salt por hash.
  Login rehasha parâmetros antigos quando necessário. Conta inexistente também
  executa verificação Argon2 contra hash fictício para reduzir diferença de tempo.
- PyJWT assina HS256; algoritmo fixo na validação. JWT contém sub, sid, jti, iat,
  exp, iss e aud, com validade de 1800 segundos. Assinatura, emissor, destinatário,
  claims obrigatórias, identificadores e duração são conferidos.
- Segredo exclusivo aleatório gerado somente no .env local ignorado pelo Git.
  Produção exige segredo de pelo menos 32 bytes, sem fallback fixo ou valor padrão.
  Não houve alteração da senha de nenhum usuário PostgreSQL.
- Access token é entregue no JSON; não é salvo no banco, em cookie ou localStorage.
  O frontend não foi modificado e deverá mantê-lo somente em memória na integração.
- Refresh opaco de alta entropia (64 caracteres) fica em cookie pp_refresh HttpOnly,
  SameSite=Lax, sem Domain e Path=/api/v1/auth. Secure obrigatório em produção;
  desenvolvimento local HTTP permite cookie sem Secure. Cookie não contém dados pessoais.
- Banco guarda somente SHA-256 do refresh aleatório. Sessão expira sete dias após
  login/cadastro; rotações preservam esse limite absoluto, sem janela deslizante.
- Refresh e logout seguem a mesma ordem de bloqueio: sessão FOR UPDATE, depois
  token relido FOR UPDATE. Rotação insere substituto e marca o antigo consumido
  na mesma transação. Replay revoga toda a família, incluindo o novo token.
- A resposta 401 de refresh é retornada após registrar a revogação, sem exceção
  que desfizesse esse efeito. Dependências transacionais de contas usam scope=function:
  commit deve ocorrer antes do envio de resposta de sucesso.
- Cada acesso Bearer consulta sessão e usuário atuais. Logout/replay tornam JWTs
  já emitidos inválidos imediatamente; papel é obtido do banco, não de claim fornecida.
- Login/cadastro com cookie anterior revogam a sessão anterior daquele navegador.
  Sessões em navegadores distintos continuam independentes. A futura integração
  frontend deve serializar refresh entre abas conforme a Entrega 1; não há retries
  automáticos ou código de armazenamento no navegador nesta entrega.
- Nenhum logger de aplicação registra senha, token ou cookie. SQLAlchemy mantém
  parâmetros ocultos. Schemas usam SecretStr para senha; erros não ecoam inputs.
  Testes de autenticação omitem detalhes sensíveis de falhas no terminal/JUnit.

## CSRF, CORS e autorização

Origin deve corresponder exatamente à allowlist e X-CSRF-Protection deve ser 1
em register/login/refresh/logout. Origin ausente/null/não permitido, header ausente/
incorreto e Sec-Fetch-Site cross-site geram 403. Não há wildcard com credentials.
Defaults de desenvolvimento: http://localhost:5173 e http://localhost:8000;
produção usa HTTPS. AUTH_ALLOWED_ORIGINS permite configurar origens exatas;
configuração insegura é recusada no startup. Endpoints Bearer não autenticam por
cookie, evitando autoridade ambiente nas alterações de perfil/endereço.

Cadastro público nunca cria ADMIN. A dependência require_admin está implementada
e testada isoladamente para futura composição, sem publicar rotas administrativas.
O script local scripts/create_admin.py solicita senha oculta somente em terminal
interativo, valida os dados, serializa o bootstrap e recusa ADMIN/e-mail já existente.
Não promove conta existente, não aceita senha por argumento e não foi executado.
Nenhuma credencial ADMIN fixa ou conta administrativa foi criada.

## CEP e indisponibilidade externa

GET /postal-codes exige oito dígitos; consulta somente a URL HTTPS fixa do ViaCEP,
sem usar proxies de ambiente. Retorno incompleto mantém campos vazios/editáveis.
CEP não encontrado retorna 404; resposta inválida, timeout ou serviço indisponível
retornam 503 com orientação de preencher manualmente. Cadastro/edição de endereço
não dependem de consulta externa, desde que os campos obrigatórios sejam informados.
Os testes simulam o serviço; nenhuma consulta real ao ViaCEP foi necessária.

## Alteração mínima no banco

Revisão Alembic 04_auth_address_delete, baseada em 03cdc7d07d48, aplicada pelo owner.
Único comando de mudança: GRANT DELETE em proxima_parada.user_addresses para
proxima_parada_app, necessário ao novo endpoint de exclusão autorizado.
Não altera colunas, constraints, índices, tabelas, schema ou dados do catálogo.
Registrar o grant em Alembic mantém o provisionamento reproduzível.

Nove tabelas de domínio, 9 PKs, 9 FKs, 7 restrições únicas, 20 CHECKs e 10 índices
adicionais permanecem íntegros; Alembic check não detectou diferenças de modelo.
Runtime permanece sem CREATE/DDL e sem acesso ao controle Alembic. Nenhuma senha,
permissão de outro banco, serviço, firewall ou configuração global foi alterada.

## Testes e evidências

Execução final: **224 testes passaram, zero falhas, zero erros e zero skips**,
incluindo 90 de contas/segurança e os 134 de regressão do catálogo, em 48,64 segundos.

Cobertura medida nos oito módulos API: **579/579 linhas executáveis e 108/108
ramificações (100%)**. Inclui accounts, security, account_schemas, postal, main,
errors, catalog e schemas. Não representa cobertura do repositório inteiro,
do bootstrap manual ou de funcionalidades futuras.

Evidências: tests/evidence/accounts-regression-junit.xml e accounts-coverage.xml.
Relatório preliminar de diagnóstico foi sanitizado; o resultado final é o arquivo
accounts-regression-junit.xml. O aviso conhecido de depreciação Starlette/TestClient/
HTTPX continua visível, sem falha funcional.

Reprodução na raiz (com PostgreSQL local e ambiente já configurados):

```powershell
.\backend\.venv\Scripts\python.exe -B -m pytest -q --tb=short --cov=app.accounts --cov=app.security --cov=app.account_schemas --cov=app.postal --cov=app.catalog --cov=app.schemas --cov=app.errors --cov=app.main --cov-branch --cov-report=term-missing --cov-report=xml:tests/evidence/accounts-coverage.xml --junitxml=tests/evidence/accounts-regression-junit.xml
```

Casos exercitados: cadastro/validações/duplicatas atômicas, login correto e genérico,
hash Argon2id e atualização de parâmetros, claims e expiração JWT, sessão expirada,
rotação/replay/revogação/logout, CSRF, allowlist CORS, cookie Secure em produção,
falha segura de configurações, edição de perfil, impedimento de escalada de papel,
CRUD e isolamento de endereços, obrigatoriedade de CEP e fallback manual, falhas e
respostas inválidas do ViaCEP, transação runtime real e ausência de segredos nos logs.

Testes de escrita usam PostgreSQL real com app, savepoints por requisição e uma
transação externa revertida ao final. Nenhum seed ou cleanup destrutivo. Usuários,
endereços, sessões e tokens de teste não persistiram. Sequências identity de contas
podem avançar, comportamento normal de rollback PostgreSQL; não foram redefinidas.
Os testes não usam owner/admin como runtime e não alteram o catálogo.

Snapshots das nove tabelas e SHA-256 da planilha antes/depois da suíte foram iguais.
Validação final: categories=5, products=36, product_colors=76; users,
user_addresses, auth_sessions, refresh_tokens, orders e order_items=0.
Privilégios conferidos e pip check sem dependências quebradas.

## Arquivos e dependências

Novos: app/accounts.py, account_schemas.py, security.py, postal.py;
scripts/create_admin.py; revisão 04_auth_address_delete; tests/api/test_accounts.py;
relatório e evidências. Atualizados: main.py, requirements.txt/requirements-dev.txt,
.env.example e .env local (apenas segredo JWT), verificador de banco, testes comuns,
expectativa OpenAPI da regressão, pytest.ini, README e documentação/contrato exportado.
Modelos, catálogo, frontend, pgpass e PDFs/planilha originais preservados.

Instalados somente no venv: PyJWT 2.15.1, argon2-cffi 25.1.0, email-validator 2.3.0
e transitivas. HTTPX 0.28.1, já instalado, passa a ser dependência runtime do ViaCEP.

## Pendências e limites

- Aprovação da Entrega 4 antes de qualquer início da Entrega 5.
- Integração de memória de access token/coordenação entre abas pertence ao frontend
  futuro; esta entrega cobre o protocolo e proteções de backend, sem mudar a interface.
- Corrida real de refresh em múltiplos processos não foi simulada com dados
  persistidos: os testes de replay são sequenciais em transação revertida. A
  serialização é implementada com locks PostgreSQL e ordem consistente.
- Bootstrap ADMIN não foi executado para não criar credenciais/contas sem necessidade.
- Compatibilidade futura do TestClient/HTTPX segue com um aviso de depreciação.
- Imagens definitivas e revisão de listen_addresses='*' continuam pendências anteriores.
- Sem recuperação/troca de senha, confirmação de e-mail, múltiplos endereços,
  carrinho, checkout, administração, carga ou observabilidade nesta entrega.

Referências: [PyJWT](https://pyjwt.readthedocs.io/en/latest/api.html),
[argon2-cffi](https://argon2-cffi.readthedocs.io/en/stable/api.html),
[OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
