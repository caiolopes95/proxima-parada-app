# Entrega 4.5 — Isolamento de ambientes e dados de testes

**Data** 07/12/2026

**Parecer técnico** APROVADA COM RESSALVAS, pendente de avaliação do responsável.

## Fluxo de teste

O [executor de testes](../../../tests/support/run_isolated.py) cria um PostgreSQL 17 temporário em loopback, com porta livre, banco de nome exclusivo e credenciais geradas por execução. Reconstrói o catálogo fictício a partir do Alembic, da planilha e da carga escolar. O papel de manutenção aplica migrações e prepara as fixtures que precisam de commit. O papel de aplicação permanece sujeito aos privilégios normais verificados por `scripts.verify_database`.

Os processos de teste recebem os parâmetros do cluster temporário. A suíte de API e as quatro fixtures Chrome com escrita recusam configurações fora da identidade descartável antes de abrir conexão. Uma API de navegador verifica também a identidade da conexão antes de capturar seu snapshot inicial. O modo QA seleciona o banco e os serviços de teste continuam exercitando o comportamento de navegação local com as origens DEV esperadas pelas fixtures.

As transações externas, savepoints, snapshots e rotinas de limpeza das fixtures de concorrência foram preservados. O executor encerra e remove o cluster ao sair, inclusive após falha da suíte, desde que confirme o encerramento do servidor. As evidências Chrome continuam em `tests/evidence/`. Os [comandos de execução e cobertura](../../../tests/README.md) documentam os pré-requisitos e as portas dos roteiros.

## Validação

A validação foi executada no Windows, com PostgreSQL 17.11 e o clone preparado na 4.4. O provisionamento, as migrações e a carga precederam cada suíte. A configuração DEV foi recusada pelo pytest antes da coleta e pelas quatro fixtures Chrome antes de iniciarem seus serviços. As regressões da proteção cobrem também produção, destino remoto, porta 5432 e nome do banco principal. O aviso de depreciação de Starlette/TestClient permanece registrado como PUB-007.

A suíte de API aprovou **397 testes**, incluindo seis verificações adicionadas para a proteção do banco. O roteiro Chrome de conta foi atualizado para os controles de acesso e saída da interface atual. A aplicação continua usando os mesmos controles.

Os quatro roteiros Chrome passaram em clusters separados. Conta aprovou sete grupos, checkout e administração aprovaram seis grupos cada, e estabilização aprovou EST-001, EST-002 e EST-003. As evidências registraram rollback, preservação do snapshot do domínio e da planilha. A validação também confirmou a limpeza dos clusters depois da execução. Os roteiros Chrome existentes usam a instalação Windows do navegador. A validação em Linux permanece pendente para a preparação da CI.

## Escopo

A alteração está no suporte de testes e na documentação. O backend, o frontend, os manifests e o banco de desenvolvimento foram preservados. Os roteiros públicos somente de leitura e cotação continuam usando serviços já iniciados. A CI básica e a preparação para distribuição seguem no planejamento das entregas posteriores. Nenhuma operação de publicação ou Git remota foi executada.
