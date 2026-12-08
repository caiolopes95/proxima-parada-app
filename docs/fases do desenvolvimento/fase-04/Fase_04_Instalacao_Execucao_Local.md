# Entrega 4.4 — Padronização da instalação e execução local

**Data** 07/12/2026

**Parecer técnico** APROVADA COM RESSALVAS, pendente de avaliação do responsável.

O [roteiro de instalação local](../../Instalacao_Local.md) cobre a primeira execução em Windows e PowerShell, desde o provisionamento do PostgreSQL até a verificação no navegador. Ele detalha os papéis de manutenção e aplicação, o armazenamento local de credenciais, as migrações, a carga fictícia e a criação supervisionada de um administrador. O README e os índices apontam para o roteiro.

## Ambiente e resultado

A validação usou um clone local limpo da revisão `44106cf`, com Python 3.12.6, Node.js 26.13.1, npm 11.20.0 e PostgreSQL 17.11. O ambiente virtual e `node_modules` foram instalados de novo. O resultado cobre essas versões em Windows.

| Verificação | Resultado |
| --- | --- |
| Instalação Python | pip atualizado de 24.2 para 26.3 somente no ambiente virtual. Dependências instaladas a partir dos manifests e `pip check` sem inconsistências. A instalação resolveu, entre outras versões, FastAPI 0.165.2, SQLAlchemy 2.1.10, Alembic 1.20.1 e HTTPX 0.29.0. |
| Instalação frontend | `npm ci` concluiu a partir do lockfile. O npm emitiu aviso sobre a política de scripts de instalação do esbuild. |
| PostgreSQL | Instância nova em loopback com banco descartável e ICU pt-BR. Papéis distintos, cadeia Alembic até `06_favorites`, dez tabelas de domínio e privilégios de runtime verificados. |
| Dados fictícios | A planilha validou 36 produtos antes da escrita. A carga inicial mais a escolar resultou em 45 produtos, seis categorias e 85 registros de cor. O banco ainda estava vazio de usuários e pedidos na inspeção após a carga. |
| Inicialização | FastAPI subiu pelo módulo `scripts.serve` e retornou seis categorias em QA. Vite serviu a página inicial e o módulo React. Swagger e OpenAPI responderam pelo TestClient com a aplicação DEV e o banco descartável. O Swagger retornou 404 no servidor QA, conforme a configuração. |
| Endereços e ADMIN | Oito testes existentes aprovaram a consulta de CEP simulada, o cadastro com endereço manual sem ViaCEP e a validação da resposta externa. O bootstrap criou um ADMIN fictício no banco descartável com entrada de terminal simulada. |
| Frontend | 203 testes aprovados e build Vite concluído com origem HTTPS reservada de exemplo. |

## Limites e preservação

O PostgreSQL existente já ocupava a porta 5432. Para preservar esse serviço, a validação usou uma instância descartável em loopback na porta 55444, sob a identidade de banco configurável de QA. O roteiro documenta a configuração DEV canônica em 5432 para uma instalação nova. A combinação exata do roteiro DEV com banco na porta 5432 permanece sem execução integral neste host. O teste usou um clone limpo em uma máquina com ferramentas instaladas.

Os intervalos dos manifests Python continuam permitindo versões diferentes em instalações futuras. O npm exigiu acesso ao registro e a validação do build precisou liberar a inicialização do esbuild pelo ambiente de execução. O aviso de compatibilidade Starlette/TestClient continua registrado como PUB-007.

A execução cobriu os serviços locais por HTTP e os cenários existentes de CEP com respostas simuladas. Consulta externa real, regressão completa do backend, navegação integrada em Chrome e validação em outro sistema operacional ficaram fora desta rodada. Os servidores temporários foram encerrados após a inspeção.

O banco de desenvolvimento, as configurações de segurança, as regras de negócio e os manifests foram preservados. A configuração de isolamento permanente da suíte e do ciclo de vida dos dados de testes continua no escopo da 4.5. Nenhuma pipeline, publicação, contratação ou operação Git remota foi realizada.
