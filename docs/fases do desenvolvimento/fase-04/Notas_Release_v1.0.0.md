# Próxima Parada v1.0.0 — proposta de release

Primeira distribuição pública proposta do Próxima Parada, uma loja fictícia de artigos de viagem e um laboratório full-stack de engenharia de qualidade. A aplicação executa localmente. Use somente dados fictícios. Cartão, PIX e boleto são simulações.

## O que está disponível

- Catálogo com busca, filtros, marcas, variantes e favoritos.
- Cadastro, autenticação, conta, endereço e carrinho.
- Checkout simulado, confirmação e histórico de pedidos.
- Administração de produtos, estoque e pedidos com perfil autorizado.
- API FastAPI com PostgreSQL 17 e migrações Alembic. Interface React, JavaScript, Vite e Tailwind CSS.
- Testes automatizados existentes e CI do GitHub Actions com PostgreSQL descartável e relatórios de execução.

A validação hospedada de referência da Fase 4 aprovou 397 testes de backend, 203 de frontend e o build do Vite. O resultado do commit oficial deverá ser acrescentado após a integração e a confirmação da CI em `main`.

## Download e execução

Após a publicação autorizada, use o código-fonte ZIP da GitHub Release ou clone o repositório. Siga o [README](../../../README.md) e o [roteiro de instalação](../../Instalacao_Local.md) para preparar o PostgreSQL, aplicar as migrações, carregar os dados fictícios e iniciar a aplicação. O ambiente foi preparado para execução local e a consulta automática de CEP requer acesso ao ViaCEP.

A [licença MIT](../../../LICENSE) cobre o código e os materiais que o responsável tem direito de licenciar. Os demais recursos preservam os termos indicados no [documento de atribuições](../../Atribuicoes.md).

A Fase 5 — Engenharia de Qualidade e Automação seguirá após o encerramento autorizado da Fase 4. A expansão da automação, dos testes de performance e da observabilidade permanece no planejamento.
