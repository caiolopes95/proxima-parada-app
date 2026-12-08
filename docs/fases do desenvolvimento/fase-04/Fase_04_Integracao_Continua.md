# Entrega 4.6 — Pipeline de integração contínua

**Data** 07/12/2026

**Parecer técnico** APROVADA. Os dois jobs passaram na validação hospedada. A integração à `develop` aguarda a revisão do pull request.

O [workflow CI](../../../.github/workflows/ci.yml) define dois jobs independentes em Ubuntu 24.04. Os gatilhos são push em `main` e `develop`, pull requests com destino a essas branches e disparo manual. O token tem permissão somente de leitura do conteúdo, e o checkout usa `persist-credentials: false`.

| Job | Execução | Relatórios |
| --- | --- | --- |
| Backend · API e PostgreSQL | Python conforme `backend/.python-version`, instalação das dependências de teste, `pip check` e PostgreSQL 17 do repositório oficial do projeto PostgreSQL. O executor da 4.5 cria o cluster em loopback, aplica migrações, importa dados fictícios, executa pytest e encerra e remove a instância. | JUnit do pytest. |
| Frontend · Testes e build | Node.js 26.13.1, `npm ci`, suíte existente com cobertura e build Vite com `https://api.example.invalid`. O job valida o build após a instalação mesmo quando os testes falham. | JUnit e LCOV do frontend. |

Os artefatos de teste têm sete dias de retenção e são enviados após a conclusão da suíte, inclusive em caso de falha quando o arquivo foi gerado. O workflow usa credenciais temporárias do executor, sem depender de segredos do projeto. No Linux, o executor inicia o PostgreSQL apenas por TCP em loopback para que o cluster possa ser criado pelo usuário do runner, sem depender do diretório de sockets Unix do sistema. [Imagem Ubuntu do GitHub Actions](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md) · [Instalação oficial do PostgreSQL em Ubuntu](https://www.postgresql.org/download/linux/ubuntu/) · [Documentação de artefatos](https://github.com/actions/upload-artifact).

O workflow tem escopo de integração contínua. Os cenários Chrome, a automação avançada de QA e a publicação da aplicação ficam fora da pipeline básica. Os arquivos da aplicação e os manifests foram preservados.

## Validação

O workflow passou no `actionlint` 1.7.11 e os links internos da documentação foram verificados. Os comandos do backend aprovaram 397 testes, produziram o relatório JUnit e encerraram o cluster descartável. A etapa local de frontend produziu JUnit com 203 testes aprovados e um arquivo LCOV válido. O Vite concluiu o build com a origem de exemplo definida no workflow.

Após o envio autorizado ao repositório privado, os dois jobs concluíram com sucesso em Ubuntu no commit `2c9a38a`. Os arquivos JUnit baixados do GitHub registram **397 testes de backend e 203 de frontend**, sem falhas ou erros. O artefato do frontend inclui LCOV. O job confirmou o build do Vite e o backend passou usando o PostgreSQL 17 descartável. O PR nº 1 e a execução `47948909163` permanecem no acervo privado.
