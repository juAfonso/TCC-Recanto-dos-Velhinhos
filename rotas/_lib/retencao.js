// Fila de retenção (FR-056, data-model "Retenção"): registros cujo prazo venceu, calculados na
// consulta, sem cron, com `retencao_meses` da configuração. Usada pela tela de LGPD e pela
// contagem da visão consolidada (FR-036). Doador associado inativo NUNCA entra.
// Anonimizar uma candidatura vencida só alcança a pessoa se ela não tiver outro vínculo
// (anonimizacao.js, 2026-12-12).

import { sql } from './db.js';

export async function registrosVencidos() {
  const [config] = await sql`SELECT valor FROM configuracao WHERE chave = 'retencao_meses'`;
  const meses = Math.max(0, parseInt(config?.valor ?? '6', 10) || 0);

  const itens = await sql`
    SELECT 'cand_voluntario' AS alvo, v.id, v.protocolo, p.nome, v.status, v.concluido_em AS base,
           'Cadastro de voluntário não aprovado' AS descricao
    FROM cand_voluntario v JOIN pessoa p ON p.id = v.pessoa_id
    WHERE v.anonimizado_em IS NULL AND v.status IN ('rejeitado', 'encerrado_titular')
      AND v.concluido_em + make_interval(months => ${meses}) <= now()
    UNION ALL
    SELECT 'cand_funcionario', c.id, c.protocolo, p.nome, c.status, c.concluido_em, 'Candidatura não aprovada'
    FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id
    WHERE c.anonimizado_em IS NULL AND c.status IN ('rejeitada', 'encerrada_titular')
      AND c.concluido_em + make_interval(months => ${meses}) <= now()
    UNION ALL
    SELECT 'curriculo', c.id, c.protocolo, p.nome, c.status, c.efetivado_em, 'Currículo de quem foi contratado'
    FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id
    WHERE c.anonimizado_em IS NULL AND c.status = 'aprovada' AND c.curriculo_anonimizado_em IS NULL
      AND c.efetivado_em + make_interval(months => ${meses}) <= now()
    UNION ALL
    SELECT 'solicitacao', id, protocolo, nome_contato, status, concluido_em, 'Proposta externa não realizada'
    FROM solicitacao_externa
    WHERE anonimizado_em IS NULL AND status IN ('rejeitada', 'encerrada_titular')
      AND concluido_em + make_interval(months => ${meses}) <= now()
    ORDER BY base`;
  return { meses, itens };
}
