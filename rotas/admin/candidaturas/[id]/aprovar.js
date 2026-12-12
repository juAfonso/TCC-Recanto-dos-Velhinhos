// POST /api/admin/candidaturas/:id/aprovar — entrevista → aprovada; efetiva o funcionário (FR-019).
// Numa transação só (FR-048, research D14): ENCERRA o papel de voluntário ativo da pessoa — sem
// apagar — e cria o papel de funcionário com a candidatura de origem. A pessoa já existe: nasce
// com a candidatura (2026-12-12).
// `efetivado_em` marca o início do prazo de retenção do currículo (FR-056).

import { exigirAdmin } from '../../../_lib/acesso.js';
import { decidir } from '../../../_lib/triagem.js';
import { adicionarPapel, encerrarPapel } from '../../../_lib/papeis.js';
import { json, falhar, idDaRota, rota } from '../../../_lib/http.js';

export const POST = rota(async (request) => {
  const { conta } = await exigirAdmin(request);
  const id = idDaRota(request);
  const autor = conta.identificador;

  return json(await decidir({
    tabela: 'cand_funcionario', id, para: 'aprovada', conta,
    efeito: async (tx, candidatura) => {
      const pessoaId = candidatura.pessoa_id;
      const [jaFuncionario] = await tx.query(
        `SELECT 1 FROM papel WHERE pessoa_id = $1 AND tipo = 'funcionario' AND status = 'ativo'`, [pessoaId]);
      if (jaFuncionario) falhar(422, 'JA_E_FUNCIONARIO', 'Esta pessoa já é funcionária ativa do Recanto.');
      await encerrarPapel(tx, pessoaId, 'voluntario', autor);
      await adicionarPapel(tx, pessoaId, 'funcionario', id, autor);
      await tx.query('UPDATE cand_funcionario SET efetivado_em = now() WHERE id = $1', [id]);
    },
  }));
});
