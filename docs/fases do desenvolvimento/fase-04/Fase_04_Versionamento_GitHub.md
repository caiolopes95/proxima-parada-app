# Fase 04 — Entrega 4.2: versionamento e GitHub

**Data:** 02/12/2026. **Parecer: APROVADA COM RESSALVAS.** Versionamento privado validado; não corresponde à publicação da aplicação.

## A. Ambiente Git

Git 2.45.2.windows.1; GitHub CLI indisponível. Git Credential Manager 2.5.0 disponível, com credencial pessoal explicitamente selecionada para caiolopes95. GET /user confirmou a identidade autorizada; GET /repos/caiolopes95/proxima-parada retornou 404 antes de qualquer criação. Não foi necessário instalar ferramentas.

Não havia repositório no projeto ou nos diretórios superiores. Git inicializado exclusivamente na raiz do projeto, com main, ainda sem histórico no início da entrega. A autoria pessoal foi confirmada pelo responsável e configurada somente no escopo local; o e-mail fornecido foi usado por escolha expressa, sem inventar endereço noreply. credential.https://github.com.username foi fixado localmente em caiolopes95. Não houve alteração de configurações globais nem uso de conta corporativa.

## B. Segurança — PUB-003

Revisão prévia do conjunto candidato pelo Git, com leitura integral de arquivos textuais, busca de padrões de credenciais, tokens, chaves privadas, URLs autenticadas, caminhos pessoais, referências corporativas, e-mails e CPF. Os alertas encontrados foram classificados como placeholders de ambiente, campos HTML, exemplos de contrato e fixtures deliberadas; não foram identificadas credenciais reais nesses alertas. Nenhum valor sensível é reproduzido neste relatório.

A planilha foi aberta como arquivo ZIP: todos os XMLs e relacionamentos foram inspecionados, sem links externos; autor genérico da biblioteca, sem identidade pessoal no campo de autoria. Nenhuma alteração da planilha foi feita. Fontes comerciais aprovadas e assets são preservados.

Metadados e payloads dos 86 WebP foram inspecionados; os perfis ICC encontrados são metadados de cor. As 85 imagens de produtos e o banner foram conferidos visualmente em seis folhas de contato; o painel PNG do protótipo também foi revisado. Não foram identificadas informações pessoais ou corporativas nessas imagens; nomes ilustrativos do protótipo pertencem ao layout demonstrativo. Não foi realizado OCR forense nem afirmada garantia absoluta de ausência de segredos.

Os dois PDFs históricos tiveram bytes/streams inspecionados, mas a extração integral não pôde ser comprovada com as ferramentas disponíveis. Por isso foram excluídos deste primeiro versionamento, sem excluir ou modificar seus arquivos locais. Os equivalentes Markdown das Fases 1 e 2 continuam incluídos, preservando a documentação consultável no clone. Capturas, relatórios gerados e demais evidências não revisadas também ficam locais.

.gitignore ampliado para material privado, chaves, arquivos de autenticação, arquivos compactados, temporários e os dois PDFs específicos. As exclusões foram verificadas efetivamente com git check-ignore -v, incluindo .env, backups, pgpass, venv, dependências, dist, evidências e cobertura. Não havia índice/histórico anterior com arquivos sensíveis rastreados.

**Staging aprovado:** 297 arquivos e 7,230,199 bytes de blobs Git na baseline inicial. Cada blob foi conferido novamente por SHA-256; 12 alertas classificados, zero credenciais reais identificadas e zero coincidências com segredos locais conhecidos. Nenhum PDF ou arquivo binário sem revisão suficiente entrou no commit. A documentação de fechamento foi novamente revisada antes do commit documental.

**PUB-003 resolvido no escopo do versionamento desta entrega**, com a limitação de que varredura e revisão não constituem garantia universal. Repetir a revisão em novos commits; manter excluídos arquivos locais e dados de usuários. A identidade pessoal de autoria é metadado Git incluído por autorização expressa do responsável, não dado de cliente. Uma verificação de whitespace apontou espaço preexistente no cabeçalho da migração inicial; foi preservado, sem edição funcional.

## C. Repositório GitHub

Destino autorizado: https://github.com/caiolopes95/proxima-parada — proprietário caiolopes95, visibilidade obrigatória PRIVATE. Repositório criado vazio via API oficial, autenticada com a credencial pessoal do Git Credential Manager; main enviada com sucesso. Visibilidade privada e propriedade foram verificadas antes da criação, antes do push e novamente na conferência remota. Nenhum repositório público, organização corporativa, colaborador ou licença de código aberto foi autorizado.

## D. Versionamento

Primeiro commit: `baa9f7cc18d1d3e7403a9adaea4e5a4db6b3ec32`. Mensagem: `chore: establish initial project baseline for deployment`. Data: `2026-12-02T00:49:20-03:00`. Branch: main. Autoria: Caio Lopes, com e-mail pessoal explicitamente confirmado pelo responsável e configurado somente neste repositório. Baseline inicial: 297 arquivos, 7.230.199 bytes (aproximadamente 6,90 MiB de blobs, antes da documentação de fechamento).

Um commit documental posterior registra as evidências desta entrega, sem modificar fontes funcionais. main e develop compartilham a baseline de fechamento; tag anotada v0.1.0 aponta para essa mesma revisão. O hash final pode ser consultado por `git rev-parse main`, `git rev-parse develop` e `git rev-parse v0.1.0^{commit}`; o resultado exato da conferência pós-push é registrado no retorno da execução e nas evidências locais, evitando referência circular ao hash do próprio documento. Nenhum histórico foi reescrito e nenhuma tag foi sobrescrita.

main: baseline estável; develop: integração de melhorias e referência para futuras validações QA. Fluxo de branches temporárias reais: feature/nome, fix/nome, chore/nome e docs/nome → develop → main. Integrar em main somente após validações e aprovação; não fazer force push, reescrever histórico ou criar branches fictícias. Não há deploy automático.

Tag anotada v0.1.0: baseline estável anterior à primeira publicação, sem homologação em produção. v1.0.0 reservada a aprovação futura; versões internas dos pacotes preservadas. Nenhuma tag existente deve ser sobrescrita.

Recomenda-se proteção de main contra exclusão/force push e revisão antes da integração, com checks somente quando existirem pipelines aprovados. Repositórios privados no GitHub Free não dispõem das mesmas proteções de branches dos planos Pro/Team; não houve contratação ou tentativa de contornar essa limitação. O plano efetivo e a disponibilidade devem ser conferidos antes de configurar proteções. [Documentação oficial de branches protegidas](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/about-protected-branches).

## E. Documentação

README principal reestruturado para o estado atual, instalação/configuração local, banco, migrações, fontes do catálogo, inicialização, testes/cobertura, build, branches e significado da tag. Preservados relatórios históricos; índices das fases atualizados e exclusão local dos PDFs esclarecida. Sem badge de pipeline, licença aberta ou URL de produção inventada.

Baseline anterior: backend 391 aprovados, linhas 97,44%, executado antes da correção exclusivamente frontend de PUB-001; frontend 203 aprovados, linhas 96,73%, após PUB-001. Consolidado: 594 aprovados em execuções distintas. Build aprovado na 4.1. Nenhuma regressão nova declarada nesta entrega documental.

## F. Validação e pendências

Push de main concluído e clone de validação efetuado em .local-backups/entrega-4-2/clone-validacao. A árvore Git clonada foi comparada à origem local; git fsck aprovado; fontes, migrações, lockfiles, seis exemplos de ambiente, testes, planilha, catálogo escolar e assets presentes. Backups, dumps, .env reais, pgpass, dependências instaladas, build, temporários e evidências privadas ausentes do clone. Planilha e imagens preservadas byte a byte.

O clone é atualizado após o commit documental; a conferência final valida main, develop e a tag remotas contra os refs locais e o proprietário/visibilidade pela API. Evidências locais em .local-backups/entrega-4-2/, incluindo security-candidates.json, security-staging.json, security-approval.json, clone-verification.json e remote-final.json. São artefatos privados e não fazem parte do repositório.

Foi validada a presença e integridade dos arquivos, **não uma reconstrução integral**: nenhuma dependência foi instalada no clone e nenhum teste/migração foi executado contra o banco. A regressão da 4.1 não foi repetida, pois não houve alteração funcional. O ambiente original e o banco foram preservados; nenhuma operação SQL ou bootstrap foi executada nesta entrega.

Nenhuma alteração funcional, dependência, contrato, banco ou infraestrutura autorizada nesta entrega. PUB-001 e PUB-002 corrigidos; PUB-003 resolvido no escopo dos arquivos inspecionados e enviados, com as limitações acima. PUB-004 (pip), PUB-005 (HTTPS/TLS/cookies), PUB-006 (limites contra abuso) e PUB-007 (TestClient) permanecem pendentes, sem correções nesta execução.

Limites herdados: checkout autenticado completo não repetido no Chrome após PUB-001; hospedagem HTTPS real não homologada; infraestrutura não definida; drivers Chrome legados podem exigir adaptação para CI Linux. Entregas 4.3 e seguintes não iniciadas.

## G. Custos

R$ 0. Nenhuma ferramenta ou dependência instalada, plano pago contratado, domínio comprado ou hospedagem criada.

## H. Parecer

**APROVADA COM RESSALVAS.** Repositório pessoal privado, revisão de segurança/índice, commits autorizados, branches main/develop, tag anotada e correspondência local/remoto compõem o fechamento. Ressalvas: PDFs históricos e evidências privadas ficam fora do clone; reconstrução integral e infraestrutura remota não foram executadas; proteções de main dependem dos recursos do plano, sem despesa; PUB-004 a PUB-007 e os limites da 4.1 permanecem rastreáveis.

A conferência operacional final deve confirmar todos os refs publicados antes de apresentar este parecer ao responsável. Em caso de falha de publicação, a entrega não pode ser considerada aprovada e o registro deve ser corrigido. Nenhuma Entrega 4.3 ou posterior foi iniciada. Aguardar aprovação explícita do responsável antes de avançar.

[Índice da Fase 4](README.md).
