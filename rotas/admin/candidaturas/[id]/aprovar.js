// POST /api/admin/candidaturas/:id/aprovar — entrevista → aprovada; efetiva o funcionário (FR-019).
// Numa transação só (FR-048, research D14): ENCERRA o papel de voluntário ativo da pessoa — sem
// apagar — e cria o papel de funcionário com a candidatura de origem. A pessoa já existe: nasce
// com a candidatura (2026-12-12).
// `efetivado_em` marca o início do prazo de retenção do currículo (FR-056).

import { exigirAdmin } from '../../../_lib/acesso.js';
import { decidir } from '../../../_lib/triagem.js';
import { adicionarPapel, encerrarPapel } from '../../../_lib/papeis.js';
import { registrarAuditoria } from '../../../_lib/auditoria.js';
import { json, falhar, idDaRota, rota } from '../../../_lib/http.js';

export const POST = rota(async (request) => {
  const { conta } = await exigirAdmin(request);
  const id = idDaRota(request);

  return json(await decidir({
    tabela: 'cand_funcionario', id, para: 'aprovada', conta,
    efeito: async (tx, candidatura) => {
      const pessoaId = candidatura.pessoa_id;
      const [jaFuncionario] = await tx.query(
        `SELECT 1 FROM papel WHERE pessoa_id = $1 AND tipo = 'funcionario' AND status = 'ativo'`, [pessoaId]);
      if (jaFuncionario) falhar(422, 'JA_E_FUNCIONARIO', 'Esta pessoa já é funcionária ativa do Recanto.');
      const encerrados = await encerrarPapel(tx, pessoaId, 'voluntario');
      await adicionarPapel(tx, pessoaId, 'funcionario', id);
      await registrarAuditoria({
        autorTipo: 'conta_institucional', autorId: conta.id, acao: 'pessoa.adicionar_papel',
        entidadeTipo: 'pessoa', entidadeId: pessoaId,
        detalhe: { papel: 'funcionario', voluntarioEncerrado: encerrados.length > 0 },
      }, tx);
      await tx.query('UPDATE cand_funcionario SET efetivado_em = now() WHERE id = $1', [id]);
    },
  }));
});
