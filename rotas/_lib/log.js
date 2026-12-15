// Quem criou e quem alterou cada registro (decisão de 2026-12-12, orientação do professor).
// Essas informações não ficam mais em colunas criado_por/criado_em/atualizado_por/atualizado_em
// de cada tabela: saem da tabela de log, o registro_auditoria, que guarda todas as ações e não
// só a última. A criação é a primeira linha do registro no log; a alteração, a última.

import { executorPadrao } from './db.js';

// Ações que só consultam ou imprimem: não alteram o registro.
const SO_CONSULTA = ['candidatura.abrir_curriculo', 'voluntario.imprimir_documentos', 'falha_email.reenviar'];

// Nome do autor como as telas já mostravam: o identificador da conta do Painel, ou o tipo.
const AUTOR = `CASE a.autor_tipo WHEN 'conta_institucional' THEN COALESCE(c.identificador, 'conta institucional')
                 WHEN 'doador' THEN 'doador' WHEN 'sistema' THEN 'sistema' ELSE 'publico' END`;

const DE_LOG = `FROM registro_auditoria a
     LEFT JOIN conta_institucional c ON a.autor_tipo = 'conta_institucional' AND c.id = a.autor_id`;

// Map(id → { criadoPor, criadoEm, atualizadoPor, atualizadoEm }) dos registros de uma tabela.
// atualizado* fica null quando o registro só tem a criação; id sem linha no log fica de fora.
export async function autoria(entidadeTipo, ids, executor = executorPadrao) {
  const unicos = [...new Set(ids.filter(Boolean))];
  if (!unicos.length) return new Map();
  const linhas = await executor.query(
    `SELECT a.entidade_id AS id,
            (array_agg(${AUTOR} ORDER BY a.ocorrido_em, a.id))[1] AS criado_por,
            min(a.ocorrido_em) AS criado_em,
            (array_agg(${AUTOR} ORDER BY a.ocorrido_em DESC, a.id DESC))[1] AS atualizado_por,
            max(a.ocorrido_em) AS atualizado_em,
            count(*)::int AS n
     ${DE_LOG}
     WHERE a.entidade_tipo = $1 AND a.entidade_id = ANY($2::uuid[]) AND a.acao <> ALL($3)
     GROUP BY a.entidade_id`,
    [entidadeTipo, unicos, SO_CONSULTA]);
  return new Map(linhas.map((l) => [l.id, {
    criadoPor: l.criado_por,
    criadoEm: l.criado_em,
    atualizadoPor: l.n > 1 ? l.atualizado_por : null,
    atualizadoEm: l.n > 1 ? l.atualizado_em : null,
  }]));
}

const VAZIO = { criadoPor: null, criadoEm: null, atualizadoPor: null, atualizadoEm: null };

// Atalho para um registro só.
export async function autoriaDe(entidadeTipo, id, executor = executorPadrao) {
  return (await autoria(entidadeTipo, [id], executor)).get(id) ?? VAZIO;
}

// Última ocorrência de uma ação, para o que não tem id uuid (página institucional,
// configuração). `filtro` é SQL extra sobre `a.detalhe`, com parâmetros a partir de $2.
// Devolve { por, em } ou { por: null, em: null }.
export async function ultimaAcao(acao, { filtro = 'true', parametros = [] } = {}, executor = executorPadrao) {
  const [linha] = await executor.query(
    `SELECT ${AUTOR} AS por, a.ocorrido_em AS em
     ${DE_LOG}
     WHERE a.acao = $1 AND (${filtro})
     ORDER BY a.ocorrido_em DESC, a.id DESC LIMIT 1`,
    [acao, ...parametros]);
  return linha ?? { por: null, em: null };
}
