-- 012 — Quem criou e quem alterou cada registro vai só para a tabela de log, o
-- `registro_auditoria` (orientação do professor, decisão de 2026-12-12).
--
-- Antes, quase toda tabela repetia `criado_por`, `criado_em`, `atualizado_por` e `atualizado_em`
-- (no `papel`, `alterado_por` e `alterado_em`). Essas colunas guardavam só a última alteração,
-- enquanto o log guarda todas. Agora:
--   * as colunas saem de todas as tabelas do negócio e de sistema; continuam só nas tabelas que
--     são elas mesmas registro de ação (`registro_auditoria`, `historico_alteracao`,
--     `anonimizacao`) e nas colunas com nome do negócio (`triado_por`, `conferido_em`,
--     `encerrado_por`, `desativado_em`…), que dizem quando um fato do processo aconteceu;
--   * três datas eram dado do negócio, não log, e ficam com nome próprio:
--     `cand_voluntario`, `cand_funcionario` e `solicitacao_externa`.criado_em → `enviado_em`
--     (a triagem ordena a fila por ela e a consulta de status a mostra) e
--     `noticia`.criado_em → `publicado_em` (o Portal mostra a data da notícia);
--   * o log ganha um índice por registro, porque as telas passam a buscar nele quem criou e
--     quem alterou.
--
-- Antes de apagar, o que as colunas sabiam e o log não sabe é copiado para ele, com
-- `detalhe.origem = 'migracao_012'`: a criação de registros que nasceram sem linha no log
-- (seed, demonstração, pessoa criada junto com a candidatura) e a última alteração que o log
-- não tenha. O autor era texto: o identificador de uma conta vira essa conta; "doador" vira
-- doador; "publico" vira visitante sem login; o resto vira sistema.

CREATE INDEX registro_auditoria_entidade ON registro_auditoria (entidade_tipo, entidade_id, ocorrido_em);

CREATE FUNCTION pg_temp.autor_do_texto(texto text, OUT tipo text, OUT id uuid) AS $$
BEGIN
  SELECT c.id INTO id FROM conta_institucional c WHERE c.identificador = texto;
  tipo := CASE WHEN id IS NOT NULL THEN 'conta_institucional'
               WHEN texto = 'doador' THEN 'doador'
               WHEN texto IN ('publico', 'portal', 'anonimo') THEN 'anonimo'
               ELSE 'sistema' END;
END $$ LANGUAGE plpgsql;

-- Copia para o log a criação (coluna `quando`/`quem`) e, se houver, a última alteração.
CREATE FUNCTION pg_temp.copiar_para_log(tabela text, acao_criar text, acao_alterar text,
                                        quando text, quem text, alterado_em text, alterado_por text)
RETURNS void AS $$
BEGIN
  EXECUTE format($q$
    INSERT INTO registro_auditoria (autor_tipo, autor_id, acao, entidade_tipo, entidade_id, detalhe, ocorrido_em)
    SELECT (pg_temp.autor_do_texto(t.%2$I)).tipo, (pg_temp.autor_do_texto(t.%2$I)).id, %3$L, %4$L, t.id,
           '{"origem": "migracao_012"}'::jsonb, t.%1$I
    FROM %4$I t
    WHERE NOT EXISTS (SELECT 1 FROM registro_auditoria a
                      WHERE a.entidade_tipo = %4$L AND a.entidade_id = t.id
                        AND a.ocorrido_em <= t.%1$I + interval '1 minute')
  $q$, quando, quem, acao_criar, tabela);

  IF alterado_em IS NOT NULL THEN
    EXECUTE format($q$
      INSERT INTO registro_auditoria (autor_tipo, autor_id, acao, entidade_tipo, entidade_id, detalhe, ocorrido_em)
      SELECT (pg_temp.autor_do_texto(t.%2$I)).tipo, (pg_temp.autor_do_texto(t.%2$I)).id, %3$L, %4$L, t.id,
             '{"origem": "migracao_012"}'::jsonb, t.%1$I
      FROM %4$I t
      WHERE t.%1$I IS NOT NULL AND t.%2$I IS NOT NULL
        AND t.%1$I > %5$s + interval '1 second'
        AND NOT EXISTS (SELECT 1 FROM registro_auditoria a
                        WHERE a.entidade_tipo = %4$L AND a.entidade_id = t.id
                          AND a.ocorrido_em >= t.%1$I - interval '1 minute')
    $q$, alterado_em, alterado_por, acao_alterar, tabela,
         CASE WHEN quando IS NULL THEN '''-infinity''::timestamptz' ELSE format('t.%I', quando) END);
  END IF;
END $$ LANGUAGE plpgsql;

SELECT pg_temp.copiar_para_log('pessoa', 'pessoa.cadastrar', 'pessoa.corrigir', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por');
SELECT pg_temp.copiar_para_log('conta_institucional', 'conta.criar', 'conta.alterar', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por');
SELECT pg_temp.copiar_para_log('cand_voluntario', 'voluntario.cadastrar', NULL, 'criado_em', 'criado_por', NULL, NULL);
SELECT pg_temp.copiar_para_log('cand_funcionario', 'candidatura.enviar', NULL, 'criado_em', 'criado_por', NULL, NULL);
SELECT pg_temp.copiar_para_log('solicitacao_externa', 'solicitacao.enviar', NULL, 'criado_em', 'criado_por', NULL, NULL);
SELECT pg_temp.copiar_para_log('chave_pix_institucional', 'pix.atualizar', 'pix.desativar', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por');
SELECT pg_temp.copiar_para_log('doacao', 'doacao.declarar', NULL, 'declarada_em', 'criado_por', NULL, NULL);
SELECT pg_temp.copiar_para_log('item_necessario', 'item.criar', 'item.editar', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por');
SELECT pg_temp.copiar_para_log('evento', 'evento.criar', 'evento.editar', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por');
SELECT pg_temp.copiar_para_log('campanha', 'campanha.criar', 'campanha.editar', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por');
SELECT pg_temp.copiar_para_log('recurso', 'recurso.criar', NULL, 'criado_em', 'criado_por', NULL, NULL);
SELECT pg_temp.copiar_para_log('noticia', 'noticia.publicar', 'noticia.editar', 'criado_em', 'criado_por', 'atualizado_em', 'atualizado_por');
SELECT pg_temp.copiar_para_log('conteudo_institucional_imagem', 'institucional.imagem_incluir', NULL, 'criado_em', 'criado_por', NULL, NULL);

-- Papel: a criação já está em inicio_em (dado do negócio) e no log como pessoa.adicionar_papel.
INSERT INTO registro_auditoria (autor_tipo, autor_id, acao, entidade_tipo, entidade_id, detalhe, ocorrido_em)
SELECT (pg_temp.autor_do_texto(p.alterado_por)).tipo, (pg_temp.autor_do_texto(p.alterado_por)).id,
       'papel.alterar', 'papel', p.id, jsonb_build_object('origem', 'migracao_012', 'status', p.status), p.alterado_em
FROM papel p WHERE p.alterado_em IS NOT NULL;

-- Configuração e página institucional não têm id uuid: o log as acha pela ação.
INSERT INTO registro_auditoria (autor_tipo, autor_id, acao, detalhe, ocorrido_em)
SELECT (pg_temp.autor_do_texto(c.atualizado_por)).tipo, (pg_temp.autor_do_texto(c.atualizado_por)).id,
       'configuracao.alterar', jsonb_build_object('origem', 'migracao_012', 'chaves', jsonb_build_array(c.chave)), c.atualizado_em
FROM configuracao c
WHERE NOT EXISTS (SELECT 1 FROM registro_auditoria a
                  WHERE a.acao = 'configuracao.alterar' AND a.ocorrido_em >= c.atualizado_em - interval '1 minute');

INSERT INTO registro_auditoria (autor_tipo, autor_id, acao, detalhe, ocorrido_em)
SELECT (pg_temp.autor_do_texto(c.atualizado_por)).tipo, (pg_temp.autor_do_texto(c.atualizado_por)).id,
       'institucional.editar', '{"origem": "migracao_012"}'::jsonb, c.atualizado_em
FROM conteudo_institucional c
WHERE NOT EXISTS (SELECT 1 FROM registro_auditoria a
                  WHERE a.acao = 'institucional.editar' AND a.ocorrido_em >= c.atualizado_em - interval '1 minute');

-- Datas que são do negócio ficam, com nome próprio.
ALTER TABLE cand_voluntario     RENAME COLUMN criado_em TO enviado_em;
ALTER TABLE cand_funcionario    RENAME COLUMN criado_em TO enviado_em;
ALTER TABLE solicitacao_externa RENAME COLUMN criado_em TO enviado_em;
ALTER TABLE noticia             RENAME COLUMN criado_em TO publicado_em;

-- O PostgreSQL dá nome à restrição NOT NULL e não o troca junto com a coluna: acerta-se aqui,
-- para o banco migrado ficar igual ao criado do zero pelo criar-banco.sql.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('cand_voluntario', 'cand_voluntario_criado_em_not_null', 'cand_voluntario_enviado_em_not_null'),
      ('cand_funcionario', 'cand_funcionario_criado_em_not_null', 'cand_funcionario_enviado_em_not_null'),
      ('solicitacao_externa', 'solicitacao_externa_criado_em_not_null', 'solicitacao_externa_enviado_em_not_null'),
      ('noticia', 'noticia_criado_em_not_null', 'noticia_publicado_em_not_null')) AS t(tabela, antigo, novo)
  LOOP
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = r.antigo) THEN
      EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I', r.tabela, r.antigo, r.novo);
    END IF;
  END LOOP;
END $$;

ALTER TABLE pessoa DROP COLUMN criado_por, DROP COLUMN criado_em, DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE papel DROP COLUMN criado_por, DROP COLUMN alterado_por, DROP COLUMN alterado_em;
ALTER TABLE conta_institucional DROP COLUMN criado_por, DROP COLUMN criado_em, DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE token_senha DROP COLUMN criado_em;
ALTER TABLE configuracao DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE cand_voluntario DROP COLUMN criado_por;
ALTER TABLE cand_funcionario DROP COLUMN criado_por;
ALTER TABLE solicitacao_externa DROP COLUMN criado_por;
ALTER TABLE chave_pix_institucional DROP COLUMN criado_por, DROP COLUMN criado_em, DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE doacao DROP COLUMN criado_por;
ALTER TABLE item_necessario DROP COLUMN criado_por, DROP COLUMN criado_em, DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE evento DROP COLUMN criado_por, DROP COLUMN criado_em, DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE campanha DROP COLUMN criado_por, DROP COLUMN criado_em, DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE recurso DROP COLUMN criado_por, DROP COLUMN criado_em;
ALTER TABLE noticia DROP COLUMN criado_por, DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE conteudo_institucional DROP COLUMN atualizado_por, DROP COLUMN atualizado_em;
ALTER TABLE conteudo_institucional_imagem DROP COLUMN criado_por, DROP COLUMN criado_em;

DROP FUNCTION pg_temp.copiar_para_log(text, text, text, text, text, text, text);
DROP FUNCTION pg_temp.autor_do_texto(text);
