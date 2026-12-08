# Entrega 4.8 — Primeiro ponto de controle

**Data** 08/12/2026

**Estado** Preparação local. O histórico atual impede a publicação.

## Diagnóstico inicial e entregas anteriores

O GitHub confirmou o repositório privado. `main` e `develop` estavam em `44106cf` local e remotamente. A branch ativa `chore/ci-fase-4` estava sincronizada em `24b27d7`. O PR nº 1 para `develop` estava aberto, integrável sem conflitos e sem revisões, comentários ou merge. O workflow CI estava ativo e a execução `47949273617` aprovou os dois jobs. A única tag era a anotada `v0.1.0`, em `44106cf`, e não havia releases. O índice da Fase 4 e o relatório ainda não versionado da 4.7 foram preservados.

Os sete relatórios constam no [índice da fase](README.md). As entregas 4.1 e 4.2 registram aprovações com ressalvas. A 4.3 documenta a estratégia. A 4.4 documenta a instalação e sua validação em clone Windows, com ressalva sobre a porta DEV. A 4.5 registra 397 testes de API, os quatro roteiros Chrome e a limpeza do banco. Há autorizações de prosseguimento, mas não foi localizada aprovação formal expressa dos pareceres de 4.3, 4.4 e 4.5. Confirme esses pareceres antes do encerramento. As entregas 4.6 e 4.7 registram evidências de CI hospedada, auditoria e reprodução em clone limpo.

## Privacidade e preservação

Os commits `baa9f7c`, `44106cf`, `2c9a38a` e `24b27d7` contêm o endereço privado nos campos de autoria e committer. A tag anotada `v0.1.0` contém esse endereço no campo de tagger. Os commits são alcançáveis pelas referências remotas e pelo PR. Não foi localizada cópia do e-mail nos arquivos rastreados, nas mensagens ou nas evidências examinadas. A leitura dos logs e artefatos retidos das duas execuções do PR não encontrou o endereço histórico nem sinais de credenciais nos padrões pesquisados.

Após a consulta autenticada confirmar a conta, o responsável informou o endereço `noreply` exibido no GitHub. O endereço foi configurado apenas neste repositório e verificado nas identidades efetivas de autor e committer. A configuração vale para novos commits. Os metadados dos quatro commits anteriores e da tag anotada continuam sujeitos à decisão de tratamento do histórico. [Referência de e-mails do GitHub](https://docs.github.com/en/account-and-profile/reference/email-addresses-reference).

| Tratamento possível | Impacto |
| --- | --- |
| Preservar este repositório privado e preparar uma cópia pública sanitizada | Preserva hashes, tag, PR e evidências no acervo privado. A cópia pública terá uma nova baseline ou hashes novos. Manter o endereço oficial exigirá aprovação da troca de nome do acervo e verificação dos links e redirecionamentos. |
| Sanitizar o histórico do repositório atual | Exige autorização específica para reescrever e atualizar refs. Mudam hashes de commits e da tag e podem ser afetados PR, links e referências de CI. Requer backup privado verificável, ensaio descartável, plano de restauração e verificação das refs de PR, caches e objetos retidos pelo GitHub. |
| Manter privado | Preserva o histórico e adia a distribuição. |

## Documentação, direitos e apresentação

O responsável confirmou autorização para redistribuir os recursos. O [arquivo MIT](../../../LICENSE) usa o titular Caio Lopes, informado na 4.2, e 2026, ano do início versionado. O [inventário de atribuições](../../Atribuicoes.md) registra imagens, identidade, fontes e dependências, preservando os termos de terceiros. Os relatórios históricos foram mantidos, com o plano de hospedagem descontinuado identificado nos índices. Os PDFs e as evidências anteriormente excluídos continuam fora do candidato.

O README apresenta a arquitetura, ilustração, mockup histórico, download, instalação, inicialização, segurança, testes, limitações, roadmap e licença. O badge aponta ao workflow de `main`, que terá status após a primeira execução nessa branch. O badge de versão fica para depois da criação autorizada da tag.

**Descrição proposta** Plataforma full-stack de e-commerce fictício para estudo de engenharia de qualidade e portfólio profissional de QA.

**Tópicos propostos** `quality-assurance`, `qa-engineering`, `software-testing`, `test-automation`, `python`, `fastapi`, `react`, `postgresql`, `github-actions`, `continuous-integration` e `portfolio`.

## Auditoria e validação

O workflow CI usa `contents: read`, checkout sem persistência de credenciais, `pull_request` sem `pull_request_target` e segredos temporários gerados pelo executor. O histórico das duas execuções retidas foi inspecionado por download autenticado e varredura de logs, JUnit e LCOV. Esse escopo não implica inspeção de objetos retidos inacessíveis na API.

Gitleaks 8.30.1 foi repetido nas quatro revisões alcançáveis e na árvore candidata de 311 arquivos. Cada varredura encontrou os mesmos três falsos positivos da 4.7, provenientes de URLs reservadas de teste. `npm audit` e `pip-audit` consultaram as versões desta instalação e retornaram zero avisos conhecidos. A consulta Python cobriu 47 distribuições, sem omissões. A revisão é limitada aos padrões, versões, arquivos e serviços consultados.

A referência hospedada anterior aprovou 397 testes de backend, 203 de frontend e o build. A validação desta etapa usa clone independente de `24b27d7`, ambiente virtual novo e dependências instaladas pelos manifests. A aplicação coincide com essa revisão. As alterações da candidata são documentais e ainda não têm commit próprio. O banco principal ocupa a porta 5432 e foi preservado. A máquina já possuía as ferramentas. A configuração DEV canônica em 5432 permanece sem execução integral neste host.

| Verificação nova | Resultado |
| --- | --- |
| Instalação e PostgreSQL | Instalação Python e npm concluída, `pip check` sem inconsistências. Nos clusters novos, Alembic chegou a `06_favorites`, os privilégios foram aprovados e a carga chegou a 45 produtos e seis categorias. |
| Testes e build | 397 testes de API e 203 de frontend aprovados. Build do Vite concluído com origem HTTPS de exemplo. |
| API | Swagger e OpenAPI verificados com o TestClient em modo DEV. A API real foi exercitada pelos roteiros Chrome. |
| Fluxos no Chrome | Conta, checkout e administração passaram em 7, 6 e 6 grupos, respectivamente. Os roteiros cobriram cadastro, login, navegação pelo catálogo, carrinho, checkout simulado, pedidos e administração. A consulta externa de CEP foi simulada no roteiro de conta. Os snapshots do domínio e da planilha foram preservados. |
| Pacote candidato | ZIP privado de conferência com 311 arquivos, sem arquivos de ambiente preenchidos, segredos identificados, dumps, backups, dependências instaladas ou logs. Os arquivos foram comparados com o workspace. Foram verificados 137 links relativos. O ZIP é evidência local, fora do método de distribuição oficial. |

## Integração e primeira versão

Após autorização, integrar a candidata em `develop`, validar o novo head do PR e promover a revisão aprovada para `main`. A CI em `main` e a decisão de tratamento do histórico condicionam o segundo ponto de controle. A versão proposta é **v1.0.0**. A [minuta de release](Notas_Release_v1.0.0.md) descreve o ZIP nativo e a clonagem, com distribuição apenas de fontes. A tag histórica continua preservada.

O diff local inclui o README, os índices geral e da Fase 4, o relatório preservado da 4.7, a licença, as atribuições, a minuta da release e este relatório. A aplicação, os manifests e o workflow permanecem conforme `24b27d7`. As operações remotas desta rodada foram consultas e downloads. O repositório continua privado. Nenhum custo foi contratado. A Fase 4 permanece aberta, e a próxima fase planejada é **Fase 5 — Engenharia de Qualidade e Automação**.
