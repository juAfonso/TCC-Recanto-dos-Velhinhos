# SAGE — Memória do Projeto

> Última atualização: 2026-12-12
> TCC do IFRJ Campus Pinheiral — sistema web para a ILPI "Recanto dos Velhinhos
> Francisco Gonçalves Barbosa". Repositório: `TCC-Recanto-dos-Velhinhos`
> (GitHub, usuário juAfonso).
>
> **Regra de manutenção:** ao tomar uma decisão nova ou reverter uma antiga,
> atualize este arquivo no mesmo commit. Decisão sem data aqui é decisão que
> alguém vai redescutir do zero na próxima sessão.

---

## O que é o projeto

Sistema web para apoiar a gestão da ILPI (Instituição de Longa Permanência
para Idosos) Recanto dos Velhinhos, em Pinheiral/RJ. Escopo definido por PRD
e 16 casos de uso (CSU01–CSU15, reorganizados em 2026-11-11 a partir do DER,
mais o CSU16 Conferir Doação, separado do CSU01 em 2026-12-10),
cobrindo doações, campanhas, notícias e página institucional, gestão de
pessoas (com os direitos do titular de dados, LGPD), voluntariado, vagas,
itens necessários, solicitações externas de evento/campanha, chave Pix,
aviso de privacidade, configurações e auditoria.

**O Recanto dos Velhinhos vai efetivamente usar em operação a versão que o
grupo está produzindo no TCC** — não se trata de um protótipo acadêmico à
parte do produto real que a instituição usaria depois. Isso importa porque
qualquer limitação da infraestrutura gratuita escolhida (ver Stack técnica)
afeta o sistema que a instituição vai usar de fato, não só uma demo de
entrega.

**Escopo fora do sistema:** cadastro de residentes, controle de medicamentos,
controle de estoque e IA generativa aparecem num resumo de proposta separado
(mais amplo, para submissão de evento), mas **não fazem parte do PRD/TCC**.
Se alguém trouxer essas features achando que estão no escopo, a referência
correta é o PRD + os 10 CSUs, não o resumo de proposta.

## Stack técnica

- **Hospedagem:** Vercel, no plano gratuito, nesta fase. Implicações
  conhecidas e já registradas no spec.md: sem domínio próprio, sem SLA/suporte
  pago, e possível hibernação do banco após inatividade (pode afetar
  pontualmente prazos como o de disponibilização do comprovante Pix).
  **Só a `main` é publicada (decidido em 2026-10-06).** O `vercel.json` desliga
  os deploys de preview das outras branches (`git.deploymentEnabled`). Motivo:
  cada preview criava uma branch no Neon, e com `main`, `dev` e as branches
  de teste de cada pessoa o limite de ~10 do plano gratuito estourou (deploy
  falhou em "Provisioning Integrations"). Os previews também nasciam com banco
  vazio, sem utilidade. Para testar uma branch, use `npm run dev`.
  **A API é uma função só (decidido em 2026-10-06).** O Hobby aceita no
  máximo 12 funções por deploy, e a fase 4 chegou a 19: o deploy de produção
  falhou e o site ficou na fase 3. Agora só `api/index.js` é função; as rotas
  ficam em **`rotas/`** (antes `api/`), com a mesma estrutura e os mesmos
  endereços. **Rota nova vai em `rotas/`, nunca em `api/`** — senão volta a
  contar no limite. Plano Pro descartado (custo mensal). research D1.
- **Banco:** Neon (PostgreSQL) — relacional, plano gratuito, confirmado que
  não exige cartão de crédito. Mantém o modelo relacional já implícito no PRD.
- ~~C#, MySQL, Visual Studio~~ — stack original do TCC, **abandonada** em
  favor de Vercel + Neon para viabilizar hospedagem sem custo algum (nem
  hospedagem nem domínio, nesta fase). Se alguém reintroduzir suposição de
  C#/MySQL num plano técnico, é sinal de que está partindo de uma versão
  desatualizada deste arquivo.
- **Banco NoSQL descartado explicitamente pelo orientador** — não se encaixa
  no tipo de dado do SAGE (mais adequado a mídia/dados desestruturados); rota
  Firebase/Firestore está fora de cogitação.
- **Arquitetura (decidida em 2026-09-04):** HTML/CSS/JS estáticos + funções
  serverless em `/api` na Vercel. **Não** usar Next.js/React — a decisão foi
  manter as páginas do protótipo praticamente como estão e trocar apenas a
  camada mock (`assets/js/data.js`) por chamadas `fetch` à API. Justificativa
  registrada no Princípio I (simplicidade) da constituição: sem build step e
  sem curva de React para um time de 6 pessoas com prazo fixo. Custo aceito:
  sem componentização, algum HTML repetido entre páginas.
- **Upload de arquivos:** Vercel Blob. Cobre currículos (privados) e a
  imagem de cada notícia (pública, FR-032b). **Dois stores (decidido em
  2026-10-06):** na Vercel o acesso é escolhido ao criar o store, então há um
  privado (`SAGE-CURRICULOS`, currículos) e um público (imagens, fase 11 —
  **ainda a criar** em 2026-10-07; o código já está pronto).
  Na Vercel a autenticação é por OIDC (`BLOB_STORE_ID`, sem token guardado);
  token só no `.env.local`, para testar arquivo no `npm run dev`. O currículo **não** usa URL
  assinada: a função do Painel confere o login e repassa o arquivo, para o
  link nunca sair do servidor (research D3). O anexo de
  comprovante bancário (FR-010b) **saiu em 2026-10-04**. A
  autorização de responsável legal de menores **saiu do Blob em 2026-10-03**:
  passou a ser entregue em papel na sede (ver "Alinhamento com o texto do
  TCC"). A Vercel não tem disco
  persistente, então salvar em pasta local não é opção.
- **Testes (decidido em 2026-09-04):** automatizados só nas regras críticas —
  não-duplicação de confirmação de doação (FR-050), geração de protocolo,
  anonimização (FR-055) e controle de acesso por perfil (FR-047). O restante
  é verificado manualmente pelos portões da constituição (acessibilidade,
  responsividade, dados, acesso).
- **Sem API de pagamentos.** Ver a decisão de Pix estático em "Decisões já
  tomadas" — nenhum provedor de pagamentos será contratado ou integrado.
- **E-mail: SMTP do Gmail institucional, via `nodemailer` (decidido em
  2026-09-23).** A instituição confirmou que **não tem domínio próprio e não
  quer registrar um**. Isso inverteu a decisão anterior, que era Resend via
  `fetch`. Motivo: sem domínio, um provedor terceiro enviando como
  `algo@gmail.com` não passa na verificação DMARC — o gmail.com não autoriza
  terceiros a enviar em seu nome — e a mensagem vira spam. Pelo SMTP do
  próprio Gmail é o Google que entrega, e autentica. Gratuito, limite de ~500
  mensagens/dia contra um uso esperado de 20 a 50 por **mês**.
  **Atenção — a justificativa antiga do `research.md` dizia o contrário**
  ("SMTP direto tem entregabilidade pior sem domínio"). Está errada e foi
  corrigida. Se alguém reabrir esse assunto partindo dela, está lendo versão
  desatualizada.
  Três riscos registrados: é zona cinzenta nos termos do Google; a conta
  precisa ser **institucional e não pessoal** (se for o Gmail de alguém que
  sai da instituição, o envio para); e a senha de aplicativo é credencial —
  vai em variável de ambiente, nunca no repositório. Plano B, se o Google
  bloquear: Brevo/SendGrid enviando de subdomínio do próprio provedor.
  **Conta definida em 2026-10-06:** `recantodosvelhinhos.pinheiral@gmail.com`,
  que é ao mesmo tempo o **contato público** do Recanto e a **conta de envio**
  do sistema (`GMAIL_USER`). A instituição está ciente do uso para envios
  automáticos. Telefone oficial: **(24) 3016-4023** — o (24) 3356-2801 e o
  `contato@recantodosvelhinhos.org.br` do protótipo estavam errados (o
  Recanto não tem domínio). **Endereço oficial (confirmado em 2026-10-17):**
  Rua Francisco Ribeiro de Abreu, 102, Posto Zootécnico, Pinheiral/RJ, CEP
  27198-360 — o do aviso de privacidade. O "nº 60, Centro, 27197-000" da
  página institucional estava errado. Esses valores são o ponto de partida do
  `contato_instituicao` no `db/seed.js`; depois disso, quem edita é a equipe
  pelo Painel, nunca o código.
- **É a terceira dependência npm do projeto**, quebrando a regra de duas. O
  Princípio I exige justificativa escrita para cada uma, e ela está no
  `research.md` D5: escrever SMTP à mão sobre `node:tls` custaria mais do que
  a dependência economiza.
- **O protocolo é o canal primário; o e-mail é complementar.** Sem domínio,
  há risco real de spam — e cair em spam é **pior que falhar**, porque a
  falha de envio o sistema detecta e sinaliza (FR-049a), enquanto a entrega
  no spam é silenciosa. A interface deve dizer "anote este código", não
  "enviamos um e-mail".
- **Runtime:** Node.js **24 LTS** (24.19.0), instalado em 2026-09-05 via
  `winget install OpenJS.NodeJS.LTS`. O plano dizia Node 20, que já chegou ao
  fim de vida — foi corrigido. Verificado que os três recursos nativos que
  sustentam a decisão de quase não usar dependências funcionam: `fetch`
  (e-mail), `scrypt` do `node:crypto` (senha) e `node:test` (testes).
  **Quem for programar precisa instalar o Node na própria máquina** — não
  basta estar na máquina de uma pessoa.
  **Produção fixada no Node 24 (decidido em 2026-11-27).** O `engines` do
  `package.json` dizia `>=24`, e a Vercel segue o `engines` em vez do
  painel: com `>=`, ela usa a versão mais nova que oferece. O painel passou
  a avisar que o próximo deploy subiria no Node 26, em que ninguém testou.
  Agora é `24.x`, igual às máquinas do grupo. Subir de versão é decisão do
  grupo, registrada aqui e trocada no `engines`, nunca só no painel.
- **Fluxo de trabalho:** Spec Kit + Claude Code (VS Code), especificando e
  planejando a partir do PRD antes de implementar.
- **Ambiente de desenvolvimento (decidido em 2026-10-06):**
  1. **Três branches no Neon:** `main` (produção, dados reais), `dev` (na
     máquina de quem programa, com `npm run seed -- --demo`) e `teste`
     (apagada e recriada a cada `npm test`). Nunca rodar `--demo` na `main`:
     o seed marca cada banco como `demo` ou `producao` e recusa misturar.
     **Incidente de 2026-10-06:** a `main` recém-migrada (ainda sem marca)
     recebeu um `seed --demo` de algum computador cuja `DATABASE_URL`
     apontava para ela — com a senha de demonstração, que está no repositório.
     Como não havia dado real, a `main` foi zerada e recriada. Desde então,
     `npm run migrate -- --producao` (com `DATABASE_URL_PRODUCAO`) **marca o
     banco como produção já na criação das tabelas**, e o seed recusa `--demo`
     se a `DATABASE_URL` for igual à `DATABASE_URL_PRODUCAO`. **A URL da `main`
     não deve estar no `.env.local` de ninguém como `DATABASE_URL`.**
     **Branch criada pelo console do Neon nasce com data de validade
     (registrado em 2026-11-24).** O Neon a apaga sozinho na data, e a
     connection string passa a dar `password authentication failed` — foi
     assim que a `dev` e a `teste` antigas "expiraram". Ao criar branch,
     **desmarcar "Expire branch on"** (ou, depois: menu ⋮ da branch →
     "Update expiration"). **Nunca criar `dev` ou `teste` a partir da
     `main`** sem esvaziar em seguida: a cópia leva os dados e a marca de
     produção, e o `seed --demo` recusa rodar. Para esvaziar, no SQL Editor
     **da própria branch** (conferir o nome antes):
     `DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;` e depois
     `npm run migrate` e `npm run seed -- --demo`.
     **Incidente de 2026-11-24:** a `dev` e a `teste` foram recriadas a partir
     da `main` e, no mesmo `.env.local`, a `DATABASE_URL` apontava para a
     `main`. Como a produção só tinha dados inventados, nada real vazou. A
     `dev` foi esvaziada e refeita com o seed de demonstração; as duas
     ficaram sem validade. Para conferir para onde cada variável aponta sem
     expor a senha, compare o início do servidor (`ep-…`) com a aba
     "Computes" de cada branch no Neon.
     **`main_old_2026-10-28…` não se apaga:** o Neon recusa ("vercel
     production branch"), porque a integração Neon–Vercel ainda a marca como
     produção desde a recriação da `main` em 28/10. O site usa a `main` (ativa
     e ligada ao último deploy). Corrigir essa marca pela integração pode
     tirar o site do ar: só com calma e conferindo o site logo depois. Até
     lá, a `main_old` ocupa uma das ~10 vagas do plano gratuito.
     ~~**A `main` ainda está em fase de teste** (2026-10-17, confirmado em
     2026-11-24).~~ **A `main` foi limpa em 2026-11-27 e agora só tem dados
     reais.** Tudo o que o grupo inventou testando na produção saiu: pessoas,
     triagens, doações, campanhas, eventos, notícias, itens, aceites, falhas
     de e-mail, auditoria e históricos de alteração. Ficaram só os dados
     reais, recolocados a partir de uma cópia: a página institucional (as
     cinco seções e as 3 fotos), o aviso de privacidade `2026-10-v2` (sem o
     rascunho v1), as configurações, a chave Pix ativa e a conta do Painel,
     **com a mesma senha de antes**. Foi feito como previsto: zerar o schema
     e recriar com `migrate --producao`, nunca apagando registro por
     registro, que esbarraria na regra de nunca excluir usuário e deixaria
     sobras na auditoria. Zerar o banco não apaga arquivo: os que ficaram sem
     dono no Blob (2 currículos no store privado e a imagem da notícia de
     teste no público) são apagados à mão no painel da Vercel.
     **Daqui em diante, nada de teste na `main`**: o que se cadastrar em
     `recantodosvelhinhos.vercel.app` é dado real do Recanto. Teste só na
     `dev`, com `npm run dev`. Se a banca do TCC (02/12) precisar mexer num
     site, ele tem de ser outro, ligado a outro banco, e nunca a `main`.
     **Site de demonstração da banca (decidido em 2026-11-27).** É um segundo
     projeto na Vercel, do mesmo repositório, ligado à branch `apresentacao`
     do Neon (criada a partir da `dev`, sem validade). Aparece como o site do
     Recanto: identidade, página institucional, fotos, contato e aviso de
     privacidade são **reais**, copiados pela API pública do site do Recanto.
     Todo o resto é **fictício**: pessoas, triagens, doações, campanhas,
     eventos, notícias e itens, e a chave Pix (`.invalid`, para ninguém da
     banca pagar de verdade). Motivo: dado pessoal real não pode ser usado
     para apresentação (LGPD), e o Recanto ainda não tem nenhum. Quem monta
     o banco é o `npm run demonstracao` (`db/demonstracao.js`, com
     `DATABASE_URL_DEMONSTRACAO`), que **apaga e recria** a `apresentacao`,
     passa os cadastros pela própria API (protocolo, consentimento e
     auditoria iguais ao uso real) e mostra **uma vez** senhas aleatórias do
     Painel e de uma doadora; recusa rodar na `main` e na `dev`. Pode ser
     rodado de novo na véspera da banca. **Senhas fáceis para apresentar
     são permitidas nesse banco** (decidido em 2026-11-27), porque nada nele
     é real: ficam em `DEMONSTRACAO_SENHA_PAINEL` e
     `DEMONSTRACAO_SENHA_DOADORA` no `.env.local`, nunca no repositório, e
     `npm run demonstracao -- --so-senhas` troca só as senhas sem apagar o
     cenário. Na `main`, senha fácil continua fora de cogitação. O usuário
     do Painel da demonstração pode ser outro e-mail
     (`DEMONSTRACAO_USUARIO_PAINEL`): o grupo usa o Gmail de teste
     `sage.apresentacao.tcc@gmail.com`, que também é o remetente dos
     e-mails do site da banca, para a banca não ver o e-mail do Recanto
     como login. O e-mail da doadora com senha (Helena) também pode ser
     escolhido (`DEMONSTRACAO_EMAIL_DOADORA`, 2026-12-01), para a banca
     ver chegar o "esqueci minha senha"; sem a variável, fica o fictício
     `.invalid`. O `--so-senhas` aplica a troca. O projeto da Vercel **não** usa a
     integração Neon–Vercel (variáveis cadastradas à mão). ~~Define
     `EMAIL_MODO=console`.~~ **Desde 2026-11-27 o site da banca envia
     e-mail de verdade** pelo Gmail de teste (`GMAIL_USER` e
     `GMAIL_APP_PASSWORD` próprios do projeto, sem `EMAIL_MODO`), para a
     banca ver a confirmação chegar; nunca pelo Gmail do Recanto. Os e-mails
     das pessoas fictícias terminam em `.invalid` e caem em "E-mails que não
     chegaram".
     ~~**Faixa "Site de demonstração"**: aparece no pé de todas as telas
     quando o banco está marcado `demo` (`GET /api/public/ambiente`, lida em
     `utils.js`).~~ **[Reversão] A faixa saiu em 2026-12-01**, com a rota
     `/api/public/ambiente` e o CSS dela: presa no pé da tela, atrapalhava a
     navegação no site da banca. Custo aceito: nada na tela diz que os dados
     são fictícios; quem apresenta avisa a banca. A marca `demo`/`producao`
     do banco continua, porque o seed e o `npm run demonstracao` dependem
     dela para não misturar bancos. Depois da banca, apagar o projeto e a
     branch, ou mantê-los se o grupo quiser seguir mostrando o sistema.
     **Vender o sistema a outras instituições foi levantado pelo grupo em
     2026-11-27 e não está decidido.** Fica fora do escopo do TCC (Inegociável:
     PRD antes); exigiria tirar o Recanto fixo do HTML (logo, termo de adesão,
     mapa, menu e rodapé), plano pago da Vercel (o Hobby não permite uso
     comercial) e conversa com o orientador e o IFRJ sobre quem pode
     comercializar o trabalho.
  2. **`npm run dev` no lugar do `vercel dev`.** Um servidor pequeno em
     `scripts/dev.js`, sem dependência, serve `public/` e as funções de
     `api/` como a Vercel. Motivo: o Vercel CLI exige instalação global e
     login em cada computador, e no Windows o app do Claude instala numa
     pasta isolada que o Prompt de Comando não enxerga.
  3. **O login do Painel é o Gmail institucional**
     (`recantodosvelhinhos.pinheiral@gmail.com`), com senha **própria**,
     gerada pelo seed de produção e mostrada uma única vez — não é a senha
     do Gmail.
  4. **Commits sempre em branch**, com PR para a `main`; nada direto na `main`.
  5. **Fechar o navegador encerra o login** (Painel e doador). O cookie não
     tem `Max-Age`; o limite de 8 h continua conferido no servidor. Motivo: o
     computador da secretaria é compartilhado.
  6. **`EMAIL_MODO=console`** no `.env.local`: no desenvolvimento os e-mails
     (inclusive o link de criar senha) aparecem no terminal do `npm run dev`
     e nada é enviado. Na Vercel, não definir.
- **Doação associativa com e-mail de outra pessoa (decidido em 2026-10-06,
  fase 4).** CPF novo com e-mail que já pertence a outra pessoa cadastrada
  recebe a **mesma mensagem neutra** do FR-006b. Sem isso, o cadastro novo
  colidiria com o e-mail único e quem digitou o e-mail alheio poderia
  tentar ganhar acesso. Mesmo risco residual de descoberta já aceito no D15.
- **Front-end:** já existe um protótipo estático (`recanto-frontend`) com as
  páginas index, login, institucional, doacoes, campanhas, noticias, vagas,
  voluntariado, autoatendimento, consultar-status, solicitar-evento e uma
  pasta `admin/` separada. Ele será integrado ao projeto Spec Kit como base
  do plano técnico — não é descartável, é ponto de partida.
  **Está no repositório em `public/` desde 2026-09-04.**
- **Menu lateral do Painel num arquivo só (decidido em 2026-10-09).** O menu
  estava copiado nas 15 telas de `admin/`. Agora fica em
  `public/admin/menu.html`, e o `admin-guard.js` o busca e o coloca no
  `<aside id="admin-menu">` de cada tela, marcando o link da página aberta.
  **Item novo no menu se inclui só no `menu.html`**; tela nova do Painel usa
  o `<aside>` vazio e carrega o `admin-guard.js`, como as outras. A tela já
  ficava escondida até o servidor confirmar a sessão, então o menu não
  "pisca". Descartado montar o menu em JS (texto do HTML dentro de string,
  pior de editar) e gerar as páginas num build (o projeto não tem build).
  **Menu em duas colunas (decidido em 2026-11-11).** À esquerda, um trilho
  verde-escuro com um botão por seção (Início, Operação, Triagem,
  Comunicação, Privacidade, Sistema); o painel verde-claro com as telas da
  seção, e a tela aberta em verde-escuro, **começa fechado** e abre ao lado,
  por cima da tela, quando se clica no botão da seção; fecha no mesmo
  botão, no Esc ou ao clicar fora (ajuste do mesmo dia: a primeira versão
  deixava o painel sempre aberto). O botão da seção da página aberta tem um
  fio claro. Uma setinha "‹", num botão redondo no meio da borda direita do painel,
  também o fecha. "Sair" fica
  no pé do trilho, para não sumir com o painel. O
  comportamento fica no `admin-guard.js`. Seção nova: um botão
  `.menu-grupo` e um `<nav class="admin-nav">` com o mesmo `data-grupo`,
  ambos no `menu.html`. Rótulo do trilho em 14px (o menor texto do site);
  por isso o trilho tem 108px.
- **Menu e rodapé do Portal num arquivo só (decidido em 2026-10-19).** O
  mesmo mecanismo do Painel: `public/menu.html` e `public/rodape.html`, que
  o `nav.js` coloca no `<header id="portal-menu">` e no
  `<footer id="portal-rodape">` vazios de cada página, marcando o link
  aberto (nas páginas de "Participar", o item do topo). **Item novo no menu
  ou no rodapé se inclui só nesses arquivos.** A área do doador usa
  `data-area="doador"` no `<header>`: o menu esconde "Participar" e mostra
  "Sair", com o logout no próprio `nav.js`. Enquanto o menu carrega, o CSS
  desenha a barra vazia; como ela é fixa, a página não se mexe.
- **Versão do front (atualizado em 2026-09-05):** vale a entregue como
  `recanto-frontend-completo`, que substituiu a primeira versão. Ela traz
  identidade visual verde, logo real (`assets/img/logo-icon.png`) usado no
  cabeçalho de todas as telas, e ajustes em quase todas as páginas. A versão
  anterior foi excluída do disco; se precisar dela por algum motivo, está
  preservada no commit `dfaf3bc`.
- **Identidade visual do SAGE (decidida em 2026-10-28).** Substitui a do
  modelo MANAS. Regras que valem para tela nova estão no topo do
  `public/assets/css/style.css`; o resumo:
  1. **Cores com papel fixo.** Verde (viridian e dois tons derivados)
     conduz navegação, ações e títulos; **magenta só no botão de doar**, na
     marca da página ativa e no asterisco de obrigatório; fairy e tea são
     fundos; **cyclamen nunca em texto** (2,3:1). Todo par de cor foi medido
     (WCAG): borda de campo 3,41:1, foco tea sobre o verde escuro 7,51:1.
  2. **Letras servidas pelo próprio site**, em `public/assets/fonts/` (OFL):
     Literata nos títulos, Atkinson Hyperlegible Next no resto. Nenhum pedido
     ao Google Fonts, para não enviar o IP de visitantes a terceiros (LGPD).
     **Menor texto: 14px**; corpo em 17px. O termo de adesão mantém a letra
     antiga e cabe em uma folha A4 (`@media print` volta a base a 16px).
  3. **Ícones de uma família só**: os Bootstrap Icons que já estavam no HTML,
     aplicados por CSS (`--i-nome`). **Emoji e caractere (☰ ✕ ← →) não são
     ícone**; o aviso pega o ícone do tipo pelo próprio CSS.
  4. **O telhado do logo é o traço da casa**, só em dois lugares: marca dos
     rótulos de seção e desenho de linha nas faixas verdes do topo.
  5. **Formulário longo do Portal** (voluntário, vaga, proposta) usa
     `.form-layout`: guia ao lado e `<fieldset class="form-secao">`
     numerados; o sucesso mostra o protocolo como canhoto.
  6. **Única mudança de comportamento:** `Utils.toast` passou a ser lido pelo
     leitor de tela (`aria-live`). ~~O aviso de erro fica até ser fechado.~~
     **[Reversão] Desde 2026-11-11 o aviso de erro também some sozinho**, em
     8 segundos (os outros, em 6), e continua com o botão "Fechar".
  O "Clique aqui" de `campanhas.html` virou uma chamada desenhada, com o
  mesmo destino (`solicitar-evento.html`).
  **O coração do botão de doar pulsa (2026-11-19)**, em todo `.btn-primary`
  (duas batidas e uma pausa); parado para quem pede menos movimento no
  sistema. Na mesma data, o aviso do passo de pagamento da doação deixou o
  amarelo de alerta e virou um aviso informativo (`.aviso-pix`), com texto
  mais próximo do doador; o conteúdo é o mesmo (clicar em "Já fiz o Pix",
  confirmação pela equipe no extrato, espontânea não se acompanha).
  Também em 2026-11-19: o resultado da consulta por protocolo virou uma
  lista (rótulo à esquerda, valor à direita, `.status-dados`), porque o selo
  de situação longo invadia a data; e o "Ir para o login" da criação de
  senha saiu de dentro do aviso e ficou centralizado embaixo dele.
- **Favicon é o logo sem os escritos (decidido em 2026-11-11).** Gerado do
  `assets/img/logo-icon.png`: `public/favicon.ico` (16, 32 e 48px),
  `favicon-32.png`, `favicon-192.png` e `apple-touch-icon.png` (fundo
  branco) em `assets/img/`. Toda página nova, do Portal ou do Painel, leva
  as quatro linhas `<link rel="icon">` logo depois do `<title>`.
- **Mapa na seção de contato (decidido em 2026-11-11)**, na home e na página
  institucional (`assets/js/mapa.js`). É um **desenho do próprio site** com
  o endereço, que abre o Google Maps numa nova aba; o mapa real do Google só
  é carregado na página se a pessoa clicar em "Mostrar o mapa aqui". Motivo:
  o mesmo da fonte servida pelo site (LGPD), nenhum pedido ao Google sem
  ação do visitante. O endereço do mapa está no `data-endereco` do HTML,
  fixo como o resto do bloco de contato dessas páginas; se o endereço mudar,
  troca-se ali também.
- **O vídeo do hero foi removido em 2026-09-05.** `assets/video/hero-video.mp4`
  pesava 9,3 dos 9,6 MB do front. Foi trocado por `assets/img/hero.jpg`, um
  quadro extraído do próprio vídeo, e a classe CSS passou de `.hero-video`
  para `.hero-image`. Motivos: peso no repositório, consumo de dados móveis
  e autoplay atrapalhando leitor de tela (Princípios II e V).
  **Desde 2026-10-05 o hero é a fachada real do Recanto**
  (`assets/img/newNewHero.jpg`, commit `0370180`), no lugar do quadro de
  stock do modelo MANAS. `assets/img/newHero.jpg` ficou sem uso.
- **Se a operação exigir recursos além do plano gratuito no futuro** (mais
  tráfego, domínio próprio), migrar para um plano pago é decisão e custo da
  instituição — não uma obrigação de manutenção contínua do grupo depois da
  entrega.

## Equipe

Ana Carolina, Isadora, Julia, Lara, Maria Fernanda, Richelle.

**Ainda em aberto:** este arquivo não define quem tem autoridade final para
editar decisões aqui. Até decidirem isso formalmente, tratem qualquer edição
deste arquivo como algo a avisar no grupo antes de commitar, não a resolver
sozinho — reduz o risco de duas pessoas reescreverem a mesma decisão em
paralelo.

## Como começar a trabalhar (pessoa ou Claude)

Vale para qualquer pessoa do grupo e para qualquer sessão do Claude Code.
Passo a passo de comandos e validação em
`specs/001-portal-painel-ilpi/quickstart.md`.

1. **Uma vez por computador:** Node 24 LTS (`winget install
   OpenJS.NodeJS.LTS`), clonar o repositório, `npm install` e criar o
   `.env.local` a partir do `.env.example`. No PowerShell, `npm` pode ser
   bloqueado pela política de scripts: use `npm.cmd` ou o Prompt de Comando.
2. **Bancos (Neon):** a Julia passa as connection strings **em mensagem
   privada** — nunca no grupo, no repositório ou no chat do Claude.
   `DATABASE_URL` = branch `dev` (compartilhada). `DATABASE_URL_TESTE` = uma
   branch de teste **só sua** (ex.: `teste-isadora`), porque `npm test` apaga
   a branch inteira e atrapalharia quem estiver testando ao mesmo tempo.
   O Neon gratuito permite ~10 branches: não criar além do necessário.
3. **O que fazer:** `specs/001-portal-painel-ilpi/tasks.md`. Fases 1 e 2
   (fundação) prontas; cada história (Fases 3–13) depende só delas, salvo
   as exceções da tabela "User Story Dependencies". **Combinem no grupo quem
   fica com qual fase antes de começar** e não mexam na fase de outra pessoa.
4. **Como pedir ao Claude:** "Leia o CLAUDE.md e rode `/speckit-implement`
   só para a Fase N do tasks.md, numa branch própria a partir da main. No
   fim, commit, envie a branch e me passe o link do PR. Não mexa em outras
   fases." As skills do Spec Kit estão versionadas em `.claude/skills/`.
5. **Sempre:** branch própria, PR para a `main`, nada direto na `main`.
   `npm test` passando antes do PR. Toda decisão nova ou revertida entra
   neste arquivo, com data, no mesmo PR.

## Decisões já tomadas (e por quê)

- **Doação só via Pix, com chave/QR code ESTÁTICOS e confirmação manual
  (revertido em 2026-09-04, ratificado em 2026-09-05).** Esta
  decisão **reverte** a decisão anterior descrita logo abaixo. A instituição
  cadastra sua chave Pix no Painel Administrativo e o Portal Público gera o
  QR code a partir dela (ver item seguinte, de 2026-10-03). O pagamento acontece no aplicativo do banco
  do doador, fora do sistema. Depois de pagar, o doador **declara** a doação
  no site e ~~recebe um protocolo~~ (desde 2026-10-04: só clica em "Já fiz
  o Pix", sem protocolo nem anexo — ver item de 2026-10-04); a declaração
  nasce **pendente** e só vira confirmada
  quando um funcionário confere a entrada no extrato bancário e confirma no
  Painel. Não há API de pagamentos, cobrança dinâmica nem webhook.
  Motivação: eliminar a dependência de contratar provedor de pagamentos e de
  ter conta PJ habilitada. Custo aceito conscientemente: a conciliação vira
  trabalho humano, e uma doação real cujo doador não declare nada no site
  simplesmente não aparece no sistema. Boleto e cartão continuam fora. Itens
  físicos, dinheiro vivo, depósito e transferência bancária continuam tratados
  manualmente, fora do sistema (ver item de 2026-10-03 abaixo).
  Exigiu emenda ao Princípio VII da constituição (versão 2.0.0), **ratificada
  em 2026-09-05**.
- **Só Pix entra no sistema; depósito, transferência e pagamento na sede ficam
  fora (decidido em 2026-10-03).** O histórico do Recanto mostra que
  associados pagam na sede, por depósito ou por Pix. O SAGE registra apenas
  declarações de Pix. Contribuições pagas de outra forma são controladas pela
  secretaria, fora do sistema, como já acontecia com dinheiro vivo. Uma
  declaração cuja entrada no extrato seja depósito ou TED, e não Pix, **não é
  confirmada**: o funcionário a marca como não localizada, com o motivo padrão
  oferecido como opção (FR-008a; motivo opcional desde 2026-10-04). Consequências aceitas: o histórico do doador associado (CSU09) e
  os totais do Painel mostram só o que veio por Pix e foi declarado no site —
  **não são a arrecadação da instituição** e não servem como prestação de
  contas. Incluir depósito foi avaliado e descartado: exigiria emendar o
  Princípio VII ("exclusivamente via Pix"), renomear o CSU01, e piora a
  conferência (depósito em dinheiro no caixa costuma chegar ao extrato sem
  nome do pagador), sem resolver quem paga na sede. Mantidos os três status
  da doação; o "não localizada" do caso de depósito é explicado pelo motivo
  padrão, sem quarto status. Se alguém propuser registrar depósito "porque
  aparece no extrato", é reabrir esta decisão.
- **O Portal gera o QR code Pix com o valor escolhido (aprovado pelo grupo,
  registrado em 2026-10-03).** Substitui a imagem de QR code enviada pela
  equipe. O doador escolhe R$ 10, 20, 50 ou 100, ou digita outro valor
  (mínimo R$ 1 — era R$ 5, reduzido no mesmo dia pelo alinhamento com o texto
  do TCC), e o navegador monta o BR Code (padrão do Banco Central, o
  mesmo texto do "copia e cola") e desenha o QR (`public/assets/js/pix.js`).
  O Painel guarda só chave, nome do recebedor e cidade. Motivo: o doador não
  digita o valor no banco, então há menos divergência entre extrato e
  declaração na conferência. **Continua sendo Pix estático** — "Pix dinâmico"
  é o QR que aponta para URL de um provedor de pagamentos, e esse segue
  proibido. O valor no QR não confirma nada; a conferência humana do extrato
  continua obrigatória. Desenhar o QR usa `qrcode-generator` (MIT), copiado
  para `public/assets/vendor/` — não é dependência npm, justificativa no
  `research.md` D9. **Antes de operar, testar com a chave real em vários
  aplicativos de banco** — **feito em 2026-10-06: o QR de teste com a chave
  real (CNPJ) foi lido corretamente em três bancos**, com nome e valor certos. O mock em `data.js` usa uma chave fictícia em
  domínio `.invalid`, de propósito: o banco lê o QR e diz "chave não
  encontrada", sem risco de pagar a terceiro. A chave real entra pela tela
  `admin/pix.html` (criada em 2026-10-03), que valida o CNPJ, avisa quando o
  tipo é CPF/telefone e mostra um QR de teste de R$ 10 para conferir no app
  do banco. ~~Enquanto o front usar a camada mock, o que for salvo nessa
  tela fica só no navegador.~~ **Desde a fase 4 (2026-10-06)** a tela grava
  pela API na tabela `chave_pix_institucional`. **A chave real (CNPJ) está
  cadastrada na produção e também no banco `dev` (decidido em 2026-10-06)**:
  o QR do `npm run dev` é de verdade. **[Atualizado em 2026-11-24]** a `dev`
  foi refeita com o `seed --demo` e voltou a ter a chave fictícia; para
  testar com a real, recadastrá-la pela tela Chave Pix do Painel local.
  **Em teste local com a chave real, leia o QR mas não
  pague** — o dinheiro iria para a conta do Recanto. As declarações de teste
  ficam só no banco `dev` e não se misturam à conferência da produção. O
  `seed --demo` continua criando a chave fictícia `.invalid` em bancos novos.
- **Por que a objeção anterior do orientador não alcança esta decisão
  (esclarecido em 2026-09-05).** Ponto importante, porque é o que distingue
  esta reversão de uma desobediência à orientação. O orientador **não se opõe
  a mudanças de rota**; ele objetou especificamente a adotar Pix estático
  **tendo como única justificativa a ausência de custo** — e derrubou essa
  justificativa mostrando que hospedagem e domínio de produção têm custo
  assumido pela instituição de qualquer forma. Esse argumento dele continua
  válido e não está sendo contestado. A justificativa desta decisão é outra:
  elimina a **dependência externa** de a instituição abrir e ter aprovada uma
  conta PJ em provedor de pagamentos, cujo prazo é controlado por terceiros e
  colocaria o cronograma do TCC na mão da burocracia de um gateway. Custo
  nunca foi o argumento aqui. Se alguém reabrir esse assunto, é este o
  raciocínio a apresentar — não "sai mais barato".
- ~~**Doação via Pix com API de pagamentos dinâmica.**~~ **Decisão anterior,
  revertida em 2026-09-04 pelos itens acima.** Registro do histórico: chegou
  a se cogitar reduzir o CSU01 para chave Pix fixa/confirmação 100% manual,
  motivado pela hipótese de custo zero permanente. Essa hipótese caiu, e na
  ocasião o CSU01 foi mantido como desenhado originalmente: API de terceiros
  gerando QR code, consulta periódica de status e confirmação manual apenas
  como *fallback*.
- ~~**Toda declaração de doação gera um código de protocolo.**~~ **Revertido
  em 2026-10-04** (ver "Doação sem protocolo" abaixo). O protocolo continua
  existindo para voluntariado, candidatura e solicitação externa.
- **Voluntários e candidatos a vaga passam por triagem/aprovação obrigatória**
  da administração antes de ficarem ativos. Não há autoaprovação.
  **Esclarecido em 2026-10-06:** a triagem vale para quem se inscreve **pelo
  site**. O cadastro feito direto por um funcionário no Painel (FR-023) não
  passa por triagem, porque já é ação explícita da equipe; o voluntário
  cadastrado assim preenche o termo de adesão inteiro, e o menor fica
  pendente até a autorização do responsável ser recebida. Essa tela foi
  feita na **fase 10** (US7), em `admin/usuarios.html`.
  ~~Rejeição exige motivo registrado nas três triagens.~~ **Revertido em
  2026-10-03: o motivo da rejeição é opcional nas três triagens** (ver
  "Alinhamento com o texto do TCC").
- ~~**Pessoa que já é voluntária e tem candidatura a vaga aprovada acumula o
  perfil de funcionário no mesmo cadastro.**~~ **Revertido em 2026-10-05:**
  funcionário e voluntário são papéis **exclusivos**, como no DER conceitual.
  Continua um único cadastro por CPF, sem duplicar: na efetivação, o papel de
  voluntário é **encerrado** (não apagado); funcionário ativo não pode ser
  aprovado como voluntário. Doador associado acumula com qualquer um.
  Motivo: voluntário que é empregado da mesma entidade cria risco de vínculo
  trabalhista no serviço voluntário. FR-048 reescrito.
- **Toda submissão pública (voluntariado, candidatura, solicitação externa)
  dispara e-mail automático de confirmação** para o autor, com o código de
  protocolo e aviso de que a análise pode levar alguns dias.
- **Usuários nunca são excluídos fisicamente, só inativados.** Preserva
  histórico. Se alguma feature nova pedir "deletar usuário" no sentido de
  apagar a linha do banco, isso é sinal de que fugiu do padrão do projeto —
  parar e confirmar antes de implementar. **Exceção acordada em 2026-09-04:**
  anonimização a pedido do titular (LGPD, FR-055) torna os dados pessoais
  ilegíveis mas mantém o registro, o histórico e a auditoria — é o mecanismo
  que concilia o direito do titular com a preservação de histórico.
- **A conformidade com a LGPD entrou no escopo desta versão (2026-09-04).**
  Foi avaliada a alternativa de deixar a LGPD como responsabilidade jurídica
  da instituição, fora do sistema, e ela foi descartada: como o Recanto vai
  operar de verdade com este sistema, coletando CPF, endereço, dados de
  menores e currículos, a operação real ficaria em desconformidade desde o
  primeiro cadastro. O que o sistema passa a garantir: consentimento
  explícito registrado nos formulários públicos (com data/hora, finalidade e
  versão do aviso), aviso de privacidade público, anonimização, registro de
  revogação de consentimento e prazos de retenção (FR-051 a FR-058,
  User Story 11 do spec.md; ~~CSU11~~ desde 2026-11-11 distribuído entre o
  CSU04 e o CSU13, ver "Casos de uso alinhados ao DER"). ~~Canal de exercício de direitos por
  protocolo~~ — **revertido em 2026-10-03**: os pedidos do titular chegam por
  contato com a instituição, fora do sistema (ver "Alinhamento com o texto do
  TCC"). Continua
  fora do sistema, como responsabilidade organizacional da instituição: a
  designação do encarregado (DPO), a redação jurídica do aviso de privacidade
  e a definição formal das bases legais e dos prazos de retenção — o sistema
  apenas aplica os textos e prazos que a instituição fornecer.
- **Retenção de dados de não aprovados: 6 meses (decidido em 2026-09-30).**
  Vale para candidaturas e cadastros de voluntário não aprovados, com
  currículo e demais anexos, contados da conclusão da triagem (FR-056). A
  LGPD **não fixa prazo em dias**: exige eliminar ou anonimizar quando a
  finalidade acaba (arts. 6º, 15 e 16). Se alguém disser "a lei manda guardar
  X meses", está errado. O prazo é escolha nossa dentro desse critério.
  Descartado o "banco de currículos" de 12 meses com consentimento
  específico: um prazo único é mais simples de explicar e de operar. O prazo
  fica como configuração editável, nunca como constante no código.
  **A instituição não foi consultada à parte.** Na conversa com a Andresa
  ficou claro que ninguém no Recanto domina LGPD, então o grupo redige o
  rascunho do aviso de privacidade, já com os 6 meses, e a instituição
  aprova. É essa aprovação que torna o texto e o prazo formalmente dela.
- **Alinhamento com o texto do TCC revisado pelo grupo (2026-10-03).** O
  grupo revisou as seções 8, 11, 12, 19.1 e 19.2 do documento do TCC, e o
  spec foi alinhado a elas (Session 2026-10-03 (2) do spec.md). Texto
  corrigido para colar no documento: `docs/texto-tcc-revisado.md`. Decisões:
  1. **[Reversão] Motivo da rejeição é opcional** nas três triagens. Quando
     não há motivo, o e-mail de resultado (FR-049b) diz só "não aprovado".
  2. **Triagem com etapa de entrevista.** Voluntário e candidato passam por
     pendente → chamado para entrevista → aprovado ou rejeitado. Só a
     aprovação final ativa o voluntário ou cria o funcionário — antes, o texto
     efetivava como funcionário quem ainda nem tinha sido entrevistado.
  3. **Inativar não apaga dados.** Inativação só tira o acesso e pode ser
     desfeita; dado pessoal só some por anonimização (FR-055) ou pelo prazo
     dos não aprovados (FR-056). O sistema não oferece "excluir usuário".
  4. **[Reversão] Pedidos do titular (LGPD) ficam fora do sistema**, pelo
     contato informado no aviso de privacidade. O funcionário confere a
     identidade e executa no Painel só correção, anonimização e registro de
     revogação. Saíram o FR-059 e a entidade "Solicitação de Titular".
     Custo aceito: não há registro dos pedidos em si, só das ações tomadas.
  5. **[Reversão] Mínimo da doação: R$ 1** (era R$ 5). Já aplicado em
     `doacoes.html` e `page-doacoes.js`.
  6. **Retenção continua contando da conclusão da triagem** (o texto do TCC
     dizia "do envio"; corrigido no texto, não no spec).
  7. **[Reversão] Autorização do responsável legal do menor é entregue em
     papel na sede.** O cadastro fica com "autorização pendente" e não pode
     ser aprovado até um funcionário marcar "recebida". O sistema oferece uma
     página pronta para impressão (window.print, sem biblioteca nova) com os
     dados preenchidos. Nenhum documento de menor fica no Blob.
  8. **[Reversão] Autoatendimento é só do doador associado.**
  9. **[Reversão] Solicitação externa aprovada não publica na hora.** Vai
     para "aprovada — aguardando contato"; o evento só é publicado quando o
     funcionário o confirma, depois de combinar com o solicitante.
  10. **Conta automática do doador associado** só é ativada por link de
      definição de senha enviado ao e-mail (impede criar conta em nome de
      outra pessoa).
  11. **FR-033 (sincronização com redes sociais) removido** — já conflitava
      com o Princípio VI da constituição.
  12. Cadastro de voluntário passa a coletar os dados do termo de adesão da
      Lei 9.608/1998, mais data de nascimento (sem ela, a regra do menor não
      funciona). Campo fora do termo de adesão da instituição não deve ser
      coletado.
  Nenhuma dessas mudanças exigiu emenda à constituição.
- **Doação sem protocolo e ajustes vindos do protótipo (2026-10-04).**
  Decisões do grupo, registradas na Session 2026-10-04 do spec.md:
  1. **[Reversão] Doação não gera protocolo.** O doador só clica em "Já fiz
     o Pix"; o sistema registra a declaração pendente com o valor do QR code
     e a data/hora do clique. O funcionário confere no extrato por valor e
     data/hora e, na associativa, também pelo nome (critério auxiliar: o
     doador pode ter pago da conta de outra pessoa). Saíram o FR-045 e a
     doação da consulta por protocolo. Custo aceito: o doador espontâneo
     não acompanha o status de nada.
  2. **Não há recibo nem declaração de doação.** A confirmação fica
     registrada no Painel (data e conta). A doação associativa só aparece
     no autoatendimento depois de confirmada; pendente ou não localizada não
     aparece para o doador. Saiu o FR-010.
  3. **[Reversão] Anexo do comprovante bancário removido** (FR-010b).
  4. **Cadastro de doador associado só junto com a primeira doação**
     associativa; nas seguintes, ele entra no autoatendimento e doa sem
     redigitar dados. Identificar só por CPF foi descartado (qualquer um
     atribuiria doações a outra pessoa e o formulário revelaria CPFs
     cadastrados).
  5. **Meta em dinheiro de campanha é opcional**, e o valor arrecadado é
     informado à mão pela equipe. Doação Pix não é ligada a campanha, então
     o sistema não tem como calcular "X% arrecadado".
  6. **Notícia: editar, despublicar e uma imagem** com texto alternativo
     obrigatório. "Excluir notícia" virou despublicar, para não emendar o
     Princípio III.
  7. **Candidatura pede CPF e data de nascimento** (não idade). Sem CPF, o
     FR-048 não funcionava — o protótipo mostrava CPF zerado ao admin.
  8. **Solicitação externa pede o nome do evento.** Telefone só aceita
     número brasileiro válido, com máscara. Todo dado coletado tem de
     aparecer ao funcionário na consulta, não só na edição (FR-037a).
  9. **[Reversão] Motivo de "não localizada" é opcional** na conferência
     da doação (FR-008), como já é na rejeição das triagens. O motivo padrão
     de depósito/transferência (FR-008a) virou opção pronta na tela.
  10. **Doador que paga e não clica em "Já fiz o Pix"** não aparece no
      sistema; o Pix fica com a secretaria, como pagamento na sede. Agora
      explícito como Fluxo de Exceção H do CSU01. A página avisa que sem o
      clique a doação não é registrada.
- **Alinhamento com o DER conceitual (2026-10-05).** Comparando os casos de
  uso com `der-conceitual-recanto.drawio` (Session 2026-10-05 do spec.md):
  1. **[Reversão] Funcionário e voluntário exclusivos** (ver item acima).
  2. **Evento e campanha são tipos diferentes, na mesma tela** com escolha do
     tipo. Evento: data e recursos necessários em texto. Campanha: período,
     recursos a arrecadar (entidade Recurso) e meta opcional. Continuam 11
     CSUs; o CSU02 e o CSU08 foram reescritos.
  3. **"Recursos esperados" da solicitação externa** = o que o solicitante
     pede à instituição (espaço, equipe, horário); atributo da solicitação,
     não vira Recurso.
  4. **Conflito de data só para evento**; campanha não é verificada.
  5. **Consentimento (LGPD) é entidade no DER**, ligada à Solicitação (1),
     ao Candidato (1) e ao Doador_Associado (1 ou mais, um por versão do
     aviso aceita); cada consentimento pertence a exatamente uma delas
     (Restrição 4 do DER). Como atributo, perderia o histórico de aceites do
     doador. O DER vigente está em `docs/der-sage.drawio` (alinhado ao
     banco); o `der-conceitual-recanto.drawio` antigo saiu do repositório
     em 2026-12-01 e continua no histórico do Git.
  Pendente no DER: explicar no texto que a Restrição 1 (todo mundo tem um
  papel) vale para a união das duas especializações parciais.
  ~~**Admissão continua (0,1) do lado de `Cand_Voluntario` (2026-10-06).**~~
  **[Reversão] Desde 2026-12-12 toda candidatura tem pessoa** (relacionamento
  **submete**, ver "Toda candidatura gera uma pessoa"). O parágrafo abaixo é histórico.
  No DER, `Cand_Voluntario` é só a submissão pública com triagem; o
  voluntário cadastrado direto no Painel não passa por ela, como o
  funcionário. O `cand_voluntario` de origem `painel` (FR-023) é
  detalhe de implementação que guarda o termo de adesão, não candidatura.
  Explicado na observação do DER e em `docs/tabelas-banco-de-dados.md`.
  Descartado: tirar esse registro do spec e guardar o termo de adesão em
  `pessoa`/`papel` (reabriria o FR-023 e o plano).
  **Tabelas com os nomes do DER (decidido em 2026-10-28).**
  `cadastro_voluntario` virou `cand_voluntario` e `candidatura` virou
  `cand_funcionario`, assim como as colunas `cand_voluntario_id` e
  `cand_funcionario_id` de `consentimento`, o `alvo` da API de
  anonimização e o `entidade_tipo` que o código grava daqui em diante.
  Continuam iguais: os endereços da API (`/api/admin/candidaturas`), os
  nomes de ação da auditoria (`candidatura.enviar`, `voluntario.cadastrar`)
  e o `tipo` que a consulta de status devolve ao Portal. A troca foi feita
  **editando a migração 003**, não por migração nova; o `npm run migrate`
  não reaplica migração já registrada em `schema_migrations`, então a
  `main` e a `dev` foram renomeadas à mão no mesmo dia, depois do deploy.
  **O histórico protegido não foi reescrito:** `registro_auditoria` e
  `anonimizacao` só aceitam inclusão (Princípio III, gatilho no banco), e
  as linhas gravadas antes da troca continuam com `cadastro_voluntario` e
  `candidatura`. Por isso, nesses dois bancos, a regra de `anonimizacao`
  aceita os nomes antigos e os novos; num banco criado do zero, só os
  novos. Em `falha_email`, `historico_alteracao` e na `finalidade` do
  consentimento, os valores antigos foram trocados. Quem renomear tabela
  no futuro: não tente `UPDATE` nessas duas tabelas — o gatilho recusa e
  a transação inteira é desfeita.
- **Vínculo solicitação → evento/campanha só de um lado (decidido em
  2026-10-29, migração 008).** Fica em `evento.solicitacao_origem_id` e
  `campanha.solicitacao_origem_id`, com `UNIQUE`. Saíram
  `solicitacao_externa.evento_id`/`campanha_id`: eram o mesmo vínculo 1:1
  gravado nos dois sentidos, sem garantia de que os dois lados concordassem.
  O detalhe da solicitação busca o criado pelo `tipo` dela.
- **Um arquivo, um dono (decidido em 2026-11-11, migração 010).**
  `noticia.imagem_arquivo_id`, `cand_funcionario.curriculo_arquivo_id` e
  `conteudo_institucional_imagem.arquivo_id` ganharam `UNIQUE`. O código já
  criava um `arquivo` novo a cada envio, mas o banco aceitava dois registros
  no mesmo arquivo, e o diagrama Bachman mostrava a relação como 0..N.
  Agora é 0..1 dos dois lados (na galeria, 0..1 para 1). O `UNIQUE` aceita
  vários `NULL`, então notícia sem imagem e currículo em texto continuam
  valendo. Custo aceito: reaproveitar a mesma imagem em mais de uma notícia
  exigiria tirar a restrição. O `UNIQUE` não impede o mesmo arquivo em duas
  tabelas diferentes; isso fica a cargo do código e da `categoria`.
  **Depois do merge, rodar `npm run migrate` na `dev` e
  `npm run migrate -- --producao` na `main`**, e regerar o
  `docs/Sagedb_bachman2roxo.png`.
- **Casos de uso alinhados ao DER (decidido em 2026-11-11, a pedido do
  orientador).** Os casos de uso tinham sido escritos sem partir do banco.
  Critérios adotados, que evitam redebater:
  1. **Toda entidade do DER que um ator mantém tem um caso de uso
     "Manter"** (um por entidade, com as operações como fluxos, não quatro).
     Não têm caso de uso próprio: **consentimento e anonimização** (criados
     como efeito de outros fluxos) e **recurso** (só existe dentro da
     campanha; fica no CSU02, fluxo alternativo 09).
  2. **Funcionalidades do site que não são cadastro também são casos de
     uso**, se o ator alcança um objetivo próprio (CSU09, CSU10, CSU15).
     **Login e ajuda do Painel não são**: são meio, não objetivo. O login é
     pré-condição; definir e redefinir senha seguem no CSU09.
  3. **Caso de uso diz o que, não como**: sem tela, navegador, janela ou
     nome de tabela. A ligação com o DER fica numa matriz de rastreabilidade
     (Apêndice A de `docs/casos-de-uso-tcc.md`).
  Resultado: **15 casos de uso**. **[Reversão]** o CSU11 de LGPD
  (2026-09-04) saiu: LGPD não é caso de uso em si, e os pedidos do titular
  foram para o CSU04 e a publicação do aviso para o CSU13 (os FR-051 a
  FR-058 não mudaram). O CSU04 virou **Manter Pessoas** ("usuário" sugeria
  que todo cadastrado tem acesso; só o doador associado tem login). Página
  institucional saiu do CSU03 e chave Pix saiu do CSU01. Novos no fim, para
  não renumerar: CSU11 Página Institucional, CSU12 Chave Pix, CSU13 Aviso
  de Privacidade, CSU14 Configurações, CSU15 Auditoria (inclui o tratamento
  dos e-mails não entregues). **No TCC, só os seis principais vão descritos
  por inteiro** (CSU01, 02, 04, 05, 06, 08), por orientação do professor; o
  CSU04 entrou entre eles porque carrega a LGPD. Os demais vão em lista;
  o texto completo fica no Apêndice B, como apoio. Nenhuma funcionalidade
  nova: é reorganização. Session 2026-11-11 do spec.md.
  Pendente: atualizar o diagrama de casos de uso no documento do TCC
  (`docs/diagrama-casos-de-uso.puml` já atualizado).
- **Correções do orientador nos casos de uso (2026-12-10).** Vieram anotadas
  à mão no texto do TCC (PDF "CORRECOES ASILO", fora do repositório):
  1. **Formato essencial, sem mencionar tecnologia.** O ator informa,
     fornece, confirma ou solicita; nada de acessar página, clicar, digitar,
     preencher, botão, link, tela, Painel ou Portal nos fluxos. "Clica em 'Já
     fiz o Pix'" virou "informa que realizou o pagamento". Vale para todos os
     casos de uso descritos no TCC. Ficaram de propósito: o termo de adesão
     "preenchido" e impresso (é papel assinado na sede) e o QR code Pix (é o
     meio de pagamento do Banco Central, não da interface).
  2. **A conferência da doação virou o CSU16 Conferir Doação.** Saíram do
     CSU01 os antigos fluxos alternativos 03 e 04 e a exceção 09; os fluxos
     restantes do CSU01 foram renumerados (exceções 03 a 07), e o CSU12 passou
     a citar "CSU01, fluxo de exceção 03". O funcionário deixou de ser ator
     secundário do CSU01. **Número no fim, para não renumerar** (mesmo
     critério de 2026-11-11), mas no TCC a tabela do CSU16 vem logo depois da
     do CSU01, como Tabela 2, junto das figuras da conferência; as demais
     tabelas foram renumeradas de 3 a 11. Nenhuma funcionalidade nova.
  3. **Passos em degrau na tabela do TCC.** Cada linha da tabela de fluxo leva
     um passo do ator e o passo do sistema que vem logo depois; o passo
     seguinte começa sempre abaixo do anterior. Isso também acaba com os
     vazios antes das pós-condições: cada fluxo era uma linha só de tabela,
     marcada para não quebrar entre páginas, e pulava inteira de página.
  Os casos de uso descritos no TCC em `docs/casos-de-uso-tcc.md` seguem o
  texto do documento corrigido. **Pendentes:** gerar de novo a figura do
  diagrama de casos de uso a partir do `docs/diagrama-casos-de-uso.puml` (já
  com o CSU16) e trocá-la no documento; reescrever no formato essencial os
  casos que só estão no Apêndice B (CSU03, 07, 10, 11 e 13); levar o CSU16 ao
  PRD.
- **Conta institucional e auditoria entram no DER; configuração não
  (decidido em 2026-11-27, pelo orientador).** O DER e o diagrama de classes
  de domínio mostravam só as entidades de negócio (17 das 25 tabelas). O
  orientador pediu que `conta_institucional` e `registro_auditoria` entrem
  nos dois; `configuracao` fica de fora por ser "algo apenas de sistema",
  como as outras tabelas técnicas (`arquivo`, `token_senha`,
  `historico_alteracao`, `falha_email`, `limite_tentativa`). O DER passa a
  ter 19 tabelas. Relacionamento **executa**: `pessoa` (0,1) e
  `conta_institucional` (0,1), cada uma com (0,N) `registro_auditoria`,
  com a Restrição 6 (no máximo um autor; sistema e visitante sem login não
  têm). É o segundo relacionamento do DER sem chave estrangeira, depois do
  **contém**: o autor fica em `autor_tipo` + `autor_id`, e o código liga as
  tabelas (o id vem da sessão validada; a tela faz o JOIN conforme o tipo).
  No diagrama de projeto, o mesmo vínculo continua como dependência
  tracejada, agora com o nome `executa`. **[Atualizado em 2026-12-12]**
  o lado da conta passou a se chamar **efetua** (ver "Nomes de
  relacionamento sem repetição"). **O banco não mudou.** Descartado
  trocar o autor por um arco exclusivo, como o do consentimento: o gatilho
  da auditoria recusa o `UPDATE` que converteria as linhas antigas.
- **Diagramas de classes com os nomes do banco, aprovados pelo orientador
  (decidido em 2026-11-29, aprovado em 2026-12-01).** No domínio e no
  projeto, a classe tem o nome da tabela, o atributo o nome da coluna
  (`data_nascimento`, `motivo_nao_localizada`) e o valor de enumeração é o
  valor gravado (`nao_localizada`, `encerrada_titular`). O domínio mostra
  tipos conceituais (`Texto`, `DataHora`, `Dinheiro`) e as enumerações; o
  projeto, tipos de programação (`String`, `Timestamp`, `Decimal`); métodos
  em camelCase, porque são funções do código JavaScript. No domínio saíram o
  `«datatype» endereco` (o banco tem cinco colunas) e o `status_triagem`
  (cada candidatura tem o seu status). **A versão aprovada é a dos PNGs
  `docs/diagrama-classes-dominio.png` e `-projeto.png`.** Testadas e
  descartadas no mesmo período, por não serem a versão aprovada: domínio sem
  tipos e sem enumerações, e nomenclatura em PascalCase/camelCase com
  triângulo de leitura (sugeridas pelo PDF de aula do orientador, slides 29
  e 41). Não reabrir sem pedido do orientador.
- **Toda candidatura gera uma pessoa (decidido em 2026-12-12, crítica do
  orientador, migração 011).** Antes, nome, CPF, nascimento, telefone e
  e-mail ficavam em `cand_voluntario` e `cand_funcionario`, e a `pessoa` só
  nascia na aprovação ("efetiva"): quem se candidatava duas vezes tinha os
  dados gravados duas vezes, com cópias que podiam divergir. Agora os dados
  pessoais (também RG, escolaridade, profissão e endereço do termo de adesão)
  ficam **só em `pessoa`**, e cada candidatura aponta para ela
  (`pessoa_id NOT NULL`, relacionamento **submete**: pessoa 1 — 0..N
  candidaturas). A aprovação continua sendo o status da candidatura mais o
  `papel` com `origem_id`. Regras que evitam redebater:
  1. **Pessoa sem papel passa a existir** (quem só se candidatou). A
     Restrição 1 do DER ("todo mundo tem um papel") deixa de valer, e
     **pertence** vira pessoa (1,1) — (0,N) papel. O Painel mostra essas
     pessoas como "Só candidatura".
  2. **CPF já cadastrado pelo formulário público:** a candidatura é ligada à
     mesma pessoa e **nada gravado é trocado**; só campos vazios são
     preenchidos, e o **e-mail nunca**. Motivo: o formulário não tem login, e
     trocar o e-mail de alguém abriria a conta dele pelo "Esqueci minha
     senha". A resposta é igual à de CPF novo (não revela quem existe), os
     e-mails vão para o endereço gravado, e a auditoria guarda só o **nome**
     dos campos que vieram diferentes. Quem corrige é a equipe, no Painel,
     depois de conferir a pessoa na entrevista.
  3. **CPF novo com e-mail de outra pessoa:** a candidatura entra e a pessoa
     nasce **sem e-mail** (o índice de e-mail único continua).
  4. **CPF só se corrige na triagem** se a pessoa existir apenas por causa
     daquela candidatura (sem papel e sem outra candidatura).
  5. **Anonimizar uma candidatura** apaga o que é dela (objetivos, condições,
     currículo, motivo) e alcança a pessoa **só se ela não tiver outro
     vínculo**. Se for também doadora, voluntária ou funcionária, os dados
     ficam, porque servem a esse vínculo; para apagar tudo, anonimiza-se a
     pessoa. O prazo de 6 meses (FR-056) segue a mesma regra.
  **Reabre os diagramas aprovados em 01/12** (DER, classes e Bachman), a
  pedido do próprio orientador. Os fontes já estão atualizados
  (`docs/der-sage.drawio`, os dois `.drawio` de classes, o dicionário de
  dados e o `db/criar-banco.sql`), e o `docs/sagedb.dbml` traz o esquema
  para o dbdiagram.io. Os PNGs do DER e das classes foram exportados em
  2026-12-12 (`docs/DER SAGE.png`, `docs/diagrama-classes-dominio.png`,
  `docs/diagrama-classes-projeto.png`; os módulos em
  `docs/diagramas-modulos/`). O `docs/Sagedb_bachman2.png` e a
  `docs/lista de tabelas sagedb.png` também (2026-12-12).
  **Depois do merge:** `npm run migrate` na `dev` e
  `npm run migrate -- --producao` na `main` **logo depois do deploy**. A
  migração apaga as colunas antigas: até ela rodar, o site novo dá erro nas
  candidaturas; e quem estiver com código antigo no `npm run dev` contra a
  `dev` já migrada também.
- **Nomes de relacionamento sem repetição (decidido em 2026-12-12, pedido
  do orientador).** Cada relacionamento do DER tem nome próprio: o
  consentimento é **aceita** (pessoa), **concorda** (candidatura) e
  **aprova** (solicitação externa); a solicitação **decorre** em campanha e
  **deriva** em evento; a auditoria é **executa** (pessoa) e **efetua**
  (conta institucional). Os diagramas de classes e o dicionário de dados
  usam os mesmos nomes; no de projeto, o arquivo da notícia passou de
  `exibe` para **ilustra**, porque `exibe` também liga a galeria. Nome novo
  de relacionamento não pode repetir um que já existe.
- **Quem criou e quem alterou fica no log, não em colunas (decidido em
  2026-12-12, orientação do professor, migração 012).** Anotado na lista de
  tabelas do TCC ("log, não guarda histórico aqui") e explicado em áudio:
  essas informações saem de todas as tabelas e vão para a tabela de log, que
  é o `registro_auditoria`. Saíram `criado_por`, `criado_em`,
  `atualizado_por`, `atualizado_em` (e o `alterado_*` de `papel`) de todas
  as tabelas; a migração copia o que estava nelas para o log
  (`detalhe = {"origem": "migracao_012"}`) antes de apagar. As telas leem do
  log por `rotas/_lib/log.js` (`autoria`, `autoriaDe`, `ultimaAcao`): a
  criação é a primeira linha do registro, a alteração a última. Regras que
  evitam redebater:
  1. **Data e autor de ato de negócio continuam na tabela**: `triado_*`,
     `conferido_*`, `encerrado_*`, `baixa_*`, `status_alterado_*`,
     `arrecadado_*`, `desativado_*`, `revogado_*`, `tratada_*`,
     `declarada_em`, `inicio_em`/`fim_em`. Fazem parte do que o registro diz.
  2. **Data de envio virou nome de negócio**: `criado_em` virou `enviado_em`
     nas três submissões (vai para o protocolo e para a fila) e
     `publicado_em` na notícia.
  3. **`historico_alteracao` e `anonimizacao` mantêm o autor** (`alterado_*`,
     `executado_*`): já são tabelas de registro, como o log.
  4. **Inclusão ou alteração nova tem de gravar no log**, senão a tela fica
     sem autor. Toda rota que cria ou altera chama `registrarAuditoria` com
     `entidadeTipo` e `entidadeId`.
  5. **Tabela de sistema não entra no DER** (o orientador separou "DER" e
     "Sistema"): `arquivo`, `configuracao`, `falha_email`,
     `historico_alteracao`, `limite_tentativa`, `token_senha` e
     `schema_migrations`. O `docs/sagedb.dbml` traz os dois grupos.
  Exigiu a **constituição 3.1.0** (regra "Persistência"), proposta no mesmo
  PR. **Depois do merge:** `npm run migrate` na `dev` e
  `npm run migrate -- --producao` na `main` logo depois do deploy; até lá, o
  site novo dá erro onde lê as colunas renomeadas. Na `main` ela roda depois
  da 011.
- **Diagramas ampliados por módulo (decidido em 2026-12-12, orientador:
  "separar por módulos").** O DER e os dois diagramas de classes inteiros
  ficam ilegíveis na largura da folha. Cada `.drawio` ganhou páginas "Módulo
  N", que são as versões ampliadas no documento: 1 Pessoas e acesso, 2
  Candidaturas e triagem, 3 Doação, 4 Privacidade (LGPD), 5 Solicitações,
  eventos e campanhas, 6 Divulgação e, só no de projeto, 7 Sistema (o DER
  não tem tabelas de sistema). Entidade de outro módulo aparece numa caixa
  cinza tracejada, só para mostrar a ligação, com "(ver módulo N)"; cada
  página de classes traz as enumerações que usa. **A primeira página é a
  fonte:** as de módulo são geradas por `python scripts/modulos-diagramas.py`,
  que as substitui. Mudou a primeira página? Rode o script e exporte os PNGs
  de novo; não edite a página de módulo à mão, que a próxima geração
  apaga. Caixa nova precisa entrar num módulo, no próprio script.
  Os PNGs ficam em `docs/diagramas-modulos/`, junto com o **Bachman e a
  lista de tabelas por módulo**, desenhados a partir do `docs/sagedb.dbml`
  (o dbdiagram.io não separa por módulo). O Bachman inteiro continua vindo
  do dbdiagram.io; a lista de tabelas inteira saiu do mesmo desenho dos
  módulos.
- **Formulário de voluntário (decidido em 2026-10-06, fase 6).** Obrigatórios:
  identificação, endereço, contato e tipo de serviço; escolaridade, profissão,
  objetivos e dias/horários são opcionais (a equipe completa na entrevista).
  Tipo de serviço por lista + "Outro". **Sem idade mínima**: todo menor entra
  com autorização do responsável pendente, entregue em papel na sede.
  Session 2026-10-06 (3) do spec.md.
- **Formulário de solicitação externa (decidido em 2026-10-06, fase 8).**
  E-mail **e** telefone obrigatórios; data do evento (ou início da campanha)
  **a partir de amanhã**, sem antecedência mínima; "o que pede ao Recanto"
  (recursos esperados) **opcional**. Aprovar não publica; a confirmação, com
  os dados combinados, cria e publica o evento ou a campanha.
  Session 2026-10-06 (5) do spec.md.
- **Anonimização (decidido em 2026-10-07, fase 9).** (1) Dado que a lei
  manda guardar: a equipe pode **reter nome, CPF e/ou data de nascimento**,
  e aí a **justificativa é obrigatória**; contatos, endereço, RG e currículo
  nunca ficam. Cada anonimização é registrada (tabela `anonimizacao`,
  migração 007). (2) Anonimizar a **pessoa** alcança, na mesma operação, os
  cadastros de voluntário e as candidaturas dela (vínculo ou mesmo CPF).
  Session 2026-10-07 do spec.md. **O texto do aviso de privacidade é do
  grupo**; a equipe o publica pela tela "Privacidade (LGPD)" do Painel, que
  cria versão nova sem editar a antiga.
- **Autoatendimento do doador (decidido em 2026-10-07, fase 12).** (1)
  **Aviso de privacidade novo é aceito na próxima doação**: o doador logado
  confirma a versão nova antes do Pix, e o aceite vira mais um
  consentimento (um por versão, como no DER). (2) **A área do doador é só
  consulta**: correção de dados pela secretaria, no Painel; troca de senha
  por "Esqueci minha senha". Session 2026-10-07 (4) do spec.md.
- **Divulgação institucional (decidido em 2026-10-07, fase 11).** A página
  institucional tem **galeria opcional de até 6 imagens**; nenhuma é
  obrigatória. Imagem de notícia trocada ou retirada é só desvinculada: o
  arquivo fica no Blob público. Imagens sobem **uma por envio**, porque o
  corpo de requisição na Vercel vai até 4,5 MB. **O store público do Blob
  ainda não foi criado**: até ele existir, incluir imagem responde "não
  conseguimos receber imagens agora" (o resto funciona). Session 2026-10-07
  (3) do spec.md. **A notícia abre numa janela por cima da página
  (decidido em 2026-10-17)**, na home e em Notícias: o cartão mostra um
  resumo e "Ler mais" abre imagem grande e texto inteiro (`<dialog>`
  nativo, sem biblioteca). Descartados página própria por notícia e "levar
  até a notícia na lista". Custo aceito: a notícia não tem link próprio
  para compartilhar.
- **Gestão de usuários no Painel (decidido em 2026-10-07, fase 10).**
  (1) **O Painel não cria doador associado**: ele só nasce com a primeira
  doação associativa (decisão de 04/10); o FR-023 foi ajustado. (2)
  **Inativar é papel por papel**: a pessoa pode deixar de ser voluntária e
  continuar doadora; ela aparece inativa quando nenhum papel está ativo.
  Papel encerrado não volta, e voluntário com consentimento revogado não é
  reativado (faz novo cadastro). (3) **Funcionário cadastrado no Painel não
  registra consentimento** nem recebe e-mail: a base é o vínculo de
  trabalho. Tornar funcionário quem é voluntário ativo encerra o papel de
  voluntário, depois de confirmação. Session 2026-10-07 (2) do spec.md.
- **Termo de adesão para imprimir (decidido em 2026-10-06, FR-012a).** ~~Todo
  voluntário imprime o termo da Lei 9.608 já preenchido logo após o envio.~~
  (Revertido em 2026-10-17, ver abaixo.) A equipe imprime o termo de
  qualquer cadastro pelo Painel. **Ampliou o
  CSU05** (fluxo alternativo 12 em `docs/casos-de-uso-tcc.md`): falta levar
  ao PRD e à seção 19 do TCC. Session 2026-10-06 (4) do spec.md.
- **[Reversão] Termo do Recanto, único para maior e menor (decidido em
  2026-10-16).** O sistema imprime o termo de adesão que o Recanto **já
  usa** (`public/termo-adesao.html`), com o cabeçalho, o CNPJ, a sede na
  R. Francisco Ribeiro de Abreu, **102** e a presidente Eliege de Faria
  Barbosa, como no papel. O termo já tem "Assinatura do Responsável (caso o
  voluntário seja menor de idade)", então **a página de autorização separada
  (`autorizacao-menor.html`) saiu**: a assinatura do responsável no termo é
  a autorização. Reverte a separação de termo e autorização de 2026-10-06.
  Continua igual: "autorização pendente" até a equipe marcar o recebimento,
  e nenhum documento de menor no Blob. Vale no Portal, na triagem e no
  cadastro direto do Painel. A **data de nascimento** continua coletada
  (identifica o menor), mas não é impressa; os demais campos do formulário
  já são os do termo. Custo aceito: nome, documento e parentesco do
  responsável não são mais pedidos no papel. O CNPJ impresso é dado público
  da instituição; a regra de não versionar a chave Pix continua valendo para
  o cadastro da chave (`admin/pix.html`). Se a presidência mudar, troca-se
  o nome no HTML. Session 2026-10-16 do spec.md.
  **O termo cabe numa folha A4 (decidido em 2026-10-17).** A impressão é
  compacta (`impressao.css`), e o bloco de serviço diminui a letra quando o
  texto é longo, sem cortar nada. Para isso, "objetivos" e "dias e
  horários" passaram a aceitar **até 300 caracteres** cada (eram 2.000), no
  formulário e no servidor. Descartados: não imprimir o objetivo e cortar
  com reticências (o termo assinado ficaria incompleto).
  **[Reversão] Só a equipe imprime o termo (decidido em 2026-10-17).** O
  voluntário não imprime mais pelo site: depois do envio, o Portal avisa que
  o termo é preenchido e assinado na sede depois da aprovação, e, para o
  menor, que o responsável precisa ir à sede assinar. A equipe imprime pelo
  Painel (triagem e cadastro direto). Reverte a impressão pelo voluntário de
  2026-10-06. Como consequência, o Portal deixou de guardar os dados do
  cadastro no navegador.
- **Script de criação do banco e backup com `pg_dump` (decidido em
  2026-11-26).** `db/criar-banco.sql` é o banco inteiro no estado das
  migrações 001–010, num arquivo só, para criar banco novo
  (`npm run criar-banco`, só em banco vazio) e para o TCC. **As migrações
  continuam sendo a fonte da verdade**: banco existente se atualiza com
  `npm run migrate`, e **migração nova exige atualizar o `criar-banco.sql`**
  — o `tests/criar-banco.test.js` falha se os dois divergirem.
  **Backup com `pg_dump`** (`--format=custom --no-owner`), restauração com
  `pg_restore --no-owner`, num banco vazio. `npm run backup` (`-- --producao`
  para a main) e `npm run restaurar` só chamam essas ferramentas com a URL do
  `.env.local`, passando a senha por variável de ambiente e usando a conexão
  direta do Neon (sem `-pooler`). **Exige o PostgreSQL (cliente) instalado**,
  com `pg_dump` na versão do Neon ou mais nova. Mantém as permissões (sem
  `--no-privileges`), porque o `REVOKE` da auditoria é uma das proteções.
  Descartado um backup próprio em Node (INSERTs), feito no mesmo dia: o grupo
  preferiu a ferramenta padrão do PostgreSQL, que é o que o TCC descreve.
  **LGPD:** `backups/` está no `.gitignore`; backup da produção
  (`sage-producao-*`) só se restaura na produção (o script recusa dev e
  teste); guardar em local restrito da instituição e apagar os antigos;
  backup antigo não tem as anonimizações feitas depois dele. A restauração
  do próprio Neon continua sendo a primeira opção para desfazer um erro
  recente; o backup em arquivo é a cópia fora do Neon. O `script-banco.sql`
  da raiz (junção das migrações de outubro) ficou obsoleto e foi removido
  (2026-12-01); nunca chegou a ser commitado.
- **Relatório de doações para imprimir ou salvar em PDF (decidido em
  2026-11-10).** Tela `admin/relatorio-doacoes.html`, aberta pelo botão da
  tela de Doações, com o mesmo papel timbrado do termo de adesão (cabeçalho,
  CNPJ, sede, caixa cinza, local e data, assinaturas do responsável pela
  conferência e da presidente). Filtros: **período** (data do clique em "Já
  fiz o Pix", fuso de Brasília; padrão o mês corrente), **faixa de valor**,
  tipo (espontânea/associativa) e situação (padrão: só confirmadas). Mostra
  totais por tipo, por mês (quando passa de um mês) e a lista. Os dados vêm de
  `GET /api/admin/doacoes/relatorio`; a lógica pura está em
  `rotas/_lib/relatorio-doacoes.js`. PDF pelo `window.print` do navegador,
  **sem biblioteca de PDF**, como o termo. O próprio relatório avisa que **não
  é a arrecadação** da instituição (só Pix declarado no site, ver 2026-10-03).
  Na associativa sai só o nome do doador (nada de CPF ou contato). Faz parte da
  conferência de doações do CSU01 no Painel; não é CSU novo. Falta levar ao
  PRD e à seção 19 do TCC.
  **Período escolhido à vista (2026-11-11):** o atalho (este mês, mês passado,
  este ano, ano passado) fica marcado enquanto as datas forem as dele, e o
  relatório escreve o nome do período ("Novembro de 2026 (até hoje)", "Ano
  de 2025") antes das datas; período qualquer sai só com as datas.
  **Sem data futura (2026-11-19):** o calendário dos campos "De" e "Até"
  para em hoje (fuso de Brasília), e data digitada à mão depois de hoje é
  recusada na tela e na API (`lerFiltros`).
- **Campanhas: filtro, itens da proposta, arrecadação por recurso e relatório
  (decidido em 2026-11-11, migração 009).** Pedido do grupo; tudo dentro do
  CSU02 e do CSU08, nenhum caso de uso novo. Session 2026-11-11 (2) do spec.md.
  1. **Filtro Campanhas / Eventos** no Portal (`campanhas.html`), na tela de
     Campanhas & Eventos do Painel e na triagem de solicitações (FR-029d).
  2. **A proposta externa de campanha lista os itens que vai arrecadar** (ao
     menos um, obrigatório; `solicitacao_externa.itens_arrecadar`). Na
     confirmação eles já entram como recursos da campanha e a equipe ajusta.
     Os "recursos esperados" (o que se pede ao Recanto) continuam separados e
     continuam não virando Recurso (decisão de 05/10 mantida).
  3. **Só a equipe cria campanha que arrecada dinheiro.** Campanha nascida de
     solicitação externa não tem recurso `dinheiro` nem meta em R$ (API recusa
     na confirmação e na edição). O tipo `dinheiro` continua nas campanhas do
     Painel.
  4. **Quantidade arrecadada por recurso**, informada à mão (FR-029b): item
     com unidade (unidades, kg, litros, pacotes, caixas, fardos ou outra
     escrita pela equipe), dinheiro em R$; sem meta por item. Pode ser
     registrada **a qualquer momento, inclusive depois de encerrada** — a
     contagem final costuma sair depois do fim. O valor da barra (com meta)
     também passou a aceitar correção depois do encerramento. Tudo vai para
     o histórico. Mesma tela, botão "Registrar arrecadação".
  5. **Relatório de campanha** (`admin/relatorio-campanha.html`, FR-029e):
     a equipe escolhe uma campanha **encerrada** e imprime ou salva em PDF, no
     papel timbrado do relatório de doações. Ativa não gera relatório. Da
     proposta externa sai só o protocolo e o nome de quem propôs.
  6. **"Descrição" virou "objetivo"** em evento e campanha, nas telas, na API
     e no banco (`RENAME COLUMN` na migração 009), igual à solicitação
     externa. A descrição do **recurso** continua "descrição".
  7. **"Ver dados" em todo evento e campanha**, ativos e encerrados: janela só
     de consulta com todos os dados, recursos, arrecadação e quem fez cada
     coisa — como a consulta de pessoas. Antes, o encerrado não se editava e
     também não se consultava.
  O DER não muda: ele só tem entidades e relacionamentos, sem atributos
  (corrigido em 2026-11-11). Os campos novos estão nos diagramas de classes
  (`docs/diagrama-classes-dominio.drawio` e `-projeto.drawio`) e no
  diagrama Bachman (`docs/Sagedb_bachman2roxo.png`). Pendente: levar ao PRD
  e à seção 19 do TCC. **Depois do merge, rodar `npm run migrate` na `dev` e
  `npm run migrate -- --producao` na `main`**: até lá, quem estiver com a
  `main` antiga no `npm run dev` contra a `dev` migrada vai ver erro em
  campanhas (coluna `descricao` não existe mais).
- **Prioridade do item necessário: alta, média ou baixa (decidido em
  2026-10-05).** O CSU07 falava em "prioridade" sem valores, e o protótipo
  usava só "urgente sim/não". Os de prioridade alta são os "itens mais
  urgentes" do Painel (FR-036); o Portal lista os ativos da alta para a baixa
  (FR-003, FR-026). Na mesma revisão de consistência (Session 2026-10-05 (2)
  do spec.md), os dados de contato da solicitação externa — nome da pessoa
  ou organização, e-mail e telefone — foram trazidos do protótipo e
  conferidos pelo grupo.
- **Cinco decisões do `/speckit-clarify` (2026-10-05)**, Session 2026-10-05
  (3) do spec.md:
  1. **Associativa com CPF/e-mail já cadastrado, sem login** (FR-006b):
     mensagem neutra pedindo login, nada é registrado e o QR não é gerado.
     O formulário não revela quem é associado.
  2. **Revogação de consentimento tem efeito por papel** (FR-057), sem
     anonimizar: submissão em triagem vira "encerrada a pedido do titular";
     voluntário ativo é inativado; doador associado tem a conta inativada.
     Anonimizar é outro pedido (FR-055).
  3. **Retenção de 6 meses para tudo cuja finalidade acabou** (FR-056):
     inclui solicitação externa rejeitada/encerrada e o currículo de quem
     foi aprovado (6 meses após a efetivação, só o currículo). **Doador
     associado inativo não tem prazo automático** — só anonimiza a pedido.
  4. **Anonimização de doador com doações confirmadas** (FR-055): ficam só
     valor, data/hora, tipo e status, ligados a "doador anonimizado". Nenhum
     dado pessoal é retido — quem pagou já consta do extrato bancário.
  5. **Evento/campanha vencido é encerrado automaticamente** (FR-029c), com
     o sistema como autor na auditoria; o funcionário continua podendo
     encerrar antes. O Portal esconde o que venceu mesmo antes de o status
     mudar, porque a tarefa agendada da Vercel gratuita roda só uma vez
     por dia.
  Ficou para depois: validade e reenvio dos links de senha (vai para o
  plano).
- **Página institucional editável no Painel (decidido em 2026-10-05).** A
  equipe edita história, missão, equipe, acolhimento de residentes e bazar
  numa tela própria (FR-001a), com
  imagens opcionais de texto alternativo obrigatório e histórico das
  versões. Entrou no CSU03 (fluxo alternativo 04), não é CSU novo. Motivo:
  o grupo entrega e sai; texto fixo no HTML travaria a instituição. Não é
  notícia — não se publica nem despublica. O protótipo ainda não tem a tela.
- **Texto institucional do Recanto e duas seções novas (2026-10-06).** O
  Recanto entregou o texto da página (fundação em 7/1/1983, 22 residentes,
  diretoria voluntária presidida pela Sra. Eliege de Faria Barbosa). Além de
  história, missão e equipe, ele tem **"Acolhimento de residentes"** e
  **"Nosso bazar"**, que viraram seções **editáveis** (migração 006), porque
  o dia do bazar e a situação de vagas mudam. A seção de acolhimento é só
  texto informativo — **cadastro de residentes continua fora do escopo**. O
  texto entra pelo `db/seed.js`; números como "22 residentes" envelhecem e a
  equipe atualiza pelo Painel. Session 2026-10-06 (2) do spec.md.
- **Constituição 3.0.0: emenda ao Princípio IV (ratificada em 2026-10-05)**
  pelo responsável pelo projeto, com ciência do orientador. O texto 2.0.0
  exigia três perfis com acesso (funcionário, voluntário e doador); o
  sistema decidido tem dois — conta institucional do Painel e doador
  associado no autoatendimento —, desde as decisões de 13/08 (FR-040) e
  03/10 (sem autoatendimento de voluntário). A emenda só alinha o texto ao
  desenho, sem mudar o sistema. Se alguém ler o Princípio IV pedindo login
  de funcionário ou voluntário, está lendo a versão 2.0.0.
- **Ajustes vindos do `/speckit-analyze` (aprovados pelo grupo em
  2026-10-06)**, Session 2026-10-06 do spec.md:
  1. **Constituição 3.0.1 (PATCH):** o Princípio VIII agora diz que a conta
     do doador associado **não** depende de triagem (não dá contato com os
     residentes; a doação continua esperando a conferência no extrato). O
     Princípio VII deixou de falar em "imagem de QR code" — o QR é gerado a
     partir da chave.
  2. **Voluntário cadastrado direto no Painel coleta o termo de adesão
     inteiro** (FR-023), porque a Lei 9.608/1998 vale para qualquer caminho
     de cadastro. Vira um cadastro de voluntário com origem "Painel": adulto
     já aprovado; menor pendente até a autorização ser recebida.
  3. **Declaração de doação não se edita** (exceção no FR-037): o que foi
     conferido contra o extrato é prova da conferência. Declaração errada é
     marcada como não localizada. Os dados das três submissões com triagem
     passaram a ser corrigíveis no Painel.
  4. Ajustes técnicos sem decisão nova: ~~toda tabela ganhou autor e data na
     própria linha (constituição, "Persistência")~~ (**[Reversão] desde
     2026-12-12 autor e data ficam no log**, ver "Quem criou e quem alterou
     fica no log"); recurso de campanha e
     imagem da página institucional são **desativados**, nunca apagados;
     respostas da API sem cache (SC-002); inativos visíveis na busca de
     usuários; ajuda contextual nas três triagens. `tasks.md` renumerado
     (128 tarefas).
- **Falhas de serviços externos não derrubam o registro do usuário
  (2026-09-04).** Se o e-mail de confirmação falhar, o cadastro/candidatura/
  solicitação é mantido, o sistema tenta reenviar uma vez e, persistindo a
  falha, registra internamente para reenvio manual (FR-049a). Do lado da
  doação, a reversão para Pix estático eliminou a dependência de API: se
  nenhuma chave Pix estiver cadastrada, o fluxo de declaração simplesmente
  não é oferecido (FR-007a). Uma doação já confirmada não pode ser confirmada
  de novo, e declarações pendentes com valor/data próximos são sinalizadas ao
  funcionário como possível duplicata (FR-050). Não existe mais janela de 15
  minutos: toda declaração nasce pendente e assim fica até a conferência
  humana.
- **A chave Pix do Recanto é o CNPJ da instituição (confirmado 2026-09-05).**
  Bom caso: CNPJ é dado público de pessoa jurídica, então exibi-lo no Portal
  não levanta questão de LGPD, e ainda mostra ao doador que ele paga para a
  instituição e não para uma pessoa física. Se algum dia trocarem por CPF ou
  telefone pessoal, **parar e reavaliar** — aí passaria a ser exposição de
  dado pessoal num projeto que colocou a LGPD no escopo, além de o dinheiro
  cair em conta de pessoa física, o que atrapalha a prestação de contas.
  **A chave não fica no repositório.** É cadastrada pela equipe no Painel
  (`admin/pix.html`, FR-007) e vive na tabela `chave_pix_institucional`.
  Nunca escrever a chave no código nem em arquivo versionado.
- **Três decisões de equipe fechadas em 2026-09-23** (não dependiam da
  instituição, estavam só esperando o grupo decidir):
  1. **FR-014 — a equipe de triagem não recebe e-mail.** Nova submissão de
     voluntário aparece só como pendência no painel (FR-036). Consequência
     aceita: a submissão aguarda até alguém abrir o painel — compatível com o
     aviso de "a análise pode levar alguns dias" que o autor já recebe. O
     e-mail do FR-049 continua indo para o **autor**, não para a equipe.
  2. **FR-028 — 30 dias** para sinalizar item necessário sem atualização.
     Fica como configuração editável, nunca constante no código.
  3. **FR-030 — conflito de data é aviso, não bloqueio.** Confirmação do que o
     spec já previa: o funcionário decide, porque só ele conhece o contexto.
- **Área de ajuda DENTRO do Painel Administrativo (decidido em 2026-09-23).**
  Não é documento entregue à parte: é **tela do sistema**, em `admin/`
  (FR-060, FR-060a), somada a ajuda contextual nas telas menos
  autoexplicativas (FR-061). Motivo da escolha: documento entregue se perde,
  desatualiza no computador de alguém e não alcança quem entrar na
  instituição daqui a três anos; a página no Painel está sempre à mão de quem
  opera.
  **Esta decisão ampliou o escopo** e por isso o PRD precisa ser atualizado —
  é a regra do "Inegociável" sendo cumprida, não contornada.
  Três definições que evitam redebater:
  1. **Entrou como requisitos (FR-060, FR-060a, FR-061), não como CSU12.**
     Tela de ajuda não é caso de uso de negócio — não há ator atingindo um
     objetivo institucional. Criar um décimo segundo CSU obrigaria a
     renumerar e reescrever "11 casos de uso" em todo o documento do TCC sem
     ganho nenhum de clareza. **Continuam sendo 11 CSUs.** (A contagem mudou
     para 15 em 2026-11-11, por outro motivo; a ajuda continua fora dos
     casos de uso, agora pelo critério "meio, não objetivo do ator".)
  2. **É escrita depois do sistema construído**, contra as telas reais.
     Escrever antes produziria ajuda de telas que ainda vão mudar.
  3. **Cobre só o Painel, não o Portal Público.** Se o doador ou o voluntário
     precisar de ajuda para usar o site, o problema é da tela e se corrige na
     tela — é o que o Princípio I exige e o que o FR-010a já faz na doação.
     A ajuda existe para o Painel porque o grupo entrega e sai, e ninguém do
     Recanto recebe treinamento.
  O FR-060a exige uma seção sobre **o que o sistema não faz** — não enxerga a
  conta bancária, não confirma doação sozinho, não aprova ninguém sem ação
  humana e não apaga cadastro. Expectativa errada da equipe quebra a operação
  tanto quanto funcionalidade faltando: se acharem que a doação confirma
  sozinha, ninguém vai conferir o extrato.
- **Acesso ao Painel Administrativo é por conta institucional compartilhada**,
  não por login individual por funcionário. Como consequência, **a auditoria
  registra qual conta institucional executou cada ação, não qual funcionário
  específico** — rastreabilidade individual não é possível nesse desenho, e
  isso foi aceito conscientemente, não é lacuna.
- **Tentativa de acesso a uma funcionalidade fora do nível de permissão do
  perfil é negada e registrada** no histórico de auditoria.
- **Autoatendimento do doador associado permite redefinição de senha por
  e-mail**, sem depender de um funcionário. **Desde 2026-10-03 o voluntário
  não tem autoatendimento** — acompanha a triagem pelo protocolo e pelos
  e-mails. O nome do CSU09 ("Autoatendimento de Voluntário/Doador") precisa
  ser ajustado no PRD para "Autoatendimento do Doador Associado".
- **Padrão de documentação dos casos de uso:** Código/Nome, Sumário, Ator
  Principal/Secundário, Pré-condições, Fluxo (colunas Ator/Sistema),
  Pós-condições — mesmo formato das seções 19.1/19.2 (Histórias de Usuário +
  Testes de Aceitação) do modelo do TCC. Qualquer caso de uso novo segue esse
  mesmo formato, sem inventar estrutura própria. Essa seção já foi expandida
  de 19 para 21 histórias, incorporando os itens acima (protocolo de doação,
  redefinição de senha, controle de acesso por permissão, entre outros).

## Os 16 casos de uso (referência rápida, desde 2026-12-10)

CSU01 Doar via Pix · CSU02 Manter Campanhas e Eventos · CSU03 Manter
Notícias · CSU04 **Manter Pessoas** (com painel consolidado e os pedidos do
titular: correção, revogação e anonimização) · CSU05 Cadastrar Voluntário ·
CSU06 Cadastrar Candidato a Vaga · CSU07 Manter Itens Necessários · CSU08
Solicitar Evento/Campanha Externa · CSU09 Autoatendimento do Doador Associado
· CSU10 Consultar Status de Solicitação · CSU11 Manter Página Institucional ·
CSU12 Manter Chave Pix · CSU13 Manter Aviso de Privacidade · CSU14 Manter
Configurações · CSU15 Consultar Auditoria · CSU16 Conferir Doação (a
conferência no extrato, que até 2026-12-09 era o fluxo alternativo 03 do
CSU01).

**Atenção ao número CSU11:** até 2026-11-10 ele era "Exercício de Direitos do
Titular (LGPD)". Documento antigo que cite "CSU11" para LGPD está falando do
que hoje é o CSU04 (fluxos alternativos 12 e 13) e o CSU13.

No documento do TCC vão descritos por inteiro só os seis principais (CSU01,
02, 04, 05, 06 e 08) e o CSU16, que saiu do CSU01; os demais entram numa
lista com sumário. Ver "Casos de uso alinhados ao DER" e "Correções do
orientador nos casos de uso" em "Decisões já tomadas".

Esses 16 são o recorte de alto nível do PRD. O detalhamento em
FRs/cenários de aceitação (spec.md e seção 19) já passou de FR-001–FR-044
para FR-001–FR-061 (com subitens como FR-007a e FR-049a; FR-033 e FR-059
removidos em 2026-10-03, números reservados), com as adições listadas em
"Decisões já tomadas" — ao consultar requisito por número, usar a versão mais
recente do spec.md, não esta lista resumida.

**Pendências (atualizado em 2026-09-05):**

1. **(Atualizado em 2026-10-05)** Os **11 casos de uso** estão revisados em
   `docs/casos-de-uso-tcc.md`, no layout do `SAGE_Casos_de_Uso.docx` do grupo
   e alinhados às decisões de 03 e 04/10. Regra adotada na revisão: o fluxo
   principal termina quando o sistema registra a submissão; decisões humanas
   com mais de um resultado (aprovar, rejeitar, chamar para entrevista,
   confirmar, não localizar) são fluxos alternativos; validações e erros são
   fluxos de exceção, nunca "caso inválido, retorna" dentro do principal.
   **Falta colar no PRD e na seção 19** do documento do TCC.
2. ~~O protótipo em `public/` ainda tem `doacoes.html` e `admin/doacoes.html`
   descrevendo o fluxo com API de pagamentos.~~ **Resolvido em 2026-10-06**
   (fase 4 / US2): declaração "Já fiz o Pix" + conferência manual no Painel.
3. Fotos institucionais reais ainda precisam vir do Recanto (o hero já é
   a fachada real desde 2026-10-05), cada uma com texto alternativo
   (Princípio II).
4. ~~As credenciais de demonstração do `public/README.md` (`admin`/`admin123`
   e as de autoatendimento) existem só na camada mock e **não podem**
   sobreviver ao `db/seed.js` real.~~ **Resolvido em 2026-10-07** (fase 12):
   saíram da tela de login e do `public/README.md`.
5. ~~Plano desatualizado em relação ao spec.~~ **Resolvido em 2026-10-05**:
   `/speckit-plan` refeito — `plan.md`, `research.md` (D1–D18),
   `data-model.md`, `contracts/api.md` e `quickstart.md` seguem o spec de
   05/10 e a constituição 3.0.0. Links de senha: definição vale 7 dias,
   redefinição 1 hora, uso único, novo link pela tela "esqueci minha senha"
   (research D11). A verificação do FR-006b deixa descobrir por comparação
   se um CPF/e-mail é de associado; o plano limita tentativas e **o grupo
   aceitou o risco residual em 2026-10-05**, junto com as demais decisões
   técnicas do plano (research D15). Não reabrir sem fato novo. O protótipo continua precisando acompanhar (triagens com
   entrevista, autoatendimento só do doador, página de autorização para
   imprimir) — a lista completa de telas está em `plan.md`.
6. ~~**(2026-10-04)** Correções do protótipo apontadas na revisão do grupo.~~
   **Resolvida em 2026-10-07** (fase 14): todas feitas; detalhe abaixo.
   Correções do protótipo apontadas na revisão do grupo,
   já refletidas no spec e ainda não feitas no front: ~~doação sem
   protocolo e sem anexo, sem o botão que simula a confirmação~~ (**feito
   em 2026-10-06**, fase 4); meta opcional e valor arrecadado manual nas
   campanhas (Portal desde a fase 3; tela do Painel **feita na fase 5**); ~~nome do evento na solicitação externa~~ (**feito na fase 8**); máscara de telefone em
   todos os formulários e telefone visível ao admin fora da edição (**conferido
   na fase 14**); ~~editar,
   despublicar e imagem em notícias~~ (**feito na fase 11**); ~~CPF e data de nascimento na
   candidatura~~ (**feito na fase 7**). Depende do back: abrir anexos e ler a descrição inteira no
   Painel. **(2026-10-05)** Trocar a caixa "urgente" de `admin/itens.html`
   pela escolha de prioridade alta/média/baixa, e ordenar por ela no Painel,
   na home e em `doacoes.html` (home e `doacoes.html` feitas na fase 3;
   Painel feito na fase 5).
7. ~~Emenda ao Princípio IV pendente de ratificação.~~ **Resolvida em
   2026-10-05** — ver "Constituição 3.0.0" em "Decisões já tomadas".
8. **(2026-10-07) O que ficou depois das 13 fases** — o sistema está
   completo no código; falta o que depende de pessoas ou de conta externa:
   - **Portões manuais da constituição** (acessibilidade, responsividade nos
     quatro navegadores, cenários V1–V12 do quickstart e QR com a chave real
     depois de cada troca): resultado parcial em
     `specs/001-portal-painel-ilpi/checklists/portoes.md`.
   - **Aviso de privacidade aprovado pela instituição**: enquanto o texto
     publicado for o rascunho do grupo (a tela de LGPD avisa), publicar a
     versão aprovada pelo Recanto. O texto vigente é
     `docs/aviso-privacidade-revisado.txt` (2026-10-17); a versão anterior
     (`docs/aviso-privacidade.md`, branch descartada em 2026-11-24) prometia
     **responder ao titular em até 15 dias** (LGPD art. 19, II), e o texto
     atual não promete prazo. **O grupo decide se recoloca essa frase** antes
     de levar o aviso à instituição.
   - **Fotos reais** do Recanto, incluídas pela equipe na tela "Página
     institucional" (até 6, com texto alternativo).
   - **Testar envio de imagem** depois de o store público do Blob estar
     conectado (criado em 2026-10-07) — no site publicado, ou no
     `npm run dev` com `BLOB_PUBLICO_READ_WRITE_TOKEN`.
   - **Variáveis do banco na Vercel** marcadas "Needs Attention": tirar o
     ambiente Development e, se quiserem, trocar a senha e salvar como
     Sensitive. Adiado pelo grupo em 2026-10-07.
   - **Colar no PRD e no documento do TCC** os textos já prontos em `docs/`
     (atualizados em 2026-10-07): os casos de uso de
     `docs/casos-de-uso-tcc.md` (reorganizados em 15 em 2026-11-11: no TCC,
     os seis principais por inteiro e os demais em lista), com as decisões
     das fases 10 a 14 (seção 19), o diagrama `docs/diagrama-casos-de-uso.puml`,
     e os objetivos específicos e requisitos de
     `docs/requisitos-tcc-revisado.md`, reorganizados pelo critério "RF = o
     que o sistema faz; RNF = características e restrições". Falta só colar;
     o texto não precisa mais ser escrito.

## Inegociável

- Não implementar nada fora dos 16 CSUs sem antes atualizar o PRD e este
  arquivo — código certo pra escopo errado é o erro mais caro de evitar aqui.
- Não reintroduzir boleto/cartão ou exclusão física de usuário sem decisão
  explícita da equipe registrada aqui. Anonimização a pedido do titular
  (FR-055) **não** é exclusão física e é permitida — a linha do registro, o
  histórico e a auditoria continuam existindo.
- Não reintroduzir API de pagamentos/cobrança Pix dinâmica/webhook no CSU01
  sem uma nova decisão explícita. **Esta regra inverteu de sinal em
  2026-09-04:** antes ela proibia o Pix estático; agora o Pix estático é a
  decisão vigente (ver "Decisões já tomadas"). Se alguém propuser API de
  pagamentos partindo do spec antigo, é sinal de que está lendo uma versão
  desatualizada.
- Não justificar o Pix estático por "custo zero" — essa justificativa
  específica já foi derrubada pelo orientador e reabri-la reabre a discussão
  toda. O argumento correto é a eliminação da dependência de conta PJ em
  gateway (ver "Decisões já tomadas").
- Não tratar a declaração do doador como confirmação de recebimento. Sem API,
  só um funcionário conferindo o extrato bancário pode confirmar uma doação.
- Não assumir C#/MySQL em nenhum plano técnico novo — a stack de hospedagem
  e banco já está decidida (Vercel + Neon/PostgreSQL).

## Harness — peças que já existem / ainda faltam

- [x] Memória do projeto — este arquivo.
- [ ] Regra por área — ainda não há pasta com restrição própria documentada.
      Candidata natural: uma regra em `admin/` sobre quem pode aprovar
      voluntário/candidato (liga com a triagem obrigatória acima).
- [ ] Hook — nenhum definido ainda. Só criar quando um erro real acontecer
      duas vezes (ex.: alguém commitar sem seguir o formato de caso de uso).
- [ ] Skill / Agente — não neste estágio do projeto (Parte 8 do kit de
      harness: só depois de um procedimento se repetir de fato).

---

*Atualizado a partir das decisões tomadas com o orientador e das definições
de escopo do grupo. Revisem, corrijam o que estiver errado ou desatualizado,
e datem qualquer mudança.*