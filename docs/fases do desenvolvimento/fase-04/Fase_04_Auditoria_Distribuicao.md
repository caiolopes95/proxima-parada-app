# Entrega 4.7 — Auditoria final e validação de distribuição

**Data** 07/12/2026

**Parecer técnico** Validação aprovada. A distribuição pública aguarda decisões sobre privacidade, direitos dos recursos e condições de distribuição.

A revisão auditada é `24b27d7`, do PR nº 1 para `develop` no acervo privado. O repositório estava privado na consulta autenticada ao GitHub. A auditoria preservou o histórico Git e não fez merge, push, publicação ou mudança de visibilidade.

## Histórico, privacidade e segurança

| Verificação | Resultado |
| --- | --- |
| Escopo | Quatro commits alcançáveis pelas referências Git, 329 blobs únicos históricos e 306 arquivos na árvore auditada. `git fsck --full --strict` passou no clone remoto. |
| Credenciais | Gitleaks 8.30.1 sinalizou três ocorrências de `generic-api-key`, todas classificadas como falsos positivos após revisão. As três contêm a mesma URL demonstrativa em domínio reservado, em documentação, evidência JSON e um teste. Varreduras complementares localizaram URLs autenticadas de exemplo, placeholders ou fixtures. Nenhuma credencial real foi identificada no escopo analisado. |
| Dados e material interno | A árvore contém os seis exemplos de ambiente, as fontes fictícias do catálogo e os relatórios históricos. A verificação de caminhos em todos os commits não encontrou arquivos de ambiente preenchidos, pgpass, dumps, backups, logs, PDFs originais ou evidências locais ignoradas. Os CPFs formatados identificados aparecem em fixtures. |
| Identidade e referências históricas | O histórico e a tag registram um endereço Git de autoria sem `noreply`. Os documentos também mencionam o identificador da conta, referências operacionais e caminhos Windows. Antes da publicação, cabe ao responsável aprovar a exposição dos metadados de autoria e dos registros históricos. Alterar o e-mail de commits futuros não altera as revisões existentes. [Orientação do GitHub sobre e-mail de commit](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) |
| Aplicação e exposição | A revisão conferiu separação de papéis PostgreSQL, identidade do destino, `verify-full` para acesso remoto, origens explícitas, cookies de sessão e controles de autorização. A regressão exercitou esses contratos. Homologação de TLS público e limites contra abuso continuam condicionados a uma eventual hospedagem, conforme PUB-005 e PUB-006. |

## Dependências e direitos de distribuição

- **Avisos conhecidos.** `npm audit` retornou zero avisos para a árvore de 155 dependências do lock. `pip-audit` retornou zero avisos para as 47 distribuições do ambiente Python instalado no clone e zero omissões. `pip check` passou. Os resultados se referem às versões instaladas e às bases consultadas nesta data. O aviso de compatibilidade Starlette/TestClient continua registrado como PUB-007.
- **Licenças de dependências.** Todas as entradas npm declaram licença no lock. O inventário inclui CC-BY-4.0 em `caniuse-lite`, MPL-2.0 em Lightning CSS e BlueOak-1.0.0 em `graceful-fs`. No Python, a revisão consultou expressões de licença, classificadores e os campos legados de metadados. O Psycopg e o wheel binário declaram LGPL-3.0-only. Dos 47 pacotes instalados, 45 apresentam arquivos identificados como licença ou aviso no inventário. O pacote verificado distribui fontes e manifests. Se houver decisão de distribuir um build ou incluir dependências instaladas, revisar o conteúdo efetivo desse artefato e os avisos e atribuições correspondentes.
- **Recursos do projeto.** O inventário cobre 86 WebP, um PNG do protótipo, dois SVG e uma planilha. Os WebP têm perfis ICC e a inspeção de contêiner não encontrou blocos EXIF ou XMP. O PNG tem um bloco com marcador C2PA, cuja assinatura e cadeia de procedência não foram verificadas. Os 12 XMLs e relacionamentos da planilha não apontam para destinos externos. A revisão de metadados e a inspeção visual anterior da 4.2 ainda deixam pendente a comprovação de direitos para distribuição pública de imagens, protótipo, identidade visual e documentos de origem. Os estilos do frontend referenciam fontes de sistema e o pacote não inclui arquivos de fontes.
- **Licença do projeto.** A árvore auditada não contém um arquivo `LICENSE`. A escolha de modalidade de distribuição e de eventual licença continua reservada ao responsável. A visibilidade pública no GitHub, por si só, não concede uma licença de código aberto. [Documentação do GitHub sobre licenças](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository)

## Validação do pacote

O clone limpo foi baixado da branch remota e comparado à árvore auditada. A partir dele foi gerado um ZIP privado de fontes com finais de linha canônicos do Git. Os nomes e os 306 conteúdos do ZIP foram comparados com os blobs da revisão. O primeiro ZIP, gerado com conversão de finais de linha ativa no Windows, apresentou divergências de bytes e foi substituído pelo pacote de verificação canônico.

| Execução | Resultado |
| --- | --- |
| GitHub Actions em Ubuntu | 397 testes de backend e 203 de frontend sem falhas ou erros nos artefatos JUnit. Build do Vite aprovado, LCOV presente. Execução histórica `47949273617`, preservada no acervo privado. |
| Clone limpo no Windows | Instalação fresca das dependências, 397 testes de backend e 203 de frontend aprovados. As migrações chegaram a `06_favorites` com 45 produtos fictícios, seis categorias e papéis verificados. O cluster temporário foi encerrado. Build do Vite aprovado com origem reservada de exemplo. |

Os JSON de auditoria e o ZIP de conferência ficam em armazenamento local ignorado pelo Git. Seu conteúdo não foi publicado.

## Decisões antes da Entrega 4.8

1. Confirmar quais metadados de autoria e documentos históricos podem ficar públicos. Caso algum item deva permanecer privado, aprovar um tratamento do histórico antes de alterar a visibilidade.
2. Comprovar direitos e condições de distribuição dos recursos ou autorizar sua substituição ou exclusão do pacote candidato. Aprovar a modalidade e eventual licença do projeto e o escopo de avisos de terceiros.
3. Revisar o pull request e aprovar expressamente a operação de publicação e o conjunto de referências e artefatos que ficarão públicos.
