# Fase 02 — Planejamento funcional do e-commerce

> Convertido integralmente do PDF original, com ajuste de formatação para Markdown. O planejamento histórico foi preservado; decisões posteriores constam nos relatórios das fases seguintes.

O PDF original fica no arquivo local em `originais/Fase_02_Planejamento_Funcional.pdf`.

Projeto: Próxima Parada  |  Versão: 1.0  |  Situação: escopo funcional consolidado, sujeito à validação final

Objetivo: definir o comportamento da loja fictícia antes da implementação. O foco do projeto é servir como laboratório de engenharia de QA, com desenvolvimento integral da aplicação antes da fase formal de testes.

## 1. Visão do produto e limites

- Loja virtual fictícia de artigos de viagem, com malas como carro-chefe; vendedor único, sem marketplace.

- 36 produtos fictícios organizados em cinco categorias do menu: Malas, Mochilas, Almofadas, Carteiras e Acessórios.

- Identidade visual aprovada: moderna, limpa e responsiva básica; azul-marinho e azul para navegação e ações, branco/cinza-claro para superfícies, verde para sucesso e vermelho para erros/esgotados.

- Referência de mercado: Bagaggio; evitar excesso de banners, promoções e elementos visuais.

- Pagamentos são exclusivamente simulados; frete gratuito; sem cobrança real, integração com adquirentes ou armazenamento de dados reais de cartão.

- Desktop como prioridade; layout adaptável ao celular sem refinamentos mobile complexos na versão inicial.

## 2. Perfis e permissões

| Perfil | Permissões |
| --- | --- |
| Visitante | Navegar, buscar, filtrar, ver produtos e manter carrinho; precisa autenticar-se para comprar. |
| CLIENTE | Todas as ações do visitante, concluir pedido e consultar apenas os próprios pedidos. |
| ADMIN | Acesso restrito para cadastrar, editar e desativar produtos; ajustar estoque; consultar pedidos. Sem dashboard analítico, gestão de clientes ou atualização de status. |

As APIs administrativas devem aplicar autorização no servidor; ocultar o menu não substitui verificação de permissão. ADMIN não é criado por cadastro público.

## 3. Telas e navegação

| Área | Telas / comportamento |
| --- | --- |
| Loja | Página inicial; catálogo por categoria e resultados de busca; detalhes do produto. |
| Compra | Carrinho; checkout (endereço → pagamento simulado → revisão); confirmação do pedido. |
| Conta | Login; cadastro; meus pedidos; detalhes de pedido; logout. |
| Admin | Área simples com listagem/formulário de produtos, estoque e consulta de pedidos. |

### 3.1. Página inicial

- Cabeçalho com logotipo, busca, conta e carrinho; menu: Malas, Mochilas, Almofadas, Carteiras e Acessórios.

- Banner principal com destaque para malas, banner secundário discreto e cards de produtos selecionados aleatoriamente no carregamento; manter a seleção estável durante a visualização.

- Clique em banner ou card abre produto ou catálogo correspondente; clique em categoria abre o catálogo filtrado.

- Rodapé simples com informações fictícias da loja.

### 3.2. Fluxos principais

Compra: Início → Categoria/Busca → Produto → Carrinho → Login/Cadastro (quando necessário) → Endereço/CEP → Pagamento simulado → Revisão → Confirmação.

Histórico: Login → Minha conta → Meus pedidos → Detalhes do pedido.

Administração: Login ADMIN → Produtos / Estoque / Consulta de pedidos.

## 4. Requisitos funcionais do cliente

### 4.1. Busca de produtos

- Pesquisar por nome, categoria e descrição, ignorando diferenças entre maiúsculas e minúsculas.

- Não exibir sugestões durante a digitação.

- Se não houver correspondências, mostrar mensagem de nenhum produto encontrado.

- Incluir produtos esgotados nos resultados, claramente sinalizados.

### 4.2. Catálogo, filtros e ordenação

- Filtrar por preço e tamanho, com opções específicas por categoria; permitir combinação de filtros.

- Ordenar por preço crescente/decrescente e nome A–Z / Z–A.

- Quando nenhum item satisfizer os filtros, exibir estado vazio; categorias do menu abrem listagem específica.

### 4.3. Detalhes do produto

- Mostrar nome, descrição, preço, imagens, categoria, tamanho, capacidade e cores quando aplicáveis, além da disponibilidade.

- Permitir escolher cor/tamanho e quantidade, quando aplicáveis. O estoque é total por SKU/produto, não por variação.

- Quando estoque = 0, exibir imagem com opacidade reduzida e texto vermelho “Produto esgotado”; impedir adicionar/comprar.

- Quando estoque entre 1 e 3 unidades, exibir aviso “Últimas unidades!”.

### 4.4. Carrinho

- Permitir adicionar itens sem login, editar quantidades e remover itens.

- Persistir o carrinho após atualização da página e preservá-lo após autenticação.

- Recalcular subtotal e total ao modificar itens; impedir quantidade maior que estoque disponível.

- Carrinho não reserva estoque; a disponibilidade deve ser revalidada ao confirmar o pedido.

### 4.5. Cadastro

- Campos obrigatórios: nome, sobrenome, e-mail, CPF, senha e endereço com CEP, rua, bairro, cidade, estado e número. Complemento/apartamento opcional.

- E-mail único; CPF com validação de formato e dígitos verificadores.

- Senha com mínimo de 8 caracteres, ao menos uma letra maiúscula, uma minúscula e um número.

- Sem confirmação de senha nem validação de e-mail na primeira versão; autenticação automática após cadastro.

### 4.6. Login e sessão

- Autenticação por e-mail e senha, com JWT; mensagem genérica para credenciais inválidas.

- Sessão mantida ao atualizar a página até expirar ou ocorrer logout; pedidos acessíveis somente ao dono.

- Carrinho preservado ao efetuar login; sessão expirada exige autenticação novamente.

- Recuperação de senha fora do escopo inicial.

### 4.7. Checkout e endereço

- Exigir autenticação; permitir revisar itens, informar endereço e selecionar Pix, boleto ou cartão de crédito simulados.

- CEP obrigatório com 8 dígitos; consultar serviço público (ex.: ViaCEP) para preencher rua, bairro, cidade e estado; número informado manualmente e complemento opcional.

- CEP inválido/não encontrado gera aviso; indisponibilidade do serviço permite preenchimento manual.

- Frete gratuito; nenhum pagamento real ou dados reais de cartão são processados.

- Na confirmação, validar novamente estoque e registrar pedido com baixa de estoque em operação consistente; impedir venda acima da disponibilidade.

- Após confirmação bem-sucedida, esvaziar carrinho e exibir identificador do pedido.

### 4.8. Histórico de pedidos

- Listar pedidos do cliente com ID; ao selecionar um pedido, mostrar produtos e quantidades comprados.

- Pedidos persistem após logout/login; cliente não cancela pedidos na primeira versão.

- Status não será alterado pelo administrador; para a versão inicial, pedidos confirmados podem manter status fixo “Concluído”.

## 5. Regras transversais e cenários de borda

- Estoque não é reservado pelo carrinho; duas compras simultâneas da última unidade não podem ambas ser aprovadas.

- Produtos desativados deixam de aparecer para compra pública, mas permanecem registrados e podem aparecer em pedidos históricos.

- Preços e totais devem ser recalculados no servidor na confirmação, não confiando em valores enviados pelo navegador.

- Itens, preços e dados essenciais do pedido devem ser preservados no registro histórico, mesmo que o catálogo seja alterado depois.

- Dados de CPF e endereço são fictícios durante o desenvolvimento; armazenar senhas somente com hash seguro.

- Mensagens de erro e validação devem ser claras; respostas de API devem distinguir autenticação ausente e falta de permissão.

## 6. Catálogo: organização e dados

| Categoria do menu | Quantidade |
| --- | --- |
| Malas | 5 |
| Mochilas | 5 |
| Almofadas | 4 |
| Carteiras | 5 |
| Acessórios | 17 |
| TOTAL | 36 |

Campos do catálogo mestre: SKU, nome, categoria do menu, tipo de produto, descrição, preço, tamanho, capacidade, cores disponíveis, estoque, status, nome do arquivo de imagem e características. ID numérico e datas de criação/atualização serão gerados no banco de dados.

Padrão de SKU: sigla do tipo de produto + hífen + sequência de três dígitos (ex.: ML-001, MC-001, PB-001). SKU é identificador comercial único; o ID numérico do banco é independente.

A planilha “Proxima_Parada_Catalogo_36_Produtos.xlsx” contém os 36 registros completos e é o documento mestre dos dados. As imagens reais ainda precisam ser produzidas; a planilha registra apenas os nomes de arquivos previstos.

### 6.1. Inventário resumido dos 36 produtos

| SKU | Nome | Categoria | Preço (R$) | Estoque |
| --- | --- | --- | --- | --- |
| ML-001 | Mala Compacta Mini | Malas | 199,90 | 12 |
| ML-002 | Mala Explorer Bordo | Malas | 349,90 | 10 |
| ML-003 | Mala Voyager Média | Malas | 449,90 | 8 |
| ML-004 | Mala Horizon Grande | Malas | 599,90 | 5 |
| ML-005 | Mala Expedition Extra Grande | Malas | 749,90 | 3 |
| MC-001 | Mochila Travel Pro | Mochilas | 279,90 | 15 |
| MC-002 | Mochila Urban Trip | Mochilas | 189,90 | 9 |
| MC-003 | Mochila Nomad Cabin | Mochilas | 329,90 | 6 |
| MC-004 | Mochila Trek Explorer | Mochilas | 239,90 | 2 |
| MC-005 | Mochila Daylight Flex | Mochilas | 119,90 | 0 |
| AL-001 | Almofada de Pescoço Comfort | Almofadas | 69,90 | 18 |
| AL-002 | Almofada Air Relax | Almofadas | 39,90 | 7 |
| MD-001 | Máscara Sono Leve | Almofadas | 29,90 | 3 |
| MD-002 | Máscara Dream 3D | Almofadas | 49,90 | 11 |
| CT-001 | Carteira Travel Slim | Carteiras | 119,90 | 13 |
| CT-002 | Carteira Passport Plus | Carteiras | 149,90 | 8 |
| CT-003 | Carteira City Zip | Carteiras | 89,90 | 1 |
| CT-004 | Carteira Pocket Minimal | Carteiras | 59,90 | 0 |
| DL-001 | Doleira Safe Trip | Carteiras | 79,90 | 14 |
| TG-001 | Tag de Mala Identifica | Acessórios | 19,90 | 25 |
| TG-002 | Tag de Mala Color Trip | Acessórios | 24,90 | 0 |
| NC-001 | Nécessaire Daily Care | Acessórios | 49,90 | 16 |
| NC-002 | Nécessaire Clear Flight | Acessórios | 39,90 | 9 |
| NC-003 | Nécessaire Organizer Pro | Acessórios | 89,90 | 4 |
| KV-001 | Kit Viagem Frascos Essenciais | Acessórios | 44,90 | 20 |
| GT-001 | Garrafa Térmica Explorer 500 | Acessórios | 89,90 | 18 |
| GT-002 | Garrafa Térmica Voyager 750 | Acessórios | 129,90 | 12 |
| GT-003 | Garrafa Térmica Mini Go 350 | Acessórios | 69,90 | 3 |
| GT-004 | Garrafa Térmica Trail 1000 | Acessórios | 159,90 | 6 |
| GT-005 | Garrafa Térmica Urban Flip 600 | Acessórios | 109,90 | 0 |
| OR-001 | Organizador de Mala Trio | Acessórios | 99,90 | 11 |
| OR-002 | Organizador Compact Duo | Acessórios | 69,90 | 7 |
| OR-003 | Organizador Compress Travel | Acessórios | 119,90 | 2 |
| PB-001 | Power Bank Travel 10000 | Acessórios | 139,90 | 13 |
| PB-002 | Power Bank Nomad 20000 | Acessórios | 219,90 | 5 |
| PB-003 | Power Bank Pocket 5000 | Acessórios | 89,90 | 1 |

## 7. Identidade visual e protótipos

- Nome oficial da loja: Próxima Parada.

- Protótipo inicial azul de oito telas aprovado como referência de layout e navegação.

- Manter paleta azul/branco; propostas verde e vermelho foram rejeitadas como cores dominantes, pois verde e vermelho serão reservados a estados de feedback.

- Alteração aprovada nos protótipos: adicionar CEP obrigatório e autopreenchimento no endereço de cadastro/checkout.

- Protótipos são referência visual, não artefatos implementados nem garantia de comportamento.

## 8. Limites, pendências e critérios de passagem

### Definido para a versão inicial

- Loja com 36 produtos, cinco menus, fluxo completo de compra fictícia, login/cadastro e histórico.

- Administração mínima; sem gestão de status de pedidos, dashboard ou gestão de clientes.

- Estoque por produto; frete grátis; sem pagamento real; responsividade básica.

### A validar na implementação

- Revisão final dos dados da planilha (preços, estoques, descrições, atributos) e produção das imagens.

- Escolha do serviço de CEP e tratamento de campos não retornados; limites e indisponibilidade da consulta.

- Detalhes de interface para produtos com cores/tamanhos, regras de sessão e armazenamento do carrinho.

- Estrutura física das tabelas, endpoints, migrações e decisões de segurança na Fase 03.

Critério para iniciar a Fase 03: este documento e a planilha do catálogo revisados/aprovados, com os protótipos azuis como referência. A documentação formal de testes, automação, CI/CD, observabilidade e IA aplicada a QA ocorrerá após a aplicação estar funcional, conforme o planejamento geral.
