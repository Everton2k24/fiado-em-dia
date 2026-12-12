# Fiado em Dia

MEUCAIXA — GESTÃO DO COMÉRCIO



Documento de especificação funcional e técnica



Versão: 0.1 — Documento inicial de planejamento

Projeto: Sistema de gestão para comércios de bairro (caixa, fiado, vendas e lucro)

Plataforma prevista: Aplicação web responsiva (PWA)

Tecnologias previstas: Lovable + Supabase

Dispositivo prioritário: Smartphone Android



---



1. VISÃO GERAL DO PROJETO



1.1. Objetivo



Desenvolver um sistema digital para auxiliar no controle e na organização das operações internas de um comércio de bairro.



A proposta é substituir ou complementar controles manuais por uma ferramenta centralizada, simples de utilizar e capaz de organizar informações sobre clientes, compras realizadas no fiado, pagamentos, produtos, estoque e movimentações comerciais.



O sistema deverá ser desenvolvido de forma modular, permitindo que novas funcionalidades sejam incorporadas sem exigir a reconstrução completa da aplicação.



1.2. Contexto operacional conhecido



O projeto nasceu a partir da rotina de um pequeno estabelecimento de bairro (mercearia e depósito de bebidas), e o sistema é genérico para qualquer comércio de bairro.



Pelas informações disponíveis:



- A administração da mercearia envolve controle de preços, reposição e atendimento aos clientes.

- O depósito de bebidas possui uma rotina própria de movimentação e entrega de mercadorias.

- O estabelecimento trabalha com vendas realizadas no fiado.

- Existe um controle físico de anotações relacionado às vendas a prazo, organizado em uma pasta com diversas páginas.

- Não foi confirmado como essas páginas são organizadas, nem quais informações são registradas nelas.

- Não foi confirmado como o estabelecimento realiza atualmente o controle de estoque e das vendas à vista.



Essas informações devem orientar o planejamento, mas o sistema não deverá presumir processos que ainda não foram confirmados.



1.3. Princípios do sistema



O desenvolvimento deverá respeitar os seguintes princípios:



1. Simplicidade: operações frequentes devem exigir poucos passos.

2. Clareza: informações importantes precisam ser fáceis de localizar.

3. Confiabilidade: valores e saldos devem ser calculados automaticamente.

4. Rastreabilidade: movimentações financeiras não devem desaparecer silenciosamente.

5. Modularidade: novas áreas poderão ser adicionadas posteriormente.

6. Responsividade: todas as telas deverão funcionar bem em smartphones.

7. Segurança: os dados comerciais e financeiros deverão ter acesso controlado.

8. Consistência: todas as telas deverão utilizar a mesma fonte de dados.



---



2. ESCOPO E EVOLUÇÃO DO SISTEMA



O projeto será dividido em etapas.



2.1. Primeira versão — Controle de fiado



A primeira versão deverá contemplar:



- Cadastro de clientes.

- Consulta e pesquisa de clientes.

- Ficha individual de cada cliente.

- Registro de compras realizadas no fiado.

- Registro de pagamentos.

- Pagamentos parciais e integrais.

- Cálculo automático de saldo devedor.

- Histórico de compras e pagamentos.

- Consulta de clientes com valores pendentes.

- Identificação de movimentações por data.

- Correção rastreável de lançamentos.

- Autenticação e controle de acesso.



O objetivo desta versão é entregar um controle de fiado funcional, confiável e simples.



2.2. Segunda etapa — Produtos e preços



Possíveis funcionalidades:



- Cadastro de produtos.

- Nome e descrição.

- Categoria.

- Preço de venda.

- Custo de aquisição, se necessário.

- Unidade de comercialização.

- Situação do produto (ativo ou inativo).

- Consulta e pesquisa de produtos.

- Atualização de preços.



2.3. Terceira etapa — Estoque



Possíveis funcionalidades:



- Registro de entradas.

- Registro de saídas.

- Ajustes de quantidade.

- Consulta de estoque atual.

- Histórico de movimentações.

- Alertas de estoque baixo.

- Registro de reposições.

- Associação entre produtos e movimentações.



2.4. Quarta etapa — Caixa e vendas



Possíveis funcionalidades:



- Registro de vendas.

- Seleção de produtos.

- Cálculo automático do total.

- Registro da forma de pagamento.

- Cálculo de troco.

- Consulta de movimentações do caixa.

- Histórico de vendas.



2.5. Quinta etapa — Relatórios e gestão



Possíveis funcionalidades:



- Resumo de vendas.

- Valores recebidos.

- Valores pendentes no fiado.

- Movimentações por período.

- Produtos mais vendidos.

- Indicadores de estoque.

- Relatórios financeiros e operacionais.



Importante: as etapas futuras fazem parte da visão do produto, mas não deverão ser implementadas antecipadamente sem planejamento e validação.



---



3. PRIMEIRA VERSÃO — ESTRUTURA FUNCIONAL



3.1. Navegação principal



A aplicação deverá possuir uma estrutura de navegação simples.



Áreas previstas:



1. Início.

2. Clientes.

3. Fiado.

4. Histórico.

5. Configurações.



A navegação deverá ser adequada ao uso em celular, preferencialmente com uma barra inferior ou outra solução mobile-first que facilite o acesso às funções mais utilizadas.



3.2. Tela inicial



A tela inicial deverá apresentar um resumo objetivo da situação do fiado.



Informações previstas:



- Quantidade de clientes cadastrados.

- Quantidade de clientes com saldo pendente.

- Valor total atualmente pendente.

- Total de pagamentos registrados no período selecionado.

- Atalhos para cadastrar cliente, registrar compra e registrar pagamento.

- Movimentações recentes.



Os indicadores deverão ser calculados a partir dos registros reais do banco de dados.



Não utilizar números fictícios como se fossem dados reais da loja.



3.3. Tela de clientes



Deverá apresentar os clientes cadastrados.



Cada item deverá exibir, conforme disponibilidade:



- Nome do cliente.

- Telefone, se informado.

- Saldo atual.

- Situação do cadastro.



Funcionalidades:



- Pesquisar por nome.

- Pesquisar por telefone.

- Abrir ficha individual.

- Cadastrar novo cliente.

- Editar informações cadastrais.

- Identificar clientes com saldo pendente.



A pesquisa deverá funcionar sem exigir que o usuário percorra manualmente toda a lista.



3.4. Cadastro de clientes



Campos previstos:



Obrigatório:



- Nome do cliente.



Opcionais:



- Telefone.

- Observações.

- Identificador complementar, caso necessário.



Regras:



- O sistema não deverá exigir telefone para cadastrar um cliente.

- O nome deverá ser validado.

- O sistema deverá alertar sobre possíveis cadastros duplicados.

- O usuário poderá editar informações cadastrais posteriormente.

- A exclusão de clientes com movimentações financeiras deverá ser bloqueada ou substituída por um processo de inativação.



3.5. Ficha individual do cliente



Cada cliente deverá possuir uma ficha própria.



A ficha será a principal área de consulta do histórico de fiado.



Informações apresentadas:



- Nome do cliente.

- Telefone, quando disponível.

- Saldo devedor atual.

- Total de compras registradas.

- Total de pagamentos registrados.

- Histórico cronológico de movimentações.



Cada movimentação deverá identificar:



- Tipo: compra ou pagamento.

- Valor.

- Data e horário.

- Descrição, quando informada.

- Forma de pagamento, quando aplicável.

- Usuário responsável pelo lançamento, quando houver identificação de usuário.



A ficha deverá oferecer atalhos para:



- Registrar compra.

- Registrar pagamento.

- Consultar histórico.

- Editar dados cadastrais.



3.6. Registro de compra no fiado



O registro de uma compra deverá ser rápido.



Campos previstos:



- Cliente.

- Valor da compra.

- Descrição ou observação opcional.

- Data e horário do lançamento.



Comportamento:



1. O usuário seleciona o cliente.

2. Informa o valor.

3. Opcionalmente descreve a compra.

4. Confirma o lançamento.

5. O sistema registra a movimentação.

6. O saldo do cliente é atualizado automaticamente.

7. O histórico é atualizado.



Regras:



- O valor deve ser maior que zero.

- O sistema não deverá aceitar valores inválidos.

- A movimentação deverá ser vinculada ao cliente correto.

- O lançamento deverá ser persistido no banco de dados.

- O sistema deverá informar quando o registro for concluído.

- Evitar lançamentos duplicados causados por toques repetidos ou falhas de conexão.



3.7. Registro de pagamento



O pagamento poderá ser parcial ou integral.



Campos previstos:



- Cliente.

- Valor recebido.

- Forma de pagamento.

- Observação opcional.

- Data e horário.



Formas de pagamento inicialmente previstas:



- Dinheiro.

- Pix.

- Cartão.

- Outra forma.



Comportamento:



1. O usuário seleciona o cliente.

2. Visualiza o saldo atual.

3. Informa quanto recebeu.

4. Seleciona a forma de pagamento.

5. Confirma o lançamento.

6. O sistema registra o pagamento.

7. O saldo é recalculado.

8. O histórico é atualizado.



Regras:



- O pagamento deve ser maior que zero.

- O sistema deverá informar o saldo atual antes da confirmação.

- Não deverá permitir que um pagamento ultrapasse o saldo pendente sem uma decisão explícita de projeto.

- Pagamentos parciais deverão ser permitidos.

- Pagamentos integrais deverão zerar o saldo, respeitando os cálculos.

- A forma de pagamento deverá ser registrada para consulta posterior.



3.8. Histórico de movimentações



O sistema deverá manter um histórico organizado de todas as movimentações.



Filtros previstos:



- Cliente.

- Tipo de movimentação.

- Período.

- Valor.



O histórico deverá permitir identificar compras, pagamentos e eventuais correções.



Os registros financeiros não deverão ser apagados silenciosamente.



Caso um lançamento esteja incorreto, deverá existir um procedimento de correção rastreável, preservando o registro original e identificando a alteração.



3.9. Consulta geral do fiado



Deverá existir uma área para visualizar os clientes com valores pendentes.



Informações previstas:



- Nome do cliente.

- Saldo atual.

- Data da última movimentação, quando disponível.



Funcionalidades:



- Ordenar por maior saldo.

- Pesquisar cliente.

- Abrir ficha individual.

- Filtrar clientes com saldo pendente.

- Consultar todos os clientes, inclusive aqueles sem saldo.



---



4. REGRAS DE NEGÓCIO



4.1. Cálculo do saldo



O saldo do cliente deverá ser calculado a partir das movimentações financeiras registradas.



Fórmula:



Saldo = Soma das compras − Soma dos pagamentos



Exemplo:



- Compra registrada: R$ 50,00.

- Outra compra: R$ 30,00.

- Pagamento: R$ 20,00.



Saldo pendente: R$ 60,00.



O saldo não deverá depender de um número digitado ou alterado manualmente sem movimentação correspondente.



4.2. Precisão monetária



Os valores deverão ser armazenados de forma apropriada para cálculos financeiros, utilizando centavos inteiros ou tipo decimal adequado.



Não utilizar cálculos monetários baseados em operações de ponto flutuante sem tratamento de precisão.



4.3. Integridade das movimentações



Cada movimentação deverá possuir:



- Identificador único.

- Cliente relacionado.

- Tipo de movimentação.

- Valor.

- Data e horário.

- Descrição opcional.

- Identificação do usuário responsável, quando aplicável.

- Situação do registro.



As movimentações deverão ser independentes dos dados cadastrais do cliente.



Editar o nome ou telefone de um cliente não poderá alterar seu histórico financeiro.



4.4. Correções



A aplicação deverá evitar exclusões definitivas de compras e pagamentos.



Uma correção deverá:



- Identificar o lançamento original.

- Registrar a justificativa, quando necessária.

- Preservar a informação anterior.

- Criar o registro de correção ou estorno.

- Recalcular o saldo.



4.5. Datas



O sistema deverá apresentar datas e horários no padrão brasileiro.



Formato visual preferencial:



DD/MM/AAAA



Os horários deverão respeitar o fuso horário de Brasília, evitando diferenças indevidas entre o momento do lançamento e a apresentação na tela.



---



5. ESTRUTURA INICIAL DO BANCO DE DADOS



A estrutura deverá ser relacional e preparada para expansão.



Tabelas previstas:



5.1. customers



Responsável pelos dados cadastrais.



Campos:



- id

- name

- phone

- notes

- status

- created_at

- updated_at



5.2. transactions



Responsável pelos lançamentos financeiros.



Campos:



- id

- customer_id

- type

- amount

- description

- payment_method

- occurred_at

- created_at

- created_by

- status

- correction_reference_id



Tipos previstos:



- purchase

- payment

- reversal



5.3. profiles



Responsável pelos dados complementares dos usuários autenticados.



Campos:



- id

- display_name

- role

- created_at



5.4. Estrutura e relacionamentos



- Um cliente poderá possuir várias movimentações.

- Uma movimentação deverá pertencer a um único cliente.

- Cada movimentação deverá possuir um identificador único.

- Os registros deverão manter integridade referencial.

- O banco deverá permitir consultas eficientes por cliente e data.



A estrutura final poderá ser refinada durante a implementação, desde que as regras de negócio sejam preservadas.



---



6. SEGURANÇA E CONTROLE DE ACESSO



A aplicação deverá utilizar Supabase Auth para autenticação.



Requisitos:



- Acesso restrito a usuários autenticados.

- Nenhuma informação financeira deverá ficar publicamente acessível.

- Utilizar Row Level Security (RLS) nas tabelas.

- Criar políticas explícitas de leitura, inclusão, alteração e correção.

- Não expor chaves administrativas ou service role no código do navegador.

- Não permitir que qualquer pessoa crie uma conta e obtenha acesso aos dados da loja automaticamente.

- Controlar quem poderá visualizar e alterar movimentações.

- Proteger rotas e telas internas.

- Não utilizar dados reais de clientes durante os primeiros testes.



A aplicação deverá ser testada para confirmar que as políticas de segurança estão efetivamente funcionando.



---



7. INTERFACE E EXPERIÊNCIA DE USO



7.1. Direção visual



O sistema deverá transmitir organização, clareza e confiabilidade.



A interface não deverá parecer um painel administrativo genérico cheio de informações desnecessárias.



Prioridades:



- Hierarquia visual clara.

- Botões fáceis de identificar.

- Textos legíveis.

- Espaçamento adequado.

- Poucas etapas para operações frequentes.

- Feedback visual após ações.

- Estados de carregamento.

- Mensagens de erro compreensíveis.



7.2. Experiência mobile-first



A aplicação será desenvolvida prioritariamente para smartphones Android.



Requisitos:



- Layout adaptável a diferentes tamanhos de tela.

- Campos adequados para digitação por toque.

- Teclado numérico em campos monetários.

- Botões com áreas de toque confortáveis.

- Navegação simples.

- Evitar tabelas largas que exijam rolagem horizontal.

- Não depender de hover para acessar funcionalidades.

- Não esconder ações importantes em menus difíceis de encontrar.



7.3. Instalação



A aplicação deverá ser preparada como PWA, permitindo sua instalação na tela inicial do Android por meio do navegador.



A instalação não deverá ser confundida com publicação na Play Store.



---



8. REQUISITOS TÉCNICOS



8.1. Aplicação



Desenvolvimento inicial pelo Lovable.



A estrutura deverá ser organizada, reutilizável e preparada para manutenção.



8.2. Banco de dados e backend



Utilização do Supabase para:



- Banco de dados PostgreSQL.

- Autenticação.

- Persistência das informações.

- Controle de acesso.

- Comunicação entre a aplicação e o banco.



8.3. Persistência



Os dados deverão permanecer salvos após:



- Fechar o navegador.

- Atualizar a página.

- Sair da conta.

- Abrir a aplicação novamente.



8.4. Conectividade



A primeira versão deverá priorizar funcionamento online.



Não presumir que a aplicação funcionará completamente offline apenas por ser uma PWA.



Uma futura funcionalidade offline exigirá armazenamento local, fila de sincronização, tratamento de conflitos e testes específicos.



8.5. Backup e continuidade



Antes da utilização comercial, deverão ser definidos procedimentos de backup e recuperação.



O projeto não deverá depender exclusivamente de uma única sessão ou dispositivo para preservar os dados.



---



9. TESTES E CRITÉRIOS DE ACEITAÇÃO



A primeira versão somente deverá ser considerada funcional após passar pelos seguintes testes:



Cadastro



- Cadastrar cliente.

- Editar cliente.

- Pesquisar cliente.

- Identificar possíveis duplicidades.

- Abrir ficha individual.



Compras



- Registrar uma compra.

- Confirmar atualização do saldo.

- Consultar a movimentação no histórico.

- Verificar persistência após atualizar a aplicação.



Pagamentos



- Registrar pagamento parcial.

- Registrar pagamento integral.

- Confirmar atualização do saldo.

- Verificar forma de pagamento.

- Impedir valores inválidos.



Integridade



- Confirmar que o saldo corresponde às movimentações.

- Verificar que alterações cadastrais não afetam o histórico.

- Testar correções e estornos.

- Evitar duplicidade de lançamentos.



Segurança



- Testar acesso sem autenticação.

- Verificar políticas RLS.

- Confirmar que usuários não autorizados não conseguem consultar os dados.

- Verificar que credenciais administrativas não estão expostas.



Interface



- Testar em smartphone Android.

- Testar formulários.

- Testar navegação.

- Verificar legibilidade.

- Verificar comportamento em diferentes tamanhos de tela.



---



10. MÉTODO DE DESENVOLVIMENTO



O desenvolvimento deverá acontecer em etapas controladas.



Etapa 1 — Planejamento: concluir esta especificação, esclarecer decisões pendentes e validar o fluxo de utilização.



Etapa 2 — Estrutura inicial: criar o projeto, configurar a integração com Supabase, autenticação e banco de dados.



Etapa 3 — Interface: implementar navegação, tela inicial, clientes e fichas individuais.



Etapa 4 — Movimentações: implementar compras, pagamentos, cálculo de saldos e histórico.



Etapa 5 — Segurança: revisar autenticação, RLS, validações e integridade dos dados.



Etapa 6 — Testes: realizar testes completos com dados fictícios.



Etapa 7 — Validação prática: apresentar a aplicação para avaliação e verificar se o fluxo realmente atende à rotina de um comércio de bairro.



Etapa 8 — Expansão: planejar os próximos módulos com base nas necessidades confirmadas.



---



11. DECISÕES AINDA PENDENTES



As seguintes questões precisam ser esclarecidas ou decididas antes da especificação final:



1. A organização da pasta física de fiado e a forma como os registros são associados aos clientes.

2. Quais informações são realmente necessárias no cadastro de cada cliente.

3. Se as compras serão registradas apenas pelo valor total ou também com descrição dos produtos.

4. Se será necessário registrar datas de vencimento.

5. Se haverá mais de uma pessoa utilizando o sistema.

6. Quais permissões cada usuário terá.

7. Como deverá funcionar a correção de lançamentos.

8. Quais informações deverão aparecer na tela inicial.



As decisões não confirmadas deverão permanecer identificadas como pendentes, sem serem transformadas em requisitos definitivos por suposição.



---



12. RESULTADO ESPERADO



Ao concluir a primeira versão, o comércio deverá ter uma aplicação capaz de organizar digitalmente seus registros de fiado.



O responsável pelo atendimento deverá conseguir localizar um cliente, consultar seu saldo, registrar uma nova compra ou pagamento e visualizar o histórico de movimentações sem precisar realizar cálculos manualmente.



A aplicação deverá ser simples na utilização, mas organizada internamente para permitir a evolução futura para um sistema de gestão mais amplo.



Objetivo final do projeto: construir uma ferramenta útil para a operação real de um comércio de bairro, com estrutura técnica consistente, segurança adequada e possibilidade de expansão.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/115e8f13-0eb2-4a85-b53d-90898cb5ebb6).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
