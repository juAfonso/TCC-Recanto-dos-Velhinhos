// GET /api/admin/candidaturas?status= — filas da triagem de candidaturas (FR-018, FR-019).

import { sql } from '../../_lib/db.js';
import { exigirAdmin } from '../../_lib/acesso.js';
import { idadeEm, dataTexto } from '../../_lib/datas.js';
import { json, falhar, rota } from '../../_lib/http.js';

const STATUS = new Set(['em_analise', 'entrevista', 'aprovada', 'rejeitada', 'encerrada_titular', 'todas']);

export const GET = rota(async (request) => {
  await exigirAdmin(request);
  const status = new URL(request.url).searchParams.get('status') || 'em_analise';
  if (!STATUS.has(status)) falhar(400, 'STATUS_INVALIDO', 'Filtro de status inválido.');

  const linhas = await sql`
    SELECT c.id, c.protocolo, c.cargo, p.nome, p.data_nascimento, c.status, c.enviado_em, c.triado_em,
           c.curriculo_arquivo_id IS NOT NULL AS tem_arquivo, c.anonimizado_em
    FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id
    WHERE ${status} = 'todas' OR c.status = ${status}
    ORDER BY CASE WHEN c.status IN ('em_analise', 'entrevista') THEN c.enviado_em END ASC, c.enviado_em DESC
    LIMIT 300`;
  const [contagem] = await sql`
    SELECT count(*) FILTER (WHERE status = 'em_analise')::int AS em_analise,
           count(*) FILTER (WHERE status = 'entrevista')::int AS entrevista
    FROM cand_funcionario`;

  return json({
    contagem,
    candidaturas: linhas.map((l) => ({
      id: l.id, protocolo: l.protocolo, cargo: l.cargo, nome: l.nome,
      idade: l.data_nascimento ? idadeEm(dataTexto(l.data_nascimento)) : null,
      status: l.status, criadoEm: l.enviado_em, triadoEm: l.triado_em,
      temArquivo: l.tem_arquivo, anonimizado: Boolean(l.anonimizado_em),
    })),
  });
});
