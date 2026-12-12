# SAGE — Tabelas do Banco de Dados

> Banco: **Neon (PostgreSQL)**. Fonte: migrações `db/migrations/001` a `011`
> (estado de 12/12/2026). Dicionário de dados conferido contra o SQL, não só contra o
> `data-model.md`. São **26 tabelas**: 25 do sistema e a `schema_migrations`, tabela de
> controle da ferramenta de migração (seção 6.7), que aparece no Bachman e na lista de tabelas
> mas não no DER nem nos diagramas de classes, porque não faz parte do modelo de dados.

**Convenções**

- **PK** chave primária · **FK** chave estrangeira · **UQ** valor único · **NN** obrigatório (`NOT NULL`).
- Identificadores são `uuid` gerados por `gen_random_uuid()` (extensão `pgcrypto`), exceto
  `registro_auditoria` (`bigserial`), `conteudo_institucional` (linha única, `id = 1`),
  `configuracao` e `aviso_privacidade` (chave textual) e `limite_tentativa` (chave composta).
- Carimbos de tempo são `timestamptz`; datas de negócio são `date`.
- **Nenhuma tabela de negócio é excluída fisicamente** (Princípio III). Remover é mudar
  `status` ou desativar (`ativo = false`). Dado pessoal só desaparece por anonimização:
  os campos viram `[anonimizado]` e `anonimizado_em` é preenchido (FR-055).
- Colunas `*_por` guardam o autor da ação: a conta institucional, o doador, `publico`
  (submissão do Portal) ou `sistema` — nunca o funcionário individual (FR-035).

---

## Resumo

| # | Tabela | Grupo | Finalidade | CSU / requisito |
|---|---|---|---|---|
| 1 | `pessoa` | Pessoas e acesso | Pessoa cadastrada, identificada pelo CPF | CSU04, FR-048 |
| 2 | `papel` | Pessoas e acesso | Papéis da pessoa: funcionário, voluntário, doador associado | CSU04, FR-048 |
| 3 | `conta_institucional` | Pessoas e acesso | Login compartilhado do Painel Administrativo | FR-040 |
| 4 | `token_senha` | Pessoas e acesso | Links de definição e redefinição de senha do doador | CSU09, FR-046 |
| 5 | `cand_voluntario` | Submissões | Cadastro de voluntário com triagem | CSU05 |
| 6 | `cand_funcionario` | Submissões | Candidatura a vaga com triagem | CSU06 |
| 7 | `solicitacao_externa` | Submissões | Pedido externo de evento ou campanha | CSU08 |
| 8 | `aviso_privacidade` | LGPD | Versões do aviso de privacidade | CSU13, FR-053 |
| 9 | `consentimento` | LGPD | Aceite do aviso, com data, finalidade e revogação | CSU01, CSU04–CSU06, CSU08, FR-051 |
| 10 | `anonimizacao` | LGPD | Registro de cada anonimização (somente inclusão) | CSU04, FR-055 |
| 11 | `chave_pix_institucional` | Doação | Chave Pix da instituição usada para gerar o QR code | CSU12, FR-007 |
| 12 | `doacao` | Doação | Declaração "Já fiz o Pix" e sua conferência | CSU01 |
| 13 | `item_necessario` | Conteúdo | Itens de que a instituição precisa | CSU07 |
| 14 | `evento` | Conteúdo | Eventos divulgados no Portal | CSU02 |
| 15 | `campanha` | Conteúdo | Campanhas de arrecadação | CSU02 |
| 16 | `recurso` | Conteúdo | O que cada campanha arrecada | CSU02 |
| 17 | `noticia` | Conteúdo | Notícias do Portal | CSU03 |
| 18 | `conteudo_institucional` | Conteúdo | Textos da página institucional (linha única) | CSU11, FR-001a |
| 19 | `conteudo_institucional_imagem` | Conteúdo | Imagens da página institucional | CSU11, FR-001a |
| 20 | `arquivo` | Operação | Ponteiro para arquivos no Vercel Blob | FR-017, FR-032b |
| 21 | `registro_auditoria` | Operação | Quem fez o quê e quando (somente inclusão) | CSU15, FR-035, FR-047 |
| 22 | `historico_alteracao` | Operação | Valor anterior de cada edição | FR-037 |
| 23 | `falha_email` | Operação | E-mails que não puderam ser enviados | CSU15, FR-049a |
| 24 | `configuracao` | Operação | Valores editáveis (prazos, contato) | CSU14, FR-028, FR-056 |
| 25 | `limite_tentativa` | Operação | Contador técnico contra tentativas repetidas | research D13 |
| 26 | `schema_migrations` | Controle | Migrações já aplicadas ao banco (usada só pelo `db/migrate.js`) | research D7 |

**Relacionamentos (chaves estrangeiras)**

As 17 chaves estrangeiras do banco. O nome do relacionamento é o do DER (`docs/der-sage.drawio`)
ou, para as tabelas que não estão no DER, o dos diagramas de classes. A cardinalidade segue a
mesma leitura do DER: o número junto de uma tabela diz quantas linhas dela se ligam a **uma**
linha da outra. Nenhuma FK tem `ON DELETE CASCADE`: apagar uma linha com dependentes é recusado.

| Relacionamento | Cardinalidade | Coluna (FK) | Nulo? | Única? |
|---|---|---|---|---|
| pertence | `pessoa` (1,1) — (0,N) `papel` | `papel.pessoa_id` | não | não |
| realiza | `pessoa` (0,1) — (0,N) `doacao` | `doacao.pessoa_id` | sim | não |
| submete | `pessoa` (1,1) — (0,N) `cand_funcionario` | `cand_funcionario.pessoa_id` | não | não |
| submete | `pessoa` (1,1) — (0,N) `cand_voluntario` | `cand_voluntario.pessoa_id` | não | não |
| aceita | `pessoa` (0,1) — (0,N) `consentimento` | `consentimento.pessoa_id` | sim | com `aviso_versao` |
| concorda | `cand_funcionario` (0,1) — (0,1) `consentimento` | `consentimento.cand_funcionario_id` | sim | sim |
| concorda | `cand_voluntario` (0,1) — (0,1) `consentimento` | `consentimento.cand_voluntario_id` | sim | sim |
| aprova | `solicitacao_externa` (0,1) — (0,1) `consentimento` | `consentimento.solicitacao_externa_id` | sim | sim |
| referencia | `aviso_privacidade` (1,1) — (0,N) `consentimento` | `consentimento.aviso_versao` | não | não |
| arrecada | `campanha` (1,1) — (0,N) `recurso` | `recurso.campanha_id` | não | não |
| decorre | `solicitacao_externa` (0,1) — (0,1) `campanha` | `campanha.solicitacao_origem_id` | sim | sim |
| deriva | `solicitacao_externa` (0,1) — (0,1) `evento` | `evento.solicitacao_origem_id` | sim | sim |
| origina | `anonimizacao` origem (0,1) — (0,N) derivadas | `anonimizacao.origem_id` | sim | não |
| possui | `pessoa` (1,1) — (0,N) `token_senha` | `token_senha.pessoa_id` | não | não |
| anexa | `arquivo` (0,1) — (0,1) `cand_funcionario` | `cand_funcionario.curriculo_arquivo_id` | sim | sim |
| ilustra | `arquivo` (0,1) — (0,1) `noticia` | `noticia.imagem_arquivo_id` | sim | sim |
| exibe | `arquivo` (1,1) — (0,1) `conteudo_institucional_imagem` | `conteudo_institucional_imagem.arquivo_id` | não | sim |

Em **pertence**, o mínimo junto de `papel` passou de 1 para 0 em 2026-12-12: quem se candidata
já é pessoa, antes de ter qualquer papel (ver **submete**, abaixo).

**submete** substituiu **efetiva** em 2026-12-12, a pedido do orientador: toda candidatura
pertence a uma pessoa, e nome, CPF, nascimento, contatos, RG e endereço ficam só em `pessoa`.
Antes, a pessoa só nascia na aprovação e esses dados se repetiam nas duas tabelas de
candidatura. A aprovação continua registrada pelo status da candidatura e pelo `papel`, cujo
`origem_id` aponta para ela.
Os relacionamentos de consentimento (**aceita** com a pessoa, **concorda** com as candidaturas e
**aprova** com a solicitação externa) formam um arco exclusivo: o
`CHECK (num_nonnulls(...) = 1)` de `consentimento` exige exatamente um dono.

`conteudo_institucional_imagem` não tem FK para `conteudo_institucional`: essa tabela tem uma
única linha, então toda imagem da galeria é dela. No DER esse vínculo aparece como
**contém** — `conteudo_institucional` (1,1) — (0,N) `conteudo_institucional_imagem` —, um dos
dois relacionamentos do DER sem chave estrangeira. O máximo de 6 imagens ativas é regra da aplicação.

O outro par é **executa**, `pessoa` (0,1) — (0,N) `registro_auditoria`, e **efetua**,
`conta_institucional` (0,1) — (0,N) `registro_auditoria` (desde 2026-11-27; nomes distintos desde
2026-12-12). O autor da ação fica em `autor_tipo` + `autor_id`,
e uma FK só apontaria para uma das duas tabelas; ver 6.2.

Referências **sem FK** (podem apontar para tabelas diferentes, indicadas por outra coluna):
`papel.origem_id` (o `cand_voluntario` ou `cand_funcionario` que originou o papel),
`anonimizacao.entidade_id`, `registro_auditoria.autor_id` e `entidade_id`,
`historico_alteracao.entidade_id` e `falha_email.entidade_id`.

---

## 1. Pessoas e acesso

### 1.1 `pessoa`

Pessoa cadastrada (entidade Pessoa do DER). Uma pessoa = uma linha, pelo CPF. Estar
cadastrada **não** dá acesso: só o doador associado tem login.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `cpf` | text | NN, UQ entre não anonimizados | CPF, só dígitos |
| `nome` | text | NN | Nome completo |
| `email` | text | UQ (sem diferenciar maiúsculas) entre não anonimizados | E-mail |
| `telefone` | text | | Telefone brasileiro |
| `data_nascimento` | date | | Data de nascimento |
| `rg`, `escolaridade`, `profissao` | text | | Dados do termo de adesão (desde 2026-12-12) |
| `endereco`, `bairro`, `cep`, `cidade`, `uf` | text | | Endereço (desde 2026-12-12) |
| `ativo` | boolean | NN, padrão `true` | Inativação reversível (FR-024) |
| `senha_hash` | text | | Hash `scrypt`; só doador associado |
| `senha_definida_em` | timestamptz | | Nulo até usar o link de definição |
| `anonimizado_em` | timestamptz | | Data da anonimização (FR-055) |
| `criado_por`, `criado_em` | text, timestamptz | NN | Autoria da criação |
| `atualizado_por`, `atualizado_em` | text, timestamptz | | Última alteração |

Índices: `pessoa_cpf_unico (cpf)` e `pessoa_email_unico (lower(email))`, ambos únicos e
parciais (`WHERE anonimizado_em IS NULL`).

Quem envia uma candidatura pelo Portal com um CPF que já existe é ligado à mesma pessoa, e o
formulário **nunca troca** o que já está gravado: só preenche campos vazios, e o e-mail nunca.
O formulário não tem login, e trocar o e-mail de alguém abriria a conta dele pelo "Esqueci
minha senha". CPF novo com o e-mail de outra pessoa cria a pessoa sem e-mail. A equipe corrige
os dados pelo Painel depois de conferir a pessoa (decisão de 2026-12-12).

### 1.2 `papel`

Um papel por linha; implementa as especializações do DER.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `pessoa_id` | uuid | NN, FK → `pessoa` | Dono do papel |
| `tipo` | text | NN, `funcionario` \| `voluntario` \| `doador_associado` | Tipo de papel |
| `status` | text | NN, `ativo` \| `inativo` \| `encerrado`, padrão `ativo` | Situação |
| `origem_id` | uuid | | Cadastro de voluntário ou candidatura que originou o papel |
| `inicio_em` | timestamptz | NN | Início do papel |
| `fim_em` | timestamptz | | Fim (nulo enquanto ativo) |
| `criado_por` | text | NN | Autor da criação |
| `alterado_por`, `alterado_em` | text, timestamptz | | Última mudança de status |

Índice único parcial `papel_exclusivo_ativo (pessoa_id) WHERE tipo IN ('funcionario','voluntario') AND status = 'ativo'`:
funcionário e voluntário ativos são **exclusivos** na mesma pessoa (FR-048).
O papel de doador associado convive com qualquer outro.

### 1.3 `conta_institucional`

Login compartilhado do Painel. Não é pessoa e não tem nível de permissão.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `identificador` | text | NN, UQ | Login (o Gmail institucional) |
| `senha_hash` | text | NN | Hash da senha própria do Painel |
| `ativo` | boolean | NN, padrão `true` | Conta habilitada |
| `criado_por`, `criado_em` | text, timestamptz | NN | Autoria da criação |
| `atualizado_por`, `atualizado_em` | text, timestamptz | | Última alteração |

### 1.4 `token_senha`

Links de definição (válidos por 7 dias) e redefinição (1 hora) de senha, de uso único.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `pessoa_id` | uuid | NN, FK → `pessoa` | Dono do link |
| `finalidade` | text | NN, `definir` \| `redefinir` | Tipo de link |
| `token_hash` | text | NN, UQ | SHA-256 do token (o token não é gravado) |
| `expira_em` | timestamptz | NN | Validade |
| `usado_em` | timestamptz | | Quando foi usado |
| `invalidado_em` | timestamptz | | Invalidado por um link mais novo |
| `criado_em` | timestamptz | NN | Emissão |

---

## 2. Submissões públicas com triagem

As três têm **protocolo** (consulta pública de status, CSU10), nascem no status inicial e
só mudam por ação humana no Painel (Princípio VIII). Colunas comuns às três:

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `protocolo` | text | NN, UQ | `VOL-…`, `CAN-…` ou `SOL-…` |
| `status` | text | NN, CHECK | Etapa da triagem (valores em cada tabela) |
| `motivo_rejeicao` | text | | Opcional (decisão de 03/10/2026) |
| `triado_por`, `triado_em` | text, timestamptz | | Última decisão de triagem |
| `concluido_em` | timestamptz | | Rejeição ou encerramento; início do prazo de retenção de 6 meses (FR-056) |
| `anonimizado_em` | timestamptz | | Data da anonimização |
| `criado_por`, `criado_em` | text, timestamptz | NN | Autoria do envio |

### 2.1 `cand_voluntario`

O que é do cadastro de voluntário. Os dados pessoais do termo de adesão da Lei 9.608/1998
(nome, CPF, RG, nascimento, endereço, contatos, escolaridade, profissão) estão em `pessoa`.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| *(colunas comuns)* | | | |
| `status` | text | `pendente` \| `entrevista` \| `aprovado` \| `rejeitado` \| `encerrado_titular` | Etapa |
| `pessoa_id` | uuid | NN, FK → `pessoa` | Quem se candidatou (**submete**) |
| `origem` | text | NN, `portal` \| `painel`, padrão `portal` | Onde foi cadastrado |
| `tipo_servico`, `objetivos`, `condicoes` | text | | Serviço voluntário pretendido |
| `menor_de_idade` | boolean | NN | Calculado no envio, pela data de nascimento da pessoa |
| `autorizacao_status` | text | NN, `nao_se_aplica` \| `pendente` \| `recebida` | Autorização em papel do responsável |
| `autorizacao_recebida_por`, `_em` | text, timestamptz | | Quem marcou a autorização como recebida |

CHECK: não pode estar `aprovado` com autorização `pendente` (FR-012).

No DER, esta tabela é a entidade `cand_voluntario`, uma das duas especializações de
`candidatura` (total e exclusiva). `candidatura` não tem tabela própria: foi mapeada como uma
tabela por entidade especializada, e as colunas comuns se repetem aqui e em `cand_funcionario`.
A linha de origem `painel` existe apenas para guardar o termo de adesão de quem a equipe
cadastrou direto (FR-023); conceitualmente, esse voluntário não passou por candidatura.
Desde 2026-12-12 toda linha tem `pessoa_id` (**submete**), inclusive a de origem `painel`.

### 2.2 `cand_funcionario`

Cargos fixos; não há tabela de vagas.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| *(colunas comuns)* | | | |
| `status` | text | `em_analise` \| `entrevista` \| `aprovada` \| `rejeitada` \| `encerrada_titular` | Etapa |
| `pessoa_id` | uuid | NN, FK → `pessoa` | Quem se candidatou (**submete**); nome, CPF, nascimento e contatos ficam lá |
| `cargo` | text | NN, `limpeza` \| `cuidador` \| `enfermagem` \| `cozinha` | Vaga pretendida |
| `curriculo_arquivo_id` | uuid | FK → `arquivo`, UNIQUE | Currículo enviado como arquivo |
| `curriculo_texto` | text | | Currículo digitado |
| `efetivado_em` | timestamptz | | Aprovação; início do prazo do currículo do aprovado |
| `curriculo_anonimizado_em` | timestamptz | | Só o currículo anonimizado |

CHECK: currículo em arquivo **ou** texto (FR-017), exceto depois de anonimizado.

### 2.3 `solicitacao_externa`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| *(colunas comuns)* | | | |
| `status` | text | `em_analise` \| `aguardando_contato` \| `confirmada` \| `rejeitada` \| `encerrada_titular` | Etapa |
| `tipo` | text | NN, `evento` \| `campanha` | O que se pede |
| `nome_contato` | text | NN | Pessoa ou organização |
| `email`, `telefone` | text | | Contato |
| `nome_iniciativa` | text | NN | Nome do evento ou da campanha |
| `objetivo` | text | NN | Objetivo |
| `data_pretendida` | date | | Evento |
| `periodo_inicio`, `periodo_fim` | date | | Campanha |
| `recursos_esperados` | text | | O que pede à instituição (espaço, equipe, horário) |
| `itens_arrecadar` | text[] | só campanha | Itens que a campanha vai arrecadar; viram `recurso` na confirmação (migração 009) |

---

## 3. LGPD

### 3.1 `aviso_privacidade`

Nova versão = nova linha; versão publicada nunca é editada. Vigente = a mais recente.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `versao` | text | PK | Ex.: `2026-10-v1` |
| `texto` | text | NN | Texto do aviso |
| `publicado_por`, `publicado_em` | text, timestamptz | NN | Publicação |

### 3.2 `consentimento`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `cand_voluntario_id` | uuid | FK → `cand_voluntario`, UQ | Dono, se for voluntário |
| `cand_funcionario_id` | uuid | FK → `cand_funcionario`, UQ | Dono, se for candidatura |
| `solicitacao_externa_id` | uuid | FK → `solicitacao_externa`, UQ | Dono, se for solicitação |
| `pessoa_id` | uuid | FK → `pessoa` | Dono, se for doador associado |
| `aviso_versao` | text | NN, FK → `aviso_privacidade` | Versão aceita |
| `finalidade` | text | NN | Finalidade do tratamento |
| `aceito_em` | timestamptz | NN | Data e hora do aceite |
| `revogado_em`, `revogado_por` | timestamptz, text | | Revogação (FR-057) |

CHECK: exatamente uma das quatro FKs preenchida (Restrição 4 do DER).
UQ `(pessoa_id, aviso_versao)`: o doador tem um consentimento por versão aceita.

### 3.3 `anonimizacao`

Registro de cada anonimização (migração 007): o que foi anonimizado, por qual conta, quando,
e quais campos ficaram retidos por obrigação legal. Não guarda nenhum dado pessoal, só o
**nome** dos campos retidos. **Somente inclusão**: o gatilho `anonimizacao_somente_inclusao`
recusa `UPDATE` e `DELETE`, como na auditoria.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `entidade_tipo` | text | NN, `pessoa` \| `cand_voluntario` \| `cand_funcionario` \| `curriculo` \| `solicitacao_externa` | O que foi anonimizado |
| `entidade_id` | uuid | NN | Registro anonimizado (sem FK: a tabela é dada por `entidade_tipo`) |
| `origem_id` | uuid | FK → `anonimizacao` | Anonimização principal que originou esta (a da pessoa alcança os cadastros dela) |
| `campos_retidos` | text[] | NN, padrão `{}` | Nomes dos campos guardados por obrigação legal (nome, CPF, data de nascimento) |
| `justificativa` | text | | Obrigatória quando algum campo é retido |
| `executado_por`, `executado_em` | text, timestamptz | NN | Autoria |

CHECK: `cardinality(campos_retidos) = 0 OR justificativa IS NOT NULL`.
Índice: `anonimizacao_entidade (entidade_tipo, entidade_id)`.

Nos bancos `main` e `dev`, a regra de `entidade_tipo` também aceita os nomes antigos
`cadastro_voluntario` e `candidatura`, porque as linhas gravadas antes da renomeação de
2026-10-28 não podem ser alteradas (ver `CLAUDE.md`). Num banco criado do zero, só os nomes novos.

---

## 4. Doação

### 4.1 `chave_pix_institucional`

A chave nunca fica no código; é cadastrada pela equipe no Painel.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `chave` | text | NN | Chave Pix (o CNPJ do Recanto) |
| `tipo_chave` | text | NN, `cnpj` \| `cpf` \| `email` \| `telefone` \| `aleatoria` | Tipo |
| `nome_recebedor` | text | NN | Nome no BR Code |
| `cidade` | text | NN | Cidade no BR Code |
| `ativa` | boolean | NN, padrão `true` | Chave em uso |
| `criado_por`, `criado_em` | text, timestamptz | NN | Criação |
| `atualizado_por`, `atualizado_em` | text, timestamptz | NN | Última alteração |

Índice único parcial `chave_pix_uma_ativa`: no máximo uma chave ativa.

### 4.2 `doacao`

Declaração de um Pix pago fora do sistema. Sem protocolo e sem anexo. **Não é
editável**: declaração errada é marcada como não localizada.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `tipo` | text | NN, `espontanea` \| `associativa` | Tipo de doação |
| `valor` | numeric(12,2) | NN, ≥ 1,00 | Valor do QR code |
| `declarada_em` | timestamptz | NN | Hora do servidor no clique em "Já fiz o Pix" |
| `pessoa_id` | uuid | FK → `pessoa` | Doador (só na associativa) |
| `status` | text | NN, `pendente` \| `confirmada` \| `nao_localizada`, padrão `pendente` | Conferência |
| `motivo_nao_localizada` | text | | Opcional |
| `conferido_por`, `conferido_em` | text, timestamptz | | Funcionário que conferiu o extrato |
| `criado_por` | text | NN | Autor da declaração |

CHECK: `tipo = 'espontanea'` se e somente se `pessoa_id` é nulo (Restrição 3 do DER).
Só a conferência humana leva a `confirmada` (Princípio VII).

---

## 5. Conteúdo

### 5.1 `item_necessario`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `nome` | text | NN | Item |
| `quantidade` | numeric(10,2) | NN, ≥ 0 | Quantidade necessária |
| `unidade` | text | NN | Ex.: pacotes, latas |
| `prioridade` | text | NN, `alta` \| `media` \| `baixa` | Ordem no Portal |
| `status` | text | NN, `ativo` \| `suprido` | Baixa do item (FR-027) |
| `quantidade_atualizada_em` | timestamptz | NN | Base do alerta de 30 dias (FR-028) |
| `criado_por`, `criado_em` | text, timestamptz | NN | Criação |
| `atualizado_por`, `atualizado_em` | text, timestamptz | | Última edição |
| `baixa_por`, `baixa_em` | text, timestamptz | | Baixa |

### 5.2 `evento`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `nome`, `objetivo` | text | NN | Divulgação (`objetivo` era `descricao` até a migração 009) |
| `recursos_necessarios` | text | | Recursos em texto livre |
| `data` | date | NN | Data do evento |
| `solicitacao_origem_id` | uuid | FK → `solicitacao_externa`, UNIQUE | Se veio de solicitação externa (vínculo só deste lado, migração 008) |
| `status` | text | NN, `ativo` \| `encerrado` | Encerrado à mão ou pelo cron diário |
| `criado_por`, `criado_em` | text, timestamptz | NN | Criação |
| `atualizado_por`, `atualizado_em` | text, timestamptz | | Última edição |
| `encerrado_por`, `encerrado_em` | text, timestamptz | | Conta ou `sistema` |

### 5.3 `campanha`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `nome`, `objetivo` | text | NN | Divulgação (`objetivo` era `descricao` até a migração 009) |
| `periodo_inicio`, `periodo_fim` | date | NN, fim ≥ início | Período |
| `meta_valor` | numeric(12,2) | > 0 | Meta opcional |
| `arrecadado_valor` | numeric(12,2) | ≥ 0; só com meta | Informado à mão pela equipe |
| `arrecadado_por`, `arrecadado_em` | text, timestamptz | | Quem informou o arrecadado |
| `solicitacao_origem_id` | uuid | FK → `solicitacao_externa`, UNIQUE | Se veio de solicitação externa (vínculo só deste lado, migração 008) |
| `status` | text | NN, `ativo` \| `encerrado` | Situação |
| `criado_por`, `criado_em` | text, timestamptz | NN | Criação |
| `atualizado_por`, `atualizado_em` | text, timestamptz | | Última edição |
| `encerrado_por`, `encerrado_em` | text, timestamptz | | Conta ou `sistema` |

### 5.4 `recurso`

O que cada campanha arrecada (relação Arrecada do DER). Tirar um recurso é desativar.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `campanha_id` | uuid | NN, FK → `campanha` | Campanha |
| `tipo` | text | NN, `dinheiro` \| `item` | Tipo de recurso |
| `descricao` | text | NN | Descrição |
| `quantidade_arrecadada` | numeric(12,2) | ≥ 0 | Quanto foi arrecadado, informado pela equipe (migração 009) |
| `unidade` | text | só item; obrigatória com quantidade | kg, pacotes…; dinheiro é sempre R$ |
| `arrecadado_por`, `arrecadado_em` | text, timestamptz | | Quem informou a quantidade |
| `ativo` | boolean | NN, padrão `true` | Recurso em uso |
| `criado_por`, `criado_em` | text, timestamptz | NN | Criação |
| `desativado_por`, `desativado_em` | text, timestamptz | | Desativação |

### 5.5 `noticia`

"Excluir" é despublicar.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `titulo`, `corpo` | text | NN | Conteúdo |
| `imagem_arquivo_id` | uuid | FK → `arquivo`, UNIQUE | Imagem opcional |
| `imagem_alt` | text | obrigatório se houver imagem | Texto alternativo (Princípio II) |
| `status` | text | NN, `publicada` \| `despublicada` | Visibilidade no Portal |
| `criado_por`, `criado_em` | text, timestamptz | NN | Criação |
| `atualizado_por`, `atualizado_em` | text, timestamptz | | Última edição |
| `status_alterado_por`, `status_alterado_em` | text, timestamptz | | Última publicação ou despublicação |

### 5.6 `conteudo_institucional`

Linha única (`id = 1`); versões anteriores ficam em `historico_alteracao`.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | integer | PK, sempre 1 | Linha única |
| `historia`, `missao`, `equipe` | text | NN | Seções da página |
| `acolhimento`, `bazar` | text | NN | Seções adicionadas na migração 006 |
| `atualizado_por`, `atualizado_em` | text, timestamptz | NN | Última edição |

### 5.7 `conteudo_institucional_imagem`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `arquivo_id` | uuid | NN, FK → `arquivo`, UNIQUE | Imagem |
| `texto_alternativo` | text | NN, não vazio | Descrição para leitor de tela |
| `ordem` | integer | NN, padrão 0 | Posição na página |
| `ativo` | boolean | NN, padrão `true` | Tirar da página = desativar |
| `criado_por`, `criado_em` | text, timestamptz | NN | Criação |
| `desativado_por`, `desativado_em` | text, timestamptz | | Desativação |

---

## 6. Operação

### 6.1 `arquivo`

Ponteiro para objeto no Vercel Blob (a Vercel não tem disco persistente).

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `blob_url` | text | NN | URL no Blob (nunca exposta se privada) |
| `blob_pathname` | text | NN | Caminho do objeto no Blob |
| `acesso` | text | NN, `privado` \| `publico` | Currículo é privado |
| `categoria` | text | NN, `curriculo` \| `imagem_noticia` \| `imagem_institucional` | Uso |
| `nome_original`, `mime_type` | text | NN | Metadados |
| `tamanho_bytes` | integer | NN | Tamanho |
| `enviado_por`, `enviado_em` | text, timestamptz | NN | Envio |
| `removido_em` | timestamptz | | Objeto removido do Blob na anonimização |

### 6.2 `registro_auditoria`

**Somente inclusão**: `UPDATE`, `DELETE` e `TRUNCATE` revogados e um gatilho
(`registro_auditoria_somente_inclusao`) que recusa alterações.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | bigserial | PK | Sequencial |
| `autor_tipo` | text | NN, `conta_institucional` \| `doador` \| `sistema` \| `anonimo` | Tipo de autor |
| `autor_id` | uuid | | Conta ou pessoa |
| `acao` | text | NN | Ex.: `doacao.confirmar`, `acesso.negado` |
| `entidade_tipo`, `entidade_id` | text, uuid | | Registro afetado |
| `detalhe` | jsonb | NN | Contexto, nunca com dado pessoal |
| `ocorrido_em` | timestamptz | NN | Momento da ação |

No DER, os relacionamentos **executa** e **efetua** ligam esta tabela a `pessoa` (autor doador) e a
`conta_institucional` (autor do Painel), (0,1) — (0,N), sem FK: `autor_id` aponta para uma ou
outra conforme `autor_tipo`, e fica vazio para `sistema` e `anonimo` (Restrição 6). O código
garante o vínculo: o id vem da sessão validada (`exigirAdmin`, `exigirDoador`), e a tela de
auditoria faz `LEFT JOIN conta_institucional ... ON a.autor_tipo = 'conta_institucional'`.

### 6.3 `historico_alteracao`

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `entidade_tipo`, `entidade_id` | text, uuid | NN | Registro editado |
| `estado_anterior` | jsonb | NN | Valores antes da edição |
| `alterado_por`, `alterado_em` | text, timestamptz | NN | Autoria |
| `anonimizado_em` | timestamptz | | Anonimizado junto com o registro |

### 6.4 `falha_email`

E-mails que falharam nas duas tentativas; a falha nunca desfaz o registro (FR-049a).

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `id` | uuid | PK | Identificador |
| `destinatario` | text | NN | E-mail de destino |
| `motivo` | text | NN, `confirmacao` \| `triagem` \| `definir_senha` \| `redefinir_senha` | Tipo de mensagem |
| `modelo` | text | NN | Modelo de e-mail usado |
| `entidade_tipo`, `entidade_id` | text, uuid | | Submissão relacionada |
| `erro` | text | NN | Mensagem técnica |
| `falhou_em` | timestamptz | NN | Momento da falha |
| `tratada_por`, `tratada_em` | text, timestamptz | | Reenvio ou tratamento manual |
| `anonimizado_em` | timestamptz | | Anonimização |

### 6.5 `configuracao`

Valores editáveis pela equipe, nunca constantes no código.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `chave` | text | PK | Nome do parâmetro |
| `valor` | text | NN | Valor |
| `atualizado_por`, `atualizado_em` | text, timestamptz | NN | Última alteração |

Linhas iniciais: `item_sem_atualizacao_dias` = 30, `retencao_meses` = 6 e
`contato_instituicao` (inserida pelo `db/seed.js`).

### 6.6 `limite_tentativa`

Contador técnico contra tentativas repetidas (login, consulta de protocolo). Não tem
dado pessoal (a chave é um hash) e é a **única tabela com limpeza física**, feita pelo
cron diário.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `chave` | text | PK (com `janela_inicio`) | SHA-256 de escopo + IP/e-mail |
| `janela_inicio` | timestamptz | PK | Início da janela de contagem |
| `contagem` | integer | NN, padrão 0 | Tentativas na janela |

### 6.7 `schema_migrations`

Tabela de controle da ferramenta de migração. O `db/migrate.js` a cria antes de aplicar a
primeira migração e registra nela cada arquivo de `db/migrations/` aplicado, para que o
`npm run migrate` rode só os que faltam. O `db/criar-banco.sql` também a cria e registra as
migrações 001 a 010. **O sistema nunca a usa**: nenhuma rota lê ou grava nela. Por isso não
está no DER nem nos diagramas de classes; aparece só no Bachman e na lista de tabelas, que
mostram o banco inteiro. Não tem relacionamento com nenhuma outra tabela.

| Coluna | Tipo | Restrições | Descrição |
|---|---|---|---|
| `nome` | text | PK | Nome do arquivo da migração (ex.: `010_arquivo_vinculo_unico.sql`) |
| `aplicada_em` | timestamptz | NN, padrão `now()` | Quando foi aplicada naquele banco |

---

## 7. Índices

Além das chaves primárias e das colunas `UNIQUE` já indicadas nas tabelas. Os **únicos
parciais** valem só para as linhas que atendem ao `WHERE` e implementam regras de negócio; os
demais existem para desempenho (filas do Painel, listagens do Portal, histórico).

| Índice | Tabela (colunas) | Tipo | Para quê |
|---|---|---|---|
| `pessoa_cpf_unico` | `pessoa (cpf)` | único parcial: `WHERE anonimizado_em IS NULL` | Uma pessoa por CPF (FR-048) |
| `pessoa_email_unico` | `pessoa (lower(email))` | único parcial: `WHERE anonimizado_em IS NULL` | E-mail sem repetição, sem diferenciar maiúsculas |
| `papel_exclusivo_ativo` | `papel (pessoa_id)` | único parcial: `WHERE tipo IN ('funcionario','voluntario') AND status = 'ativo'` | Restrição 2 do DER |
| `chave_pix_uma_ativa` | `chave_pix_institucional ((true))` | único parcial: `WHERE ativa` | No máximo uma chave ativa |
| `papel_pessoa` | `papel (pessoa_id)` | comum | Papéis de uma pessoa |
| `token_senha_pessoa` | `token_senha (pessoa_id, finalidade)` | comum | Invalidar links anteriores |
| `cand_voluntario_fila` | `cand_voluntario (status, criado_em)` | comum | Fila de triagem |
| `cand_voluntario_pessoa` | `cand_voluntario (pessoa_id)` | comum | Candidaturas da pessoa |
| `cand_funcionario_fila` | `cand_funcionario (status, criado_em)` | comum | Fila de triagem |
| `cand_funcionario_pessoa` | `cand_funcionario (pessoa_id)` | comum | Candidaturas da pessoa |
| `solicitacao_externa_fila` | `solicitacao_externa (status, criado_em)` | comum | Fila de triagem |
| `doacao_conferencia` | `doacao (status, declarada_em)` | comum | Fila de conferência |
| `doacao_pessoa` | `doacao (pessoa_id)` | parcial: `WHERE pessoa_id IS NOT NULL` | Histórico do doador |
| `item_necessario_portal` | `item_necessario (status, prioridade, quantidade_atualizada_em)` | comum | Lista do Portal e alerta de 30 dias |
| `evento_portal` | `evento (status, data)` | comum | Lista do Portal |
| `campanha_portal` | `campanha (status, periodo_fim)` | comum | Lista do Portal |
| `recurso_campanha` | `recurso (campanha_id)` | parcial: `WHERE ativo` | Recursos ativos da campanha |
| `noticia_portal` | `noticia (status, criado_em DESC)` | comum | Lista do Portal |
| `anonimizacao_entidade` | `anonimizacao (entidade_tipo, entidade_id)` | comum | Anonimizações de um registro |
| `registro_auditoria_recentes` | `registro_auditoria (ocorrido_em DESC)` | comum | Auditoria, da mais recente |
| `historico_alteracao_entidade` | `historico_alteracao (entidade_tipo, entidade_id, alterado_em DESC)` | comum | Versões anteriores de um registro |
| `falha_email_pendentes` | `falha_email (falhou_em DESC)` | parcial: `WHERE tratada_em IS NULL` | E-mails a tratar |

O diagrama de Bachman (`docs/Sagedb_bachman2.png`, feito no dbdiagram.io) não desenha
índices nem `CHECK`; essas regras estão nas migrações e neste arquivo.
