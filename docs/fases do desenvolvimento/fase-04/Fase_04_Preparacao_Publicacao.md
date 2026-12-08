# Fase 04 — Entrega 4.1: preparação para publicação

**Data:** 01/12/2026. **Parecer: APROVADA COM RESSALVAS.**

PUB-001 corrigido após autorização específica: o carrinho aceita a origem HTTPS explicitamente configurada, preserva DEV local e recusa HTTP remoto. Preparação local aprovada com as ressalvas de segurança e infraestrutura ainda pendentes; nenhuma publicação remota foi validada.

Nenhum repositório remoto, push, hospedagem, domínio, DNS, pipeline ou ambiente remoto foi criado. Entregas 4.2 e 4.3 não iniciadas.

## A. Diagnóstico e arquitetura

Monorepo com React/React DOM, Vite, Tailwind CSS, JavaScript e roteamento por hash no frontend. FastAPI, Python, SQLAlchemy, Psycopg e Alembic no backend. PostgreSQL 17 com schema proxima_parada e papéis separados de runtime e manutenção. As imagens são assets locais associados por SKU e cor; dados comerciais vêm da API. JWT somente em memória, refresh opaco HttpOnly, CSRF por Origin e cabeçalho, renovação serializada e backend com autorização efetiva.

O estado encontrado tinha documentação e verificadores antigos, configuração PostgreSQL obrigatoriamente local, fallback local no frontend, quatro asserções de UI desatualizadas e uma rejeição HTTP ausente. Os testes antigos de catálogo ainda pressupunham a base anterior; o conjunto atual foi reconstruído de fontes aprovadas independentes da API.

Estrutura: frontend/src e frontend/public; backend/app, backend/alembic e backend/scripts; tests/api e tests/support; docs; backups privados em .local-backups. Windows: drivers CDP existentes usam o Chrome instalado e caminhos de executáveis Windows. A aplicação tem entrada Python portátil; os drivers legados ainda precisarão de adaptação antes de CI Linux.

### Tecnologias instaladas

| Tecnologia | Versão observada |
| --- | --- |
| Node.js | 26.13.1 |
| npm | 11.20.0 |
| Python | 3.12.6 |
| PostgreSQL | 17.11 |
| fastapi | 0.162.5 |
| uvicorn | 0.54.0 |
| SQLAlchemy | 2.1.8 |
| alembic | 1.20.1 |
| psycopg | 3.3.9 |
| PyJWT | 2.15.1 |
| argon2-cffi | 25.1.0 |
| pytest | 9.2.0 |
| pytest-cov | 7.1.0 |
| starlette | 1.10.0 |
| httpx | 0.28.1 |
| react | 19.3.1 |
| react-dom | 19.3.1 |
| vite | 7.3.8 |
| tailwindcss | 4.3.5 |

As versões Python exatas do ambiente de desenvolvimento foram registradas em backend/requirements-dev.lock.txt, sem atualizar ou instalar pacotes. requirements.txt permanece o conjunto de dependências de runtime; o lock de desenvolvimento inclui ferramentas de testes e não deve ser confundido com uma imagem mínima de produção.

## B. Backups e recuperação

Criados antes das alterações, em `.local-backups/entrega-4-1-20261201T212422Z/`, fora das pastas servidas pela aplicação e excluídos do futuro versionamento. Horário inicial: 01/12/2026, 18:24:22 em São Paulo (21:24:22 UTC). Nenhum backup anterior foi sobrescrito.

| Artefato | Tamanho | Verificação |
| --- | --- | --- |
| `projeto-antes.zip` | 41.408.728 bytes | SHA-256 no manifesto privado |
| `postgresql-completo.dump` | 48.446 bytes | SHA-256 no manifesto privado |
| `database-runtime.pgpass.private` | 71 bytes | SHA-256 no manifesto privado |

ZIP com 582 arquivos relevantes; caches, ambientes virtuais, node_modules, tmp e backups anteriores foram excluídos. CRC validado e 582 arquivos extraídos e comparados por hash em files-restore, sem sobrescrever o projeto.

Dump completo em formato custom do pg_dump, com dados, schema e ACLs; pg_restore --list validado. Restauração integral em outro processo PostgreSQL na porta 55441, banco separado do principal. Comparação de todos os registros do schema, incluindo revisão Alembic, aprovada após normalizar as conexões para UTC. As credenciais dos papéis de recuperação foram efêmeras; nenhum papel ou senha do banco principal foi alterado.

O arquivo pgpass privado preserva somente entradas necessárias ao projeto, não credenciais de outros bancos. O ZIP contém configurações locais e o dump contém dados pessoais e hashes de autenticação: **não enviar esses backups ao GitHub ou à hospedagem**. Os papéis não fazem parte do dump de banco; permissões e atributos foram inspecionados e a recuperação validou sua recriação somente no cluster isolado.

Recuperação: validar hashes do manifesto; iniciar PostgreSQL 17 isolado em porta diferente; preparar papéis/schema com os privilégios documentados; usar pg_restore --exit-on-error apontando explicitamente ao banco isolado; comparar schema, contagens e hashes. Para recuperar arquivos, extrair o ZIP em outra pasta e comparar os hashes antes de qualquer reposição. Nunca restaurar sobre o banco principal durante testes.

## C. Alterações e justificativas

- Configuração PostgreSQL: DEV mantém as barreiras locais; QA/PRD exigem host, porta, banco e papéis esperados explícitos. Fora de QA loopback, TLS verify-full é obrigatório. O schema aprovado e o PostgreSQL 17 foram preservados; não há migração nova.
- QA incluído em APP_ENV. QA/PRD exigem origens HTTPS explícitas e cookies Secure; não carregam silenciosamente o .env de desenvolvimento. Fluxos de autenticação e contratos permanecem iguais.
- Vite e cliente HTTP: build exige origem HTTPS explícita; configurações com credenciais/path/query são recusadas. PUT indevido em auth/me é rejeitado no cliente; GET/PATCH aprovados permanecem disponíveis.
- Entrada portátil scripts.serve parametriza host, porta e logs. Acesso HTTP de Uvicorn é desativado fora de DEV. Não há Docker ou alteração administrativa do Windows.
- Exemplos DEV/QA/PRD sem credenciais reais; .gitignore protege configurações locais, backups, dumps, caches, logs, temporários, relatórios locais e capturas não revisadas.
- Aviso de finalidade educacional e uso exclusivo de dados fictícios no cadastro, usando o estilo já existente e sem mudar campos ou validações.
- Verificador de banco atualizado para favoritos e validação estrita do índice de expressão lower(brand), sem alterar a estrutura ou os privilégios.
- Testes foram atualizados às funcionalidades aprovadas: Minha conta, logout na conta, campo Marca, botão Pagamento, catálogo escolar e filtros de marca. Os oráculos continuam estritos e independentes das respostas da API. Nenhum teste foi excluído, desabilitado ou marcado para ignorar falhas.

Inventário completo de arquivos criados/modificados está no JSON técnico associado. Roteiros temporários de validação permanecem em tmp/, excluídos do conjunto publicável; nenhum arquivo de negócio foi removido. O cartStore.js recebeu exclusivamente o ajuste mínimo autorizado de origem da API; a configuração central já é passada por services/runtime.js, sem alteração nesse módulo.

## D. Segurança e bloqueadores

| ID | Severidade | Situação | Ação necessária |
| --- | --- | --- | --- |
| PUB-001 | Alto — impeditivo, resolvido | Corrigido e validado: HTTPS externo explícito e recusa de HTTP remoto | Suíte frontend completa, cobertura, build e verificações locais repetidos |
| PUB-002 | Alto antes de exposição | Corrigido: fallback/configurações de ambiente sem distinção suficiente | Preservar a validação fail-closed e fornecer valores reais somente no provedor aprovado |
| PUB-003 | Alto antes de exposição | Mitigado, sujeito à conferência antes do primeiro commit: backups, .env, dumps e capturas locais fora do conjunto publicável | Nunca importar usuários, sessões, pedidos ou dumps locais em PRD |
| PUB-004 | Médio | Pendente no provisionamento: avisos OSV no pip 24.2 | Revisar/autorizar instalador corrigido antes de novas instalações e do provisionamento; não houve atualização de versão principal |
| PUB-005 | Alto se ignorado na infraestrutura | Pendente: HTTPS público, confiança TLS do banco e cookies SameSite=Lax | Frontend e API no mesmo site, preferencialmente mesma origem/proxy; validar após a escolha da hospedagem |
| PUB-006 | Médio | Pendente: limites contra abuso da aplicação demonstrativa | Definir limites de acesso e recursos na infraestrutura, sobretudo cadastro/login; não criar bypass para testes |
| PUB-007 | Baixo | Aviso Starlette/TestClient sobre futura troca de httpx | Planejar revisão de compatibilidade; não instalar httpx2 ou atualizar majors indiscriminadamente |

Não foram encontrados os valores de segredos locais no código/documentação candidatos à publicação ou no bundle. A varredura por igualdade é uma evidência limitada, não uma garantia de ausência de todo segredo possível. O projeto não possui repositório Git local: não existe histórico para inspecionar nesta entrega. A Entrega 4.2 deverá revisar os arquivos selecionados antes do primeiro commit.

npm audit: zero avisos nas dependências consultadas. OSV: 47 distribuições Python consultadas; apontamentos somente no pip 24.2, com cinco registros GHSA de severidade moderada e um baixo, além de aliases PYSEC. São avisos de versão do instalador, não evidência de exploração ou falha no runtime da API. A análise não inclui o sistema operacional ou o interpretador Python como pacote PyPI. Antes de PRD, selecionar patches suportados de Python/PostgreSQL e revisar o instalador.

Fontes: [consulta em lote OSV](https://google.github.io/osv.dev/post-v1-querybatch/), [CVE-2025-8869](https://osv.dev/vulnerability/GHSA-4xh5-x5gv-qwph), [CVE-2026-1703](https://osv.dev/vulnerability/GHSA-6vgw-5pg2-w6jp). IDs completos e versões estão no JSON técnico. Não foi instalada ferramenta nova nem houve atualização indiscriminada.

Pagamentos: PIX/linha de boleto são textos demonstrativos inválidos, QR/barras são ilustrações, PDF contém marca d’água e não inclui CPF, e-mail ou endereço. Dados fictícios de cartão ficam somente no componente e são descartados antes da revisão; não fazem parte do payload do pedido. Aprovação/compensação visual não cria novo pedido ou movimento de estoque. Avisos educativos e uso exclusivo de dados fictícios foram preservados e reforçados no cadastro.

## E. Banco e preservação

| Entidade | Quantidade atual no banco principal |
| --- | --- |
| categories | 6 |
| users | 3 |
| user_addresses | 3 |
| products | 45 |
| product_colors | 85 |
| auth_sessions | 5 |
| refresh_tokens | 44 |
| orders | 2 |
| order_items | 4 |
| favorites | 0 |
| Marcas distintas | 8 |

Estrutura: 10 tabelas de domínio, 10 PKs, 11 FKs, 8 restrições UNIQUE, 21 CHECKs e 12 índices. Revisão atual 06_favorites, correspondente ao head existente. Nenhuma constraint pendente de validação ou índice inválido. Runtime sem CREATE/TEMP no banco ou CREATE no schema; privilégios por tabela e sequência conferidos, incluindo favoritos. Atributos dos papéis constam no JSON, sem senhas.

O hash dos registros do domínio principal coincide com o snapshot do backup. Planilha e fontes não foram alteradas. QA foi reconstruído do zero em outro banco: cadeia Alembic completa, importação da planilha e carga escolar aprovadas. Testes de concorrência e compras alteraram somente fixtures de QA e confirmaram a limpeza/rollback.

A instância temporária inicialmente usou locale C, que não reproduziu corretamente buscas Unicode com acentos. O banco QA foi recriado com ICU pt-BR e as verificações passaram. PRD precisa de collation compatível; não alterar a collation do banco principal. Os GRANTs das migrações usam os papéis canônicos; o provedor precisa permitir essa separação de papéis/schema. Poolers cujo endereço/porta não representem a conexão direta ainda não foram validados.

Somente catálogo aprovado, categoria escolar e assets devem compor a futura carga inicial de produção, após revisão. Usuários locais, endereços, pedidos, sessões, tokens e favoritos não devem ser transferidos. Nenhum banco de produção foi criado.

## F. Testes e cobertura

| Suíte final | Total | Aprovados | Reprovados | Erros | Ignorados | Linhas | Funções | Ramificações |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Backend | 391 | 391 | 0 | 0 | 0 | 97.44% | Não medido pelo pytest-cov | 91.07% |
| Frontend | 203 | 203 | 0 | 0 | 0 | 96.73% | 93.98% | 94.79% |

Backend: --cov=app --cov-branch. A porcentagem combinada do coverage.py é 96.47%; ela não deve ser confundida com a cobertura de linhas da tabela. Migrações e scripts operacionais não entram no denominador. Frontend: npm run test:coverage mede JavaScript instrumentado por Node; JSX, CSS e código carregado pelo Vite SSR não representam cobertura de linhas completa da interface. A relação de módulos e contadores está no JSON técnico.

Rodada inicial frontend: 196 testes, 191 aprovados e cinco falhas. Rodada inicial backend no banco QA: 378 testes, 285 aprovados, 14 falhas e 79 erros de preparação de fixtures. As diferenças corrigidas eram asserções/oráculos antigos, configuração do ambiente isolado, collation e bloqueio HTTP. A suíte final ampliou a verificação de produtos escolares, ambientes e módulos demonstrativos; não omitiu testes.


A cobertura de branches do frontend nesta tabela é a agregação LCOV (94,79%), igual ao resumo do Node nesta execução. No módulo cartStore.js, a cobertura medida foi 100% de linhas, 100% de funções e 98,48% de ramificações. Os cenários com substituição de import.meta.env em produção são executados adicionalmente, mas não entram na instrumentação do arquivo original pelo Node.

### Verificações funcionais reais e lacunas

| Área | Evidência nesta entrega | Limite |
| --- | --- | --- |
| Home, catálogo, busca, categoria, marca, preço, ordenação, paginação | Chrome com serviços locais reais, IDs comparados à API | Não equivale a validação remota |
| Imagens e cores | 85 arquivos decodificados, alternância em detalhes; 87 assets copiados e comparados no build | Sem matriz completa de navegadores/dispositivos |
| Favoritos | Inclusão e listagem autenticada real em fixture de conta comum | Sem usuários permanentes |
| Cadastro, login, logout, endereço, renovação e múltiplas abas | Testes API/SSR e regressão Chrome de estabilização, CSRF, cookies HttpOnly e isolamento | Cookies Secure públicos e domínios reais ainda pendentes |
| CEP | Endpoint local real retornou 200, além de testes de validação/indisponibilidade | Serviço externo pode falhar; o formulário mantém entrada manual |
| Carrinho, checkout e pedidos | Chrome com três formas de pagamento, requisição duplicada, resposta incerta, replay com mesma chave/corpo e outra aba | PUB-001 resolvido com transporte controlado; HTTPS público e infraestrutura ainda não validados |
| PIX e boleto/PDF | Cópia, contador e simulação visual; download PDF real; testes de estrutura e privacidade do documento | O visualizador PDF foi conferido na melhoria anterior; nesta entrega o arquivo foi baixado novamente e a estrutura validada |
| Administração | CRUD permitido, estoque, desativação, histórico, perfis 401/403 e revogação de papel no Chrome | Todas as operações são fixtures revertidas em QA |

Suítes JavaScript usam mocks/interfaces simuladas em unidades; testes API usam PostgreSQL isolado e fixtures. Os três roteiros Chrome de checkout, administração e estabilização usam handlers HTTP e PostgreSQL reais, sem simular respostas comerciais. A estabilização injeta falhas controladas de transporte, Storage, relógio e estoque de fixture; essas injeções são registradas separadamente dos fluxos normais. Nenhum teste de carga/estresse ou novo framework foi implementado.

Reprodução: frontend/ → npm test ou npm run test:coverage. Backend → python -m pytest -q --cov=app --cov-branch, com APP_ENV=qa e todas as variáveis apontadas a um banco independente reconstruído pelas fontes aprovadas. Os testes de backend não devem ser apontados ao banco usado manualmente. Roteiros Chrome: check:checkout:browser, check:admin:browser e check:stabilization:browser; conferir portas livres e ambiente QA herdado antes de executar.

## G. Build e inicialização

Build Vite concluído com VITE_API_ORIGIN=https://api.example.invalid, uma origem reservada de exemplo que não define infraestrutura definitiva. Build com origem HTTP foi recusado antes de gerar novos artefatos. A compilação passou; a origem HTTPS externa foi exercitada com transporte controlado, sem tráfego comercial externo.

Foram conferidos 211 imports relativos, sem divergências de maiúsculas/minúsculas, e 87 assets públicos idênticos ao build. Não há segredo local no bundle. O bundle atualizado não contém URL http://localhost. A origem reservada configurada está presente; produção sem origem e HTTP remoto são recusados nos testes de regressão.

A entrada scripts.serve foi iniciada por Uvicorn em porta isolada 8004, com banco QA real. Também foi iniciado o ciclo ASGI no modo production, com banco QA isolado e origem HTTPS explícita: docs desativados, CORS válido aceito, origem hostil recusada e configuração Secure ativa. Não houve publicação ou validação TLS ponta a ponta de uma hospedagem real. A conexão QA usa loopback; TLS remoto verify-full é uma exigência verificada da configuração e ainda depende do provedor/certificado.

Um warning de depreciação Starlette/TestClient foi registrado no backend. Build sem erros ou warnings de compilação. Tamanhos exatos e arquivos gerados constam no JSON técnico. O JS principal possui aproximadamente 370 kB sem gzip; os assets de produto são WebP locais. Os arquivos do conjunto publicável inspecionado estão abaixo do limite de 100 MiB por arquivo do GitHub; node_modules, ambientes, backups e relatórios locais não devem integrar esse conjunto.

### Inicialização DEV

Em um terminal, dentro de backend/:

```powershell
.\.venv\Scripts\python.exe -m scripts.serve
```

Em outro terminal, dentro de frontend/:

```powershell
npm run dev
```

Usar http://localhost:5173 e API http://localhost:8000, com PostgreSQL local ativo. Iniciar somente Vite reproduz indisponibilidade de rede do BUG-001; o frontend não substitui o backend. Em Linux, usar python -m scripts.serve no ambiente virtual. Não há caminho absoluto de Windows exigido pelo runtime; exemplos e drivers legados de testes ainda documentam o ambiente local.

### Variáveis e reconstrução

Exemplos: backend/.env.example, backend/.env.qa.example, backend/.env.production.example e equivalentes do frontend. APP_ENV aceita development, qa e production. Fora de DEV, fornecer variáveis pelo processo/provedor; não depender de .env local. BACKEND_HOST/BACKEND_PORT/LOG_LEVEL controlam o servidor. DATABASE_URL é apenas runtime; MIGRATION_DATABASE_URL é manutenção. DATABASE_EXPECTED_HOST/PORT/NAME/USER e MIGRATION_DATABASE_EXPECTED_USER verificam a identidade; DATABASE_SCHEMA continua proxima_parada. JWT_SECRET exclusivo, aleatório, mínimo 32 bytes; AUTH_ALLOWED_ORIGINS exato, HTTPS em QA/PRD. Cookies continuam HttpOnly, SameSite=Lax e Secure fora de DEV; duração/renovação e CSRF não foram relaxados.

Para reconstruir: provisionar PostgreSQL 17 isolado com collation compatível e papéis/schema canônicos; configurar credenciais de manutenção; dentro de backend/, executar python -m alembic upgrade head, python -m scripts.import_catalog --apply e python -m scripts.add_school_catalog --apply. Importadores recusam divergências e não devem sobrescrever o catálogo principal. A revisão de roles/permissões deve seguir database/README.md e as migrações. O pipeline futuro deverá separar a credencial de manutenção do runtime.

Build no PowerShell, dentro de frontend/:

```powershell
$env:VITE_API_ORIGIN='https://api.example.invalid'
npm run build
```

Substituir a origem reservada pela origem aprovada somente quando a infraestrutura for definida. VITE_* é público; nunca colocar senhas, JWT ou URLs de banco nessas variáveis. Recompilar por ambiente; alterar apenas o ambiente do servidor estático depois do build não reconfigura o JavaScript já gerado.

## H. Publicação e futuras automações

Contratos REST e rotas hash são previsíveis; BASE_URL de automações pode ser fornecida pelo processo futuro, e VITE_API_ORIGIN controla o build. Labels e nomes acessíveis já permitem Playwright headless. Não há bypass de autenticação: contas de teste devem ser próprias do ambiente e autenticar pelos endpoints/UI existentes; cookies/CSRF e JWT em memória permanecem obrigatórios.

Checkout, confirmação e administração são operações destrutivas para estoque/pedidos do ambiente em que forem executadas. Em PRD, limitar inicialmente a automação a leituras não destrutivas; compras, ajustes e carga exigem autorização e dados próprios. JMeter deve usar QA isolado. Allure, GitHub Actions, Playwright Python, JMeter e Grafana não foram implementados. Há compatibilidade conceitual, não uma pipeline validada.

Não há health check dedicado. Pode-se verificar provisoriamente o catálogo público em leitura, mas liveness/readiness exigem proposta futura caso seja necessário um endpoint novo. Antes da publicação: escolher recursos compatíveis, definir URLs, TLS, proxy/origens/cookies, banco e collation, proteção contra abuso, segredos e regras de observabilidade. Nada disso foi contratado ou configurado externamente nesta entrega.

## I. Parecer e próxima aprovação

**APROVADA COM RESSALVAS.** PUB-001 foi corrigido dentro da autorização específica. A preparação local passou; isso não constitui validação de hospedagem, TLS público, cookies entre domínios ou infraestrutura remota. PUB-004, PUB-005, PUB-006 e PUB-007 permanecem pendentes conforme a seção D. PUB-003 está mitigado, sujeito à conferência dos arquivos antes do primeiro commit.

Entregas 4.2 e 4.3 não iniciadas. Nenhum commit, push, repositório, dependência ou ambiente remoto foi criado. Aguardar aprovação explícita do responsável.

### Complemento PUB-001 — evidências e arquivos

**Causa raiz:** createRuntime já fornecia config.origin, mas cartStore aplicava uma lista fixa de hosts loopback. Assim, a configuração central HTTPS válida era rejeitada com INVALID_CONFIG. O módulo também conservava VITE_API_URL e um fallback local incondicional.

**Correção:** manter a origem explícita passada pelo runtime; no uso direto do módulo, utilizar VITE_API_ORIGIN, com localhost apenas em DEV. HTTPS externo é aceito; HTTP remoto e HTTP em produção são recusados. Credenciais, path, query, fragmentos, esquema inválido e origem ausente em produção continuam recusados. Nenhuma outra função do carrinho foi alterada.

**Arquivos de implementação:** frontend/src/cart/cartStore.js e frontend/tests/cartStore.test.js. Documentação/baseline: este relatório, validacao-publicacao.json, índice da Fase 4 e notas de estado em README.md e docs/README.md. Roteiros auxiliares privados: tmp/pub001-browser.mjs e tmp/pub001-finalize.py. Sem alteração de backend, dependências, infraestrutura ou configuração local.

**Regressão adicionada:** quatro testes novos, mais atualização estrita do caso de URL inválida. Cobrem POST efetivo em HTTPS externo com porta explícita, corpo da cotação, credentials=omit, persistência, loopback DEV, ausência de fallback em produção, recusa de HTTP inclusive loopback em produção e precedência da origem central explícita sobre VITE_API_ORIGIN. A asserção antiga que recusava HTTPS externo foi substituída pela recusa de HTTP remoto; os demais cenários foram mantidos e ampliados. Os testes de produção substituem import.meta.env como o Vite faz na compilação. Todo transporte HTTPS externo é controlado, sem requisições para serviços externos.

**Execução:** npm run test:coverage executou toda a suíte frontend: 203 aprovados, zero reprovados, ignorados ou cancelados. Build Vite de produção aprovado com https://api.example.invalid, origem reservada. Backend não repetido, por ausência de alteração; resultado anterior de 391 aprovados permanece identificado como baseline anterior. JSX/CSS não estão integralmente instrumentados na cobertura Node.

**Evidência de origem:** os testes capturam POST https://api.example.invalid:8443/api/v1/cart/quote e, no modo de produção, https://qa.example.invalid/api/v1/cart/quote ou a origem explícita prioritária. HTTP remoto retorna INVALID_CONFIG antes de qualquer envio. Nenhum dado foi transmitido para essas origens reservadas.

**Chrome real, sem mocks:** frontend 5173, FastAPI 8000 e PostgreSQL locais ativos. Adição de produto disponível, cotação oficial, recarga do carrinho e encaminhamento do visitante ao login com retorno ao checkout aprovados; itens preservados. Foram observadas seis respostas 200 no endpoint de cotação, incluindo preflight CORS. Não foi criada compra nem feita autenticação nesta verificação. O fluxo autenticado completo e a idempotência são cobertos pela suíte frontend atual e pela integração isolada da baseline anterior; não foram novamente executados em serviços reais neste complemento.

**Integridade:** consulta em transação READ ONLY confirmou que o hash de todos os registros do schema permanece igual ao backup validado. Não houve gravação no banco, alteração de produtos, estoque, usuários, pedidos, schema ou migrações. backend/.env e frontend/.env permaneceram idênticos ao backup. O carrinho do Chrome usa perfil temporário independente do usuário.

Evidências locais privadas em .local-backups/entrega-4-1-20261201T212422Z/: pub001-frontend.log, pub001-build.log, pub001-browser.json e pub001-cart-real.png. JUnit e LCOV atualizados em tests/evidence/frontend-foundation-junit.xml e frontend-foundation-coverage.info. Falhas iniciais EPERM foram restrições do sandbox; execução autorizada fora dele passou. O roteiro Chrome foi ajustado para distinguir POST de preflight OPTIONS; não exigiu alteração da aplicação.

[Índice da Fase 4](README.md) · [Baseline técnica e inventário detalhado](validacao-publicacao.json).
