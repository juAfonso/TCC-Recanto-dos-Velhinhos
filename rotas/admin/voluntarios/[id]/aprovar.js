// POST /api/admin/voluntarios/:id/aprovar — entrevista → aprovado (FR-015).
// Na mesma transação dá à pessoa do cadastro o papel de voluntário. A pessoa já existe: nasce com
// a candidatura (2026-12-12).
// Menor com autorização pendente → 422 AUTORIZACAO_PENDENTE (FR-012).
// Funcionário ativo → 422 FUNCIONARIO_NAO_PODE_SER_VOLUNTARIO (FR-048, índice do banco — D14).
// Quem já é voluntário ativo não ganha um segundo papel.

import { exigirAdmin } from '../../../_lib/acesso.js';
import { decidir } from '../../../_lib/triagem.js';
import { adicionarPapel } from '../../../_lib/papeis.js';
import { registrarAuditoria } from '../../../_lib/auditoria.js';
import { json, idDaRota, rota } from '../../../_lib/http.js';

export const POST = rota(async (request) => {
  const { conta } = await exigirAdmin(request);
  const id = idDaRota(request);

  const resultado = await decidir({
    tabela: 'cand_voluntario', id, para: 'aprovado', conta,
    efeito: async (tx, cadastro) => {
      const [jaVoluntario] = await tx.query(
        `SELECT id FROM papel WHERE pessoa_id = $1 AND tipo = 'voluntario' AND status = 'ativo'`, [cadastro.pessoa_id]);
      if (jaVoluntario) return;
      await adicionarPapel(tx, cadastro.pessoa_id, 'voluntario', id);
      await registrarAuditoria({
        autorTipo: 'conta_institucional', autorId: conta.id, acao: 'pessoa.adicionar_papel',
        entidadeTipo: 'pessoa', entidadeId: cadastro.pessoa_id, detalhe: { papel: 'voluntario' },
      }, tx);
    },
  });
  return json(resultado);
});
