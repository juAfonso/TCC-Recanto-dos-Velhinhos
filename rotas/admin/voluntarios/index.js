// GET /api/admin/voluntarios?status= — filas da triagem de voluntários (FR-013 a FR-015).

import { sql } from '../../_lib/db.js';
import { exigirAdmin } from '../../_lib/acesso.js';
import { idadeEm, dataTexto } from '../../_lib/datas.js';
import { json, falhar, rota } from '../../_lib/http.js';

const STATUS = new Set(['pendente', 'entrevista', 'aprovado', 'rejeitado', 'encerrado_titular', 'todos']);

export const GET = rota(async (request) => {
  await exigirAdmin(request);
  const status = new URL(request.url).searchParams.get('status') || 'pendente';
  if (!STATUS.has(status)) falhar(400, 'STATUS_INVALIDO', 'Filtro de status inválido.');

  const linhas = await sql`
    SELECT v.id, v.protocolo, p.nome, p.data_nascimento, v.tipo_servico, v.status, v.origem, v.menor_de_idade,
           v.autorizacao_status, v.enviado_em, v.triado_em, v.anonimizado_em
    FROM cand_voluntario v JOIN pessoa p ON p.id = v.pessoa_id
    WHERE ${status} = 'todos' OR v.status = ${status}
    ORDER BY CASE WHEN v.status IN ('pendente', 'entrevista') THEN v.enviado_em END ASC, v.enviado_em DESC
    LIMIT 300`;

  const [contagem] = await sql`
    SELECT count(*) FILTER (WHERE status = 'pendente')::int AS pendente,
           count(*) FILTER (WHERE status = 'entrevista')::int AS entrevista
    FROM cand_voluntario`;

  return json({
    contagem,
    voluntarios: linhas.map((l) => ({
      id: l.id,
      protocolo: l.protocolo,
      nome: l.nome,
      idade: l.data_nascimento ? idadeEm(dataTexto(l.data_nascimento)) : null,
      tipoServico: l.tipo_servico,
      status: l.status,
      origem: l.origem,
      menorDeIdade: l.menor_de_idade,
      autorizacaoStatus: l.autorizacao_status,
      criadoEm: l.enviado_em,
      triadoEm: l.triado_em,
      anonimizado: Boolean(l.anonimizado_em),
    })),
  });
});
