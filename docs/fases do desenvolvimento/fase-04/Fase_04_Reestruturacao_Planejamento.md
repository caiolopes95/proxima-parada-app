# Entrega 4.3 — Reestruturação do planejamento e documentação

**Data** 07/12/2026

**Parecer técnico** APROVADA COM RESSALVAS, pendente de avaliação e aprovação do responsável.

## Resumo executivo

A Fase 4 passa a organizar a execução local e a distribuição do Próxima Parada pelo GitHub. O projeto serve ao estudo de engenharia de qualidade e à demonstração de competências de QA. O plano de hospedagem em nuvem ou VPS foi substituído. A revisão foi documental e preservou o código, os dados, as dependências e a configuração de segurança.

## Diagnóstico e arquivos analisados

A revisão partiu de 298 arquivos versionados. O mapeamento incluiu 30 arquivos Markdown, cinco páginas HTML de homologação, sete JSON de contratos, catálogo ou evidências em `docs/`, a planilha do catálogo e o PNG do protótipo. Também foram consultados `.gitignore`, os seis exemplos de ambiente, `backend/.python-version`, requisitos Python, migrações Alembic, configurações e scripts de banco e inicialização, `pytest.ini`, fixtures de API, `frontend/package.json`, `package-lock.json`, roteiros Chrome, CSS e configuração do Vite. Os WebP foram inventariados e o resultado da inspeção visual e de metadados da 4.2 foi consultado.

| Encontrado | Tratamento |
| --- | --- |
| Índices ativos ainda apresentavam publicação e infraestrutura como objetivo vigente. O README registrava a 4.3 como não iniciada. | Adotado o plano local, com distribuição pelo GitHub sujeita à aprovação. |
| O planejamento da Fase 1 previa hospedagem pública, PostgreSQL em nuvem e definição posterior da infraestrutura. A 4.1 registrava condições de TLS e infraestrutura e a 4.2 registrava ausência de homologação remota. | A Fase 1 recebeu indicação de substituição. Os relatórios e JSON das entregas 4.1 e 4.2 foram preservados integralmente. |
| A busca textual na baseline não encontrou Hostinger, Vercel, Render, Neon ou VPS como destino de hospedagem. Havia referências genéricas a nuvem, provedor, domínio e origens HTTPS. | As origens reservadas `example.invalid` foram tratadas como exemplos. Os requisitos de QA e produção continuam documentados como meios de preservar a portabilidade. |
| O README do banco apresentava a revisão `04_auth_address_delete` em registros antigos. O guia de testes misturava comandos históricos e instruções correntes. | Os guias passaram a identificar o head `06_favorites` e o procedimento atual. A base manual e os registros históricos foram preservados. |
| Links do índice e dos planejamentos antigos apontavam para PDFs, mostruário e evidências locais. | A navegação do clone usa destinos versionados. As referências aos originais e evidências continuam identificadas como locais. |
| A busca automática de endereço usa ViaCEP. | O README identifica a consulta que precisa de internet e o preenchimento manual disponível. |

## Nova estrutura da Fase 4

**Fase 4 — Preparação, Distribuição e Publicação do Projeto no GitHub**

1. **4.1** — Preparação do projeto.
2. **4.2** — Versionamento e GitHub.
3. **4.3** — Reestruturação do planejamento e documentação.
4. **4.4** — Padronização da instalação e execução local.
5. **4.5** — Isolamento de ambientes e dados de testes.
6. **4.6** — Pipeline de integração contínua (CI).
7. **4.7** — Auditoria final e validação de distribuição.
8. **4.8** — Publicação oficial e encerramento.

A CI básica planejada para a 4.6 usa GitHub Actions para instalar dependências, executar os testes existentes de backend e frontend, usar PostgreSQL temporário e isolado quando necessário, validar o build e registrar os resultados. Pipelines avançadas, expansão da automação web e mobile, performance, monitoramento, indicadores e IA aplicada a QA pertencem à Fase 5. [Planejamento vigente](README.md).

## Arquivos entregues

| Arquivo | Alteração |
| --- | --- |
| [README principal](../../../README.md) | Identidade e autoria, arquitetura e funcionalidades existentes, pré-requisitos, variáveis, PostgreSQL, migrações, catálogo fictício, inicialização, API, testes, build e segurança. Distingue histórico, QA existente e roadmap. |
| [Índice geral](../../README.md) e [índice de fases](../README.md) | Situação atual, navegação e disponibilidade dos registros locais. |
| [Índice da Fase 4](README.md) | Novo objetivo, sequência, CI, portabilidade e engenharia de qualidade. |
| [Guia PostgreSQL](../../../database/README.md) e [guia de testes](../../../tests/README.md) | Requisitos atuais de papéis e schema, revisão das migrações e uso de banco dedicado para testes. |
| [Planejamento da Fase 1](../fase-01/Fase_01_Planejamento_Arquitetura_QA.md) e [planejamento da Fase 2](../fase-02/Fase_02_Planejamento_Funcional.md) | Situação do plano de hospedagem no documento da Fase 1 e localização dos PDFs originais arquivados. |
| Este relatório | Novo registro da entrega e da auditoria preliminar. |

As aprovações com ressalvas, a correção PUB-001, a separação de ambientes de PUB-002 e o resultado de PUB-003 no escopo da 4.2 continuam consultáveis. Os JSON de validação e a tag `v0.1.0` permanecem como registros da baseline. [Relatório 4.1](Fase_04_Preparacao_Publicacao.md) · [Relatório 4.2](Fase_04_Versionamento_GitHub.md) · [Baseline técnica 4.1](validacao-publicacao.json) · [Registro técnico 4.2](versionamento-validacao.json).

## Auditoria preliminar para distribuição pública

| Área | Resultado e pendência |
| --- | --- |
| Segredos e configuração | A busca por padrões de tokens, chaves privadas e URLs autenticadas não identificou credenciais reais. As seis configurações rastreadas são exemplos. Referências a senha, segredo e CPF incluem campos, placeholders e fixtures. A 4.7 deve repetir a revisão com varredura de histórico. |
| Backups, logs, dumps e evidências | O inventário não encontrou backups, dumps, logs, pgpass ou chaves entre os rastreados. O teste de regras de exclusão confirmou caminhos representativos. Planilha e JSON do catálogo continuam rastreados como fontes de dados fictícios. |
| Dados pessoais, caminhos e material interno | Os registros históricos incluem identidade autorizada de autoria, identificador da conta pessoal, referências operacionais e corporativas, caminhos de instalação Windows, referências a evidências locais e contagens do ambiente de desenvolvimento. A 4.7 deve decidir quais registros e metadados são adequados ao público. Os originais em PDF, capturas e evidências privadas continuam fora do conjunto rastreado. |
| Licenças de dependências | As 155 entradas de dependências do lock npm declaram licença, incluindo MIT, ISC, BSD-3-Clause, 0BSD, Apache-2.0, BlueOak-1.0.0, CC-BY-4.0 e MPL-2.0. Os manifestos Python registram versões e deixam a verificação das licenças transitivas e avisos de redistribuição para a 4.7. Os metadados do lock não comprovam conformidade. |
| Direitos sobre recursos | O inventário inclui 86 WebP, o PNG do protótipo, SVGs, páginas de homologação e a planilha. O frontend referencia fontes de sistema e não foram encontrados arquivos de fonte rastreados. Revisar procedência, direitos e atribuições de imagens, ícones, protótipo, documentos e demais materiais na 4.7. A inspeção de privacidade da 4.2 não substitui autorização de distribuição. |
| Licença do projeto e visibilidade | O repositório permanece privado segundo o último registro autenticado da 4.2. Esta entrega não alterou a visibilidade, não publicou arquivos nem adotou licença. A visibilidade remota não foi consultada novamente. |

### Riscos e pendências herdadas

- **PUB-004** Revisar o instalador pip antes da preparação reproduzível. **PUB-007** Manter rastreável a compatibilidade de Starlette/TestClient e HTTPX.
- **PUB-005 e PUB-006** Homologação de HTTPS/TLS/cookies e limites contra abuso permanecem pendentes para uma eventual hospedagem.
- O checkout autenticado completo continua sem repetição no Chrome após PUB-001. Os roteiros Chrome legados podem precisar de adaptação para CI Linux.
- A preparação de um clone limpo, a revisão de metadados e licenças e a auditoria do histórico Git continuam pendentes. O parecer desta entrega não autoriza tornar o repositório público.

## Validação e limites

A conferência documental cobriu links Markdown relativos, comandos npm e módulos Python, cadeia de migrações, configuração DEV/QA/produção, exemplos de ambiente, execução dos testes e escopo do diff. Os links locais da API foram confrontados com as rotas do código. O diferencial inclui somente Markdown e preserva os relatórios e evidências versionadas das entregas anteriores. A revisão do texto acrescentado não encontrou segredos.

Esta entrega não executou instalação em clone limpo, migrações, importações, build, regressões, rotas HTTP ou nova inspeção forense de binários. Nenhuma funcionalidade, regra de negócio, dependência, configuração, infraestrutura ou dado foi alterado. Nenhum serviço foi contratado. Não houve push, merge ou publicação.

## Recomendações para a Entrega 4.4

1. Executar o roteiro em um clone limpo com PostgreSQL 17, sem aproveitar dependências, banco, credenciais ou arquivos `.env` existentes.
2. Validar as versões suportadas, a preparação do pip, papéis e privilégios, a collation usada pelo catálogo, as migrações e a carga dos dados fictícios.
3. Registrar a inicialização de Vite e FastAPI, a documentação da API, a consulta com e sem ViaCEP e o bootstrap supervisionado de ADMIN. Documentar diferenças entre PowerShell e os ambientes adicionais efetivamente verificados.

A avaliação e a aprovação do responsável encerram esta etapa. A Entrega 4.4 permanece pendente.
