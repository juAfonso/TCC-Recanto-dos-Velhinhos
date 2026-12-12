-- 011 — Toda candidatura gera (ou reaproveita) uma pessoa; os dados pessoais ficam só em
-- `pessoa` (crítica do orientador, decisão de 2026-12-12).
--
-- Antes, nome, CPF, data de nascimento, telefone e e-mail eram gravados em `cand_voluntario` e
-- `cand_funcionario`, e a `pessoa` só nascia na aprovação ("efetiva"). Quem se candidatava duas
-- vezes tinha os dados gravados duas vezes, e as cópias podiam divergir. Agora:
--   * `pessoa` guarda também RG, escolaridade, profissão e endereço (opcionais: o doador
--     associado e o funcionário cadastrado no Painel não os informam);
--   * `cand_voluntario.pessoa_id` e `cand_funcionario.pessoa_id` passam a ser obrigatórios
--     ("submete": pessoa 1 — 0..N candidaturas); a candidatura guarda só o que é dela;
--   * a efetivação continua registrada pelo `papel` (origem_id) e pelo status da candidatura.
--
-- Conversão das linhas existentes, nesta ordem:
--   1. candidatura sem vínculo, com o CPF de uma pessoa não anonimizada → ligada a ela;
--   2. as demais não anonimizadas → uma pessoa nova por CPF, com os dados da candidatura mais
--      recente; e-mail que já pertence a outra pessoa não é copiado (índice pessoa_email_unico);
--   3. anonimizadas sem vínculo → uma pessoa já anonimizada para cada uma, com o que a
--      candidatura reteve (nome, CPF e data de nascimento podem ter sido retidos por lei);
--   4. a pessoa recebe RG, escolaridade, profissão e endereço do cadastro de voluntário mais
--      recente, só onde estiverem vazios.

ALTER TABLE pessoa
  ADD COLUMN rg           text,
  ADD COLUMN escolaridade text,
  ADD COLUMN profissao    text,
  ADD COLUMN endereco     text,
  ADD COLUMN bairro       text,
  ADD COLUMN cep          text,
  ADD COLUMN cidade       text,
  ADD COLUMN uf           text;

-- 1. Pelo CPF.
UPDATE cand_voluntario c SET pessoa_id = p.id
  FROM pessoa p
 WHERE c.pessoa_id IS NULL AND c.anonimizado_em IS NULL AND p.anonimizado_em IS NULL AND p.cpf = c.cpf;
UPDATE cand_funcionario c SET pessoa_id = p.id
  FROM pessoa p
 WHERE c.pessoa_id IS NULL AND c.anonimizado_em IS NULL AND p.anonimizado_em IS NULL AND p.cpf = c.cpf;

-- 2 e 3. Pessoas novas.
DO $$
DECLARE
  r    record;
  nova uuid;
BEGIN
  FOR r IN
    SELECT DISTINCT ON (cpf) *
      FROM (SELECT cpf, nome, email, telefone, data_nascimento, rg, escolaridade, profissao,
                   endereco, bairro, cep, cidade, uf, criado_por, criado_em
              FROM cand_voluntario WHERE pessoa_id IS NULL AND anonimizado_em IS NULL
            UNION ALL
            SELECT cpf, nome, email, telefone, data_nascimento, NULL, NULL, NULL,
                   NULL, NULL, NULL, NULL, NULL, criado_por, criado_em
              FROM cand_funcionario WHERE pessoa_id IS NULL AND anonimizado_em IS NULL) s
     ORDER BY cpf, criado_em DESC
  LOOP
    INSERT INTO pessoa (cpf, nome, email, telefone, data_nascimento, rg, escolaridade, profissao,
                        endereco, bairro, cep, cidade, uf, criado_por, criado_em)
    VALUES (r.cpf, r.nome,
            CASE WHEN EXISTS (SELECT 1 FROM pessoa o WHERE lower(o.email) = lower(r.email) AND o.anonimizado_em IS NULL)
                 THEN NULL ELSE r.email END,
            r.telefone, r.data_nascimento, r.rg, r.escolaridade, r.profissao,
            r.endereco, r.bairro, r.cep, r.cidade, r.uf, r.criado_por, r.criado_em)
    RETURNING id INTO nova;
    UPDATE cand_voluntario  SET pessoa_id = nova WHERE pessoa_id IS NULL AND anonimizado_em IS NULL AND cpf = r.cpf;
    UPDATE cand_funcionario SET pessoa_id = nova WHERE pessoa_id IS NULL AND anonimizado_em IS NULL AND cpf = r.cpf;
  END LOOP;

  FOR r IN
    SELECT 'cand_voluntario' AS tabela, id, nome, cpf, data_nascimento, criado_por, criado_em, anonimizado_em
      FROM cand_voluntario WHERE pessoa_id IS NULL
    UNION ALL
    SELECT 'cand_funcionario', id, nome, cpf, data_nascimento, criado_por, criado_em, anonimizado_em
      FROM cand_funcionario WHERE pessoa_id IS NULL
  LOOP
    INSERT INTO pessoa (cpf, nome, data_nascimento, ativo, anonimizado_em, criado_por, criado_em)
    VALUES (r.cpf, r.nome, r.data_nascimento, false, r.anonimizado_em, r.criado_por, r.criado_em)
    RETURNING id INTO nova;
    EXECUTE format('UPDATE %I SET pessoa_id = $1 WHERE id = $2', r.tabela) USING nova, r.id;
  END LOOP;
END $$;

-- 4. Dados do termo de adesão que só existiam no cadastro de voluntário.
UPDATE pessoa p
   SET rg = COALESCE(p.rg, v.rg), escolaridade = COALESCE(p.escolaridade, v.escolaridade),
       profissao = COALESCE(p.profissao, v.profissao), endereco = COALESCE(p.endereco, v.endereco),
       bairro = COALESCE(p.bairro, v.bairro), cep = COALESCE(p.cep, v.cep),
       cidade = COALESCE(p.cidade, v.cidade), uf = COALESCE(p.uf, v.uf),
       data_nascimento = COALESCE(p.data_nascimento, v.data_nascimento)
  FROM (SELECT DISTINCT ON (pessoa_id) * FROM cand_voluntario
         WHERE anonimizado_em IS NULL ORDER BY pessoa_id, criado_em DESC) v
 WHERE v.pessoa_id = p.id AND p.anonimizado_em IS NULL;

-- Os dados pessoais saem das candidaturas.
ALTER TABLE cand_voluntario
  ALTER COLUMN pessoa_id SET NOT NULL,
  DROP COLUMN nome, DROP COLUMN cpf, DROP COLUMN data_nascimento, DROP COLUMN rg,
  DROP COLUMN escolaridade, DROP COLUMN profissao, DROP COLUMN endereco, DROP COLUMN bairro,
  DROP COLUMN cep, DROP COLUMN cidade, DROP COLUMN uf, DROP COLUMN telefone, DROP COLUMN email;

ALTER TABLE cand_funcionario
  ALTER COLUMN pessoa_id SET NOT NULL,
  DROP COLUMN nome, DROP COLUMN cpf, DROP COLUMN data_nascimento, DROP COLUMN telefone, DROP COLUMN email;

CREATE INDEX cand_voluntario_pessoa  ON cand_voluntario (pessoa_id);
CREATE INDEX cand_funcionario_pessoa ON cand_funcionario (pessoa_id);
