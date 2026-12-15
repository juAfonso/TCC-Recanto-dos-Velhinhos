// GET /api/admin/institucional — textos das cinco seções, imagens ativas e histórico de versões.
// PUT /api/admin/institucional — { historia, missao, equipe, acolhimento, bazar } (FR-001a).
//   Seção vazia é permitida (o Portal a esconde). A versão anterior vai para historico_alteracao
//   e o Portal passa a mostrar a nova ao salvar. Não se publica nem despublica: não é notícia.
// As imagens têm rotas próprias (institucional/imagens), uma imagem por envio: o corpo de uma
// requisição na Vercel é limitado a 4,5 MB (research, limites conferidos em 2026-10-05).

import { sql, transacao } from '../_lib/db.js';
import { exigirAdmin } from '../_lib/acesso.js';
import { registrarAuditoria } from '../_lib/auditoria.js';
import { registrarAlteracao } from '../_lib/historico.js';
import { SECOES, MAX_IMAGENS_INSTITUCIONAIS, ID_HISTORICO_INSTITUCIONAL, validarTextosInstitucionais } from '../_lib/conteudo.js';
import { json, lerJson, rota } from '../_lib/http.js';
import { autoria, ultimaAcao } from '../_lib/log.js';

export const GET = rota(async (request) => {
  await exigirAdmin(request);
  const [[conteudo], imagens, historico, edicao] = await Promise.all([
    sql`SELECT * FROM conteudo_institucional WHERE id = 1`,
    sql`SELECT i.id, i.texto_alternativo, a.blob_url
        FROM conteudo_institucional_imagem i JOIN arquivo a ON a.id = i.arquivo_id
        WHERE i.ativo AND a.removido_em IS NULL ORDER BY i.ordem, i.id`,
    sql`SELECT estado_anterior, alterado_por, alterado_em FROM historico_alteracao
        WHERE entidade_tipo = 'conteudo_institucional' AND entidade_id = ${ID_HISTORICO_INSTITUCIONAL}
        ORDER BY alterado_em DESC LIMIT 20`,
    ultimaAcao('institucional.editar'),
  ]);
  const logImagens = await autoria('conteudo_institucional_imagem', imagens.map((i) => i.id));
  return json({
    ...Object.fromEntries(SECOES.map((s) => [s, conteudo?.[s] ?? ''])),
    atualizadoPor: edicao.por,
    atualizadoEm: edicao.em,
    maxImagens: MAX_IMAGENS_INSTITUCIONAIS,
    imagens: imagens.map((i) => ({ id: i.id, url: i.blob_url, alt: i.texto_alternativo, criadoPor: logImagens.get(i.id)?.criadoPor ?? null, criadoEm: logImagens.get(i.id)?.criadoEm ?? null })),
    // Versões anteriores, para consulta (Princípio III). O texto completo vai junto: é conteúdo público.
    historico: historico.map((h) => ({ alteradoPor: h.alterado_por, alteradoEm: h.alterado_em, versao: h.estado_anterior })),
  });
});

export const PUT = rota(async (request) => {
  const { conta } = await exigirAdmin(request);
  const novos = validarTextosInstitucionais(await lerJson(request));

  const alteradas = await transacao(async (tx) => {
    const [atual] = await tx.query(
      `SELECT ${SECOES.join(', ')} FROM conteudo_institucional WHERE id = 1 FOR UPDATE`);
    const mudou = SECOES.filter((s) => atual[s] !== novos[s]);
    if (!mudou.length) return [];
    await registrarAlteracao({
      entidadeTipo: 'conteudo_institucional', entidadeId: ID_HISTORICO_INSTITUCIONAL, estadoAnterior: atual, autor: conta.identificador,
    }, tx);
    await tx.query(
      `UPDATE conteudo_institucional SET ${SECOES.map((s, i) => `${s} = $${i + 1}`).join(', ')} WHERE id = 1`,
      SECOES.map((s) => novos[s]));
    await registrarAuditoria({
      autorTipo: 'conta_institucional', autorId: conta.id, acao: 'institucional.editar',
      detalhe: { secoes: mudou },
    }, tx);
    return mudou;
  });
  return json({ alteradas });
});
