# Fase 4 — Preparação, Distribuição e Publicação do Projeto no GitHub

O Próxima Parada é um projeto educacional e de portfólio de QA, com execução local e distribuição pública pelo GitHub condicionada à aprovação do responsável. O plano anterior de hospedagem em nuvem ou VPS foi substituído. Uma eventual hospedagem poderá ser retomada por decisão futura.

| Entrega | Escopo e estado |
| --- | --- |
| 4.1 — Preparação do projeto | **APROVADA COM RESSALVAS.** Preserva a baseline, a correção do PUB-001 e as ressalvas. [Relatório 4.1](Fase_04_Preparacao_Publicacao.md) |
| 4.2 — Versionamento e GitHub | **APROVADA COM RESSALVAS.** Repositório privado e tag `v0.1.0`. [Relatório 4.2](Fase_04_Versionamento_GitHub.md) |
| 4.3 — Reestruturação do planejamento e documentação | Parecer técnico com ressalvas e prosseguimento para 4.4 autorizado. [Relatório 4.3](Fase_04_Reestruturacao_Planejamento.md) |
| 4.4 — Padronização da instalação e execução local | Roteiro Windows validado com ressalvas. Prosseguimento para 4.5 autorizado. [Relatório 4.4](Fase_04_Instalacao_Execucao_Local.md) |
| 4.5 — Isolamento de ambientes e dados de testes | Banco descartável validado para a API e quatro roteiros Chrome em Windows. Prosseguimento para 4.6 autorizado. [Relatório 4.5](Fase_04_Isolamento_Testes.md) |
| 4.6 — Pipeline de integração contínua (CI) | CI validada no GitHub Actions em Ubuntu, no PR para `develop`. [Relatório 4.6](Fase_04_Integracao_Continua.md) |
| 4.7 — Auditoria final e validação de distribuição | Clone e pacote de fontes validados. Distribuição pública pendente de decisões sobre privacidade, direitos e licença. [Relatório 4.7](Fase_04_Auditoria_Distribuicao.md) |
| 4.8 — Publicação oficial e encerramento | Preparação local no primeiro ponto de controle. [Relatório 4.8](Fase_04_Preparacao_Versao_Publica.md). |

## Portabilidade e continuidade de QA

Preservar ambientes DEV, QA e produção, origens configuráveis, autenticação e autorização, migrações, segredos por ambiente e papéis distintos de runtime e manutenção do PostgreSQL. A homologação de TLS público, cookies na infraestrutura de destino e limites de abuso depende de um eventual projeto de hospedagem.

A Fase 5 amplia a automação funcional, de API, regressão e integração, incluindo navegadores desktop e mobile, performance, pipelines avançadas de QA, monitoramento, indicadores de qualidade e estudo de IA aplicada a QA.

[Voltar ao índice de fases](../README.md).
