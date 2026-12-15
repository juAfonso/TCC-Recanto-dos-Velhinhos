CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE pessoa (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cpf               text NOT NULL,
  nome              text NOT NULL,
  email             text,
  telefone          text,
  data_nascimento   date,
  rg                text,
  escolaridade      text,
  profissao         text,
  endereco          text,
  bairro            text,
  cep               text,
  cidade            text,
  uf                text,
  ativo             boolean NOT NULL DEFAULT true,
  senha_hash        text,
  senha_definida_em timestamptz,
  anonimizado_em    timestamptz
);

CREATE UNIQUE INDEX pessoa_cpf_unico   ON pessoa (cpf)          WHERE anonimizado_em IS NULL;

CREATE UNIQUE INDEX pessoa_email_unico ON pessoa (lower(email)) WHERE anonimizado_em IS NULL;

CREATE TABLE papel (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pessoa_id    uuid NOT NULL REFERENCES pessoa (id),
  tipo         text NOT NULL CHECK (tipo IN ('funcionario', 'voluntario', 'doador_associado')),
  status       text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'inativo', 'encerrado')),
  origem_id    uuid,
  inicio_em    timestamptz NOT NULL DEFAULT now(),
  fim_em       timestamptz
);

CREATE INDEX papel_pessoa ON papel (pessoa_id);

CREATE UNIQUE INDEX papel_exclusivo_ativo ON papel (pessoa_id)
  WHERE tipo IN ('funcionario', 'voluntario') AND status = 'ativo';

CREATE TABLE conta_institucional (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identificador  text NOT NULL UNIQUE,
  senha_hash     text NOT NULL,
  ativo          boolean NOT NULL DEFAULT true
);

CREATE TABLE token_senha (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pessoa_id     uuid NOT NULL REFERENCES pessoa (id),
  finalidade    text NOT NULL CHECK (finalidade IN ('definir', 'redefinir')),
  token_hash    text NOT NULL UNIQUE,
  expira_em     timestamptz NOT NULL,
  usado_em      timestamptz,
  invalidado_em timestamptz
);

CREATE INDEX token_senha_pessoa ON token_senha (pessoa_id, finalidade);

CREATE TABLE registro_auditoria (
  id            bigserial PRIMARY KEY,
  autor_tipo    text NOT NULL CHECK (autor_tipo IN ('conta_institucional', 'doador', 'sistema', 'anonimo')),
  autor_id      uuid,
  acao          text NOT NULL,
  entidade_tipo text,
  entidade_id   uuid,
  detalhe       jsonb NOT NULL DEFAULT '{}'::jsonb,
  ocorrido_em   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX registro_auditoria_recentes ON registro_auditoria (ocorrido_em DESC);

CREATE INDEX registro_auditoria_entidade ON registro_auditoria (entidade_tipo, entidade_id, ocorrido_em);

REVOKE UPDATE, DELETE, TRUNCATE ON registro_auditoria FROM CURRENT_USER;

CREATE FUNCTION impedir_alteracao_auditoria() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'registro_auditoria é somente inclusão (Princípio III)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER registro_auditoria_somente_inclusao
  BEFORE UPDATE OR DELETE ON registro_auditoria
  FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_auditoria();

CREATE TABLE historico_alteracao (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entidade_tipo   text NOT NULL,
  entidade_id     uuid NOT NULL,
  estado_anterior jsonb NOT NULL,
  alterado_por    text NOT NULL,
  alterado_em     timestamptz NOT NULL DEFAULT now(),
  anonimizado_em  timestamptz
);

CREATE INDEX historico_alteracao_entidade ON historico_alteracao (entidade_tipo, entidade_id, alterado_em DESC);

CREATE TABLE falha_email (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  destinatario   text NOT NULL,
  motivo         text NOT NULL CHECK (motivo IN ('confirmacao', 'triagem', 'definir_senha', 'redefinir_senha')),
  modelo         text NOT NULL,
  entidade_tipo  text,
  entidade_id    uuid,
  erro           text NOT NULL,
  falhou_em      timestamptz NOT NULL DEFAULT now(),
  tratada_por    text,
  tratada_em     timestamptz,
  anonimizado_em timestamptz
);

CREATE INDEX falha_email_pendentes ON falha_email (falhou_em DESC) WHERE tratada_em IS NULL;

CREATE TABLE configuracao (
  chave          text PRIMARY KEY,
  valor          text NOT NULL
);

INSERT INTO configuracao (chave, valor) VALUES
  ('item_sem_atualizacao_dias', '30'),
  ('retencao_meses',            '6');

CREATE TABLE limite_tentativa (
  chave         text NOT NULL,
  janela_inicio timestamptz NOT NULL,
  contagem      integer NOT NULL DEFAULT 0,
  PRIMARY KEY (chave, janela_inicio)
);

CREATE TABLE arquivo (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blob_url      text NOT NULL,
  blob_pathname text NOT NULL,
  acesso        text NOT NULL CHECK (acesso IN ('privado', 'publico')),
  categoria     text NOT NULL CHECK (categoria IN ('curriculo', 'imagem_noticia', 'imagem_institucional')),
  nome_original text NOT NULL,
  mime_type     text NOT NULL,
  tamanho_bytes integer NOT NULL,
  enviado_por   text NOT NULL,
  enviado_em    timestamptz NOT NULL DEFAULT now(),
  removido_em   timestamptz
);

CREATE TABLE aviso_privacidade (
  versao        text PRIMARY KEY,
  texto         text NOT NULL,
  publicado_por text NOT NULL,
  publicado_em  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cand_voluntario (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo                text NOT NULL UNIQUE,
  pessoa_id                uuid NOT NULL REFERENCES pessoa (id),
  origem                   text NOT NULL DEFAULT 'portal' CHECK (origem IN ('portal', 'painel')),
  tipo_servico             text,
  objetivos                text,
  condicoes                text,
  menor_de_idade           boolean NOT NULL,
  autorizacao_status       text NOT NULL CHECK (autorizacao_status IN ('nao_se_aplica', 'pendente', 'recebida')),
  autorizacao_recebida_por text,
  autorizacao_recebida_em  timestamptz,
  status                   text NOT NULL DEFAULT 'pendente'
                             CHECK (status IN ('pendente', 'entrevista', 'aprovado', 'rejeitado', 'encerrado_titular')),
  motivo_rejeicao          text,
  triado_por               text,
  triado_em                timestamptz,
  concluido_em             timestamptz,
  anonimizado_em           timestamptz,
  enviado_em               timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'aprovado' OR autorizacao_status <> 'pendente')
);

CREATE INDEX cand_voluntario_fila ON cand_voluntario (status, enviado_em);

CREATE INDEX cand_voluntario_pessoa ON cand_voluntario (pessoa_id);

CREATE TABLE cand_funcionario (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo                text NOT NULL UNIQUE,
  pessoa_id                uuid NOT NULL REFERENCES pessoa (id),
  cargo                    text NOT NULL CHECK (cargo IN ('limpeza', 'cuidador', 'enfermagem', 'cozinha')),
  curriculo_arquivo_id     uuid REFERENCES arquivo (id)
                             CONSTRAINT cand_funcionario_curriculo_arquivo_unico UNIQUE,
  curriculo_texto          text,
  status                   text NOT NULL DEFAULT 'em_analise'
                             CHECK (status IN ('em_analise', 'entrevista', 'aprovada', 'rejeitada', 'encerrada_titular')),
  motivo_rejeicao          text,
  triado_por               text,
  triado_em                timestamptz,
  concluido_em             timestamptz,
  efetivado_em             timestamptz,
  curriculo_anonimizado_em timestamptz,
  anonimizado_em           timestamptz,
  enviado_em               timestamptz NOT NULL DEFAULT now(),
  CHECK (curriculo_arquivo_id IS NOT NULL OR curriculo_texto IS NOT NULL
         OR anonimizado_em IS NOT NULL OR curriculo_anonimizado_em IS NOT NULL)
);

CREATE INDEX cand_funcionario_fila ON cand_funcionario (status, enviado_em);

CREATE INDEX cand_funcionario_pessoa ON cand_funcionario (pessoa_id);

CREATE TABLE solicitacao_externa (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo          text NOT NULL UNIQUE,
  tipo               text NOT NULL CHECK (tipo IN ('evento', 'campanha')),
  nome_contato       text NOT NULL,
  email              text,
  telefone           text,
  nome_iniciativa    text NOT NULL,
  objetivo           text NOT NULL,
  data_pretendida    date,
  periodo_inicio     date,
  periodo_fim        date,
  recursos_esperados text,
  itens_arrecadar    text[],
  status             text NOT NULL DEFAULT 'em_analise'
                       CHECK (status IN ('em_analise', 'aguardando_contato', 'confirmada', 'rejeitada', 'encerrada_titular')),
  motivo_rejeicao    text,
  triado_por         text,
  triado_em          timestamptz,
  concluido_em       timestamptz,
  anonimizado_em     timestamptz,
  enviado_em         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT solicitacao_itens_so_campanha CHECK (tipo = 'campanha' OR itens_arrecadar IS NULL)
);

CREATE INDEX solicitacao_externa_fila ON solicitacao_externa (status, enviado_em);

CREATE TABLE consentimento (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cand_voluntario_id     uuid UNIQUE REFERENCES cand_voluntario (id),
  cand_funcionario_id    uuid UNIQUE REFERENCES cand_funcionario (id),
  solicitacao_externa_id uuid UNIQUE REFERENCES solicitacao_externa (id),
  pessoa_id              uuid REFERENCES pessoa (id),
  aviso_versao           text NOT NULL REFERENCES aviso_privacidade (versao),
  finalidade             text NOT NULL,
  aceito_em              timestamptz NOT NULL DEFAULT now(),
  revogado_em            timestamptz,
  revogado_por           text,
  CHECK (num_nonnulls(cand_voluntario_id, cand_funcionario_id, solicitacao_externa_id, pessoa_id) = 1),
  UNIQUE (pessoa_id, aviso_versao)
);

CREATE TABLE anonimizacao (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entidade_tipo  text NOT NULL CHECK (entidade_tipo IN ('pessoa', 'cand_voluntario', 'cand_funcionario', 'curriculo', 'solicitacao_externa')),
  entidade_id    uuid NOT NULL,
  origem_id      uuid REFERENCES anonimizacao (id),
  campos_retidos text[] NOT NULL DEFAULT '{}',
  justificativa  text,
  executado_por  text NOT NULL,
  executado_em   timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(campos_retidos) = 0 OR justificativa IS NOT NULL)
);

CREATE INDEX anonimizacao_entidade ON anonimizacao (entidade_tipo, entidade_id);

CREATE FUNCTION impedir_alteracao_anonimizacao() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'anonimizacao é somente inclusão (Princípio III)';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER anonimizacao_somente_inclusao
  BEFORE UPDATE OR DELETE ON anonimizacao
  FOR EACH ROW EXECUTE FUNCTION impedir_alteracao_anonimizacao();

CREATE TABLE chave_pix_institucional (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave          text NOT NULL,
  tipo_chave     text NOT NULL CHECK (tipo_chave IN ('cnpj', 'cpf', 'email', 'telefone', 'aleatoria')),
  nome_recebedor text NOT NULL,
  cidade         text NOT NULL,
  ativa          boolean NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX chave_pix_uma_ativa ON chave_pix_institucional ((true)) WHERE ativa;

CREATE TABLE doacao (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo                  text NOT NULL CHECK (tipo IN ('espontanea', 'associativa')),
  valor                 numeric(12, 2) NOT NULL CHECK (valor >= 1),
  declarada_em          timestamptz NOT NULL DEFAULT now(),
  pessoa_id             uuid REFERENCES pessoa (id),
  status                text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'confirmada', 'nao_localizada')),
  motivo_nao_localizada text,
  conferido_por         text,
  conferido_em          timestamptz,
  CHECK ((tipo = 'espontanea') = (pessoa_id IS NULL))
);

CREATE INDEX doacao_conferencia ON doacao (status, declarada_em);

CREATE INDEX doacao_pessoa ON doacao (pessoa_id) WHERE pessoa_id IS NOT NULL;

CREATE TABLE item_necessario (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome                     text NOT NULL,
  quantidade               numeric(10, 2) NOT NULL CHECK (quantidade >= 0),
  unidade                  text NOT NULL,
  prioridade               text NOT NULL CHECK (prioridade IN ('alta', 'media', 'baixa')),
  status                   text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'suprido')),
  quantidade_atualizada_em timestamptz NOT NULL DEFAULT now(),
  baixa_por                text,
  baixa_em                 timestamptz
);

CREATE INDEX item_necessario_portal ON item_necessario (status, prioridade, quantidade_atualizada_em);

CREATE TABLE evento (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome                  text NOT NULL,
  objetivo              text CONSTRAINT evento_descricao_not_null NOT NULL,
  recursos_necessarios  text,
  data                  date NOT NULL,
  solicitacao_origem_id uuid REFERENCES solicitacao_externa (id)
                          CONSTRAINT evento_solicitacao_origem_unica UNIQUE,
  status                text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'encerrado')),
  encerrado_por         text,
  encerrado_em          timestamptz
);

CREATE INDEX evento_portal ON evento (status, data);

CREATE TABLE campanha (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome                   text NOT NULL,
  objetivo               text CONSTRAINT campanha_descricao_not_null NOT NULL,
  periodo_inicio         date NOT NULL,
  periodo_fim            date NOT NULL,
  meta_valor             numeric(12, 2) CHECK (meta_valor > 0),
  arrecadado_valor       numeric(12, 2) CHECK (arrecadado_valor >= 0),
  arrecadado_por         text,
  arrecadado_em          timestamptz,
  solicitacao_origem_id  uuid REFERENCES solicitacao_externa (id)
                           CONSTRAINT campanha_solicitacao_origem_unica UNIQUE,
  status                 text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'encerrado')),
  encerrado_por          text,
  encerrado_em           timestamptz,
  CHECK (periodo_fim >= periodo_inicio),
  CHECK (arrecadado_valor IS NULL OR meta_valor IS NOT NULL)
);

CREATE INDEX campanha_portal ON campanha (status, periodo_fim);

CREATE TABLE recurso (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campanha_id           uuid NOT NULL REFERENCES campanha (id),
  tipo                  text NOT NULL CHECK (tipo IN ('dinheiro', 'item')),
  descricao             text NOT NULL,
  quantidade_arrecadada numeric(12, 2) CHECK (quantidade_arrecadada >= 0),
  unidade               text,
  arrecadado_por        text,
  arrecadado_em         timestamptz,
  ativo                 boolean NOT NULL DEFAULT true,
  desativado_por        text,
  desativado_em         timestamptz,
  CONSTRAINT recurso_unidade_do_tipo CHECK (
    (tipo = 'dinheiro' AND unidade IS NULL)
    OR (tipo = 'item' AND (quantidade_arrecadada IS NULL OR unidade IS NOT NULL))
  )
);

CREATE INDEX recurso_campanha ON recurso (campanha_id) WHERE ativo;

CREATE TABLE noticia (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo              text NOT NULL,
  corpo               text NOT NULL,
  imagem_arquivo_id   uuid REFERENCES arquivo (id)
                        CONSTRAINT noticia_imagem_arquivo_unico UNIQUE,
  imagem_alt          text,
  status              text NOT NULL DEFAULT 'publicada' CHECK (status IN ('publicada', 'despublicada')),
  publicado_em        timestamptz NOT NULL DEFAULT now(),
  status_alterado_por text,
  status_alterado_em  timestamptz,
  CHECK (imagem_arquivo_id IS NULL OR length(trim(imagem_alt)) > 0)
);

CREATE INDEX noticia_portal ON noticia (status, publicado_em DESC);

CREATE TABLE conteudo_institucional (
  id             integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  historia       text NOT NULL DEFAULT '',
  missao         text NOT NULL DEFAULT '',
  equipe         text NOT NULL DEFAULT '',
  acolhimento    text NOT NULL DEFAULT '',
  bazar          text NOT NULL DEFAULT ''
);

INSERT INTO conteudo_institucional (id) VALUES (1);

CREATE TABLE conteudo_institucional_imagem (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arquivo_id        uuid NOT NULL REFERENCES arquivo (id)
                      CONSTRAINT conteudo_institucional_imagem_arquivo_unico UNIQUE,
  texto_alternativo text NOT NULL CHECK (length(trim(texto_alternativo)) > 0),
  ordem             integer NOT NULL DEFAULT 0,
  ativo             boolean NOT NULL DEFAULT true,
  desativado_por    text,
  desativado_em     timestamptz
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  nome        text PRIMARY KEY,
  aplicada_em timestamptz NOT NULL DEFAULT now()
);

INSERT INTO schema_migrations (nome) VALUES
  ('001_pessoas_acesso.sql'),
  ('002_operacao.sql'),
  ('003_submissoes_lgpd.sql'),
  ('004_doacao.sql'),
  ('005_conteudo.sql'),
  ('006_institucional_acolhimento_bazar.sql'),
  ('007_anonimizacao.sql'),
  ('008_solicitacao_vinculo_unico.sql'),
  ('009_campanha_objetivo_arrecadacao.sql'),
  ('010_arquivo_vinculo_unico.sql'),
  ('011_candidatura_pessoa.sql'),
  ('012_log_na_auditoria.sql');
