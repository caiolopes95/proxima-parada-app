# Fase 01 — Planejamento da arquitetura e tecnologias

> Convertido integralmente do PDF original, com ajuste de formatação para Markdown. O planejamento histórico foi preservado; decisões posteriores constam nos relatórios das fases seguintes.

> As propostas de hospedagem pública e banco em nuvem abaixo foram substituídas pelo [planejamento vigente da Fase 4](../fase-04/README.md).

O PDF original fica no arquivo local em `originais/Fase_01_Planejamento_Arquitetura_QA.pdf`.

Projeto: laboratório próprio de QA baseado em um e-commerce de vendedor único

Versão 1.0  |  06 de novembro de 2026  |  Situação: planejamento tecnológico inicial concluído; decisões condicionais identificadas

## 1. Visão geral e objetivo

Construir uma aplicação web própria de vendas fictícias, com um único fornecedor (a própria loja), sem marketplace e sem pagamento real. A aplicação será desenvolvida integralmente antes do início da etapa formal de documentação de QA, automação e testes de desempenho. O sistema servirá como laboratório controlado para testes de interface, API, banco de dados, integração, CI/CD, observabilidade e experimentos com IA.

Princípios: escopo enxuto; arquitetura compreensível; custo adicional inicial próximo de zero; desenvolvimento assistido por IA; execução local inicialmente; possibilidade de publicação futura; dados fictícios e nenhuma integração financeira real.

## 2. Arquitetura lógica

Navegador → React/JavaScript → HTTP/JSON → FastAPI/Python → SQLAlchemy → PostgreSQL.

Alembic versiona alterações de esquema. JWT apoia autenticação. APIs REST e documentação OpenAPI/Swagger permitem chamadas via Postman, Insomnia, HTTPX e testes automatizados.

Ambiente local de referência: React em localhost:5173; FastAPI em localhost:8000; PostgreSQL em localhost:5432. Portas ilustrativas e configuráveis. Front-end e back-end podem ser executados sem Docker, caso o notebook não permita contêineres.

## 3. Stack de desenvolvimento

| Camada / área | Tecnologia | Papel / decisão |
| --- | --- | --- |
| Front-end | React + JavaScript | Interface do e-commerce; definido |
| Estilização | Tailwind CSS | Preferência sugerida; confirmar contra CSS tradicional |
| Back-end | Python + FastAPI | Regras de negócio e endpoints REST; definido |
| Persistência | PostgreSQL | Único SGBD escolhido; instância local existente |
| ORM | SQLAlchemy | Mapeamento e consultas ao PostgreSQL; definido |
| Migrações | Alembic | Versionamento do esquema; definido |
| Autenticação | JWT + biblioteca Python | Estratégia definida; biblioteca, expiração e fluxo ainda a detalhar |
| API/documentação | REST + OpenAPI/Swagger | Contratos e documentação interativa do FastAPI |
| Editor e IA de desenvolvimento | VS Code + OpenAI Codex | Implementação assistida por IA; verificar disponibilidade e limites |
| Versionamento | Git + GitHub | Histórico, repositório e colaboração |
| Dependências | venv + pip; npm | Ferramentas iniciais propostas |
| Estrutura de código | Monorepo | Sugestão: front-end/, backend/, tests/, docs/; a confirmar |

## 4. Stack de engenharia de qualidade

| Camada / área | Tecnologia | Papel / decisão |
| --- | --- | --- |
| Automação web | Playwright + Python | Testes de interface e E2E; definido |
| Orquestração de testes | Pytest | Fixtures, execução e organização; definido |
| Testes automatizados de API | HTTPX + Pytest | Validações de endpoints, contratos e regras; definido |
| Exploração manual de API | Postman ou Insomnia | Escolha final entre as duas ferramentas pendente |
| Relatórios | Allure Report + Playwright Trace Viewer | Evidências, falhas e rastreamento de execução |
| CI/CD | GitHub Actions | Pipelines da aplicação e de testes; definido |
| Carga e desempenho | Apache JMeter | Simulação de usuários e medições; definido |
| Métricas | Prometheus | Coleta de métricas da API/infraestrutura; definido |
| Dashboards | Grafana | Análise de indicadores e comportamento; definido |
| Logs | Logs estruturados em JSON + Grafana Loki | Produção, armazenamento e consulta de logs; definido |
| Agente de coleta | Grafana Alloy | Encaminhamento dos logs ao Loki; definido |
| IA em QA | Agentes de navegador + IA generativa | Geração/revisão de cenários, execução experimental e análise de falhas; ferramentas específicas pendentes |

## 5. Infraestrutura, execução e custo

Primeira versão: tudo local no notebook corporativo autorizado. O PostgreSQL já instalado será reutilizado. O back-end se conecta ao banco por configuração de ambiente; o front-end consome a API local. Nenhuma hospedagem pública é necessária para desenvolver ou testar endpoints.

Docker + Docker Compose: desejável para reprodutibilidade e para subir serviços auxiliares, porém condicionado às permissões administrativas e políticas do notebook. Plano alternativo: execução direta com Python, Node e PostgreSQL já disponíveis. A instalação e execução de Grafana, Loki e Prometheus será avaliada quando a fase de QA começar, considerando os 16 GB de RAM.

Hospedagem de front-end, back-end e banco: deliberadamente adiada até o término da aplicação. Em eventual publicação, usar banco separado na nuvem, sem expor o PostgreSQL do notebook corporativo. Testes de carga devem usar ambiente controlado, não a versão pública gratuita.

Custo: licenças das ferramentas principais podem ser gratuitas/open source; o custo adicional inicial pode ser R$ 0 dentro dos limites aplicáveis. Codex/modelos de IA, CI/CD, hospedagem e infraestrutura podem ter limites de uso ou custos futuros. Nenhuma contratação foi aprovada neste planejamento.

## 6. Uso de inteligência artificial

Durante o desenvolvimento: Codex como agente de implementação para criar e modificar arquivos, propor correções e apoiar configurações; decisões e validações permanecem supervisionadas. O foco do responsável pelo projeto será a engenharia de QA, não escrever manualmente todo o front-end e back-end.

Durante QA: (1) geração e revisão de cenários a partir de requisitos; (2) agentes de navegador para executar fluxos; (3) triagem de falhas usando relatórios e logs; (4) apoio a casos de borda e testes de API. Comparar abordagens tradicionais e assistidas por IA com métricas como sucesso, estabilidade, tempo, intervenções e custo. Não compartilhar credenciais nem dados corporativos com serviços externos.

## 7. Sequência acordada do projeto

### Fase 01 — Planejamento tecnológico

Este documento: arquitetura, stack, ambiente e decisões condicionais.

### Fase 02 — Planejamento funcional

Definir categorias e produtos, módulos, telas, regras de negócio, fluxos e limites da primeira versão.

### Fase 03 — Desenvolvimento completo

Implementar front-end, back-end, APIs e banco; entregar aplicação funcional localmente. Sem iniciar a automação formal por módulo.

### Fase 04 — Engenharia de qualidade

Produzir documentação de QA, plano e cenários, testes de interface e API, evidências, relatórios, CI/CD, carga, observabilidade e análise de falhas.

### Trilha transversal — IA

IA auxilia o desenvolvimento e, posteriormente, experimentos de QA com resultados documentados.

## 8. Decisões pendentes e condicionais

- Definir Tailwind CSS ou CSS tradicional (preferência atual: Tailwind).

- Validar instalação/execução de Docker e Docker Compose no notebook corporativo.

- Escolher Postman ou Insomnia como ferramenta principal de exploração manual.

- Definir biblioteca JWT, política de tokens e armazenamento seguro de senhas.

- Confirmar monorepo, convenções de pastas, arquivos .env e gerenciamento de segredos.

- Escolher ferramentas/modelos específicos de agentes de IA para QA e verificar custos.

- Definir hospedagem pública e eventual banco PostgreSQL na nuvem somente após o sistema estar pronto.

- Detalhar arquitetura de coleta de métricas, instrumentação FastAPI e retenção de logs na fase de observabilidade.

## 9. Critérios para encerrar a fase tecnológica

A arquitetura lógica e a stack base estão suficientemente definidas para iniciar o planejamento funcional. Pendências identificadas são decisões de implementação ou infraestrutura que podem ser resolvidas no momento apropriado. Este documento não é uma especificação funcional, plano de testes ou evidência de que as ferramentas já estejam instaladas.
