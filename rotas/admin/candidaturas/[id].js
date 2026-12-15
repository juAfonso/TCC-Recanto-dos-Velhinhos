// GET /api/admin/candidaturas/:id — todos os campos (FR-037a); diz se há arquivo, nunca a URL.
// Avisa se a pessoa já é voluntária ativa (na aprovação, esse papel é encerrado — FR-048).
// PUT — corrige os dados sem mudar status nem arquivo (FR-037); histórico; anonimizada → 409.
// Desde 2026-12-12 nome, CPF, nascimento, telefone e e-mail estão em `pessoa`: a correção vai para
// ela. O CPF só muda se a pessoa existir apenas por causa desta candidatura (corrigirCpf).

import { sql, transacao } from '../../_lib/db.js';
import { exigirAdmin } from '../../_lib/acesso.js';
import { registrarAuditoria } from '../../_lib/auditoria.js';
import { registrarAlteracao } from '../../_lib/historico.js';
import { validarCandidatura } from '../../_lib/candidaturas.js';
import { corrigirPessoa, corrigirCpf } from '../../_lib/pessoas.js';
import { idadeEm, dataTexto } from '../../_lib/datas.js';
import { json, lerJson, falhar, idDaRota, rota } from '../../_lib/http.js';

const CAMPOS_PESSOA_CANDIDATURA = ['nome', 'data_nascimento', 'telefone', 'email'];

export const GET = rota(async (request) => {
  await exigirAdmin(request);
  const id = idDaRota(request);
  const [c] = await sql`
    SELECT c.*, p.nome, p.cpf, p.data_nascimento, p.telefone, p.email,
           a.nome_original AS arquivo_nome, a.tamanho_bytes AS arquivo_tamanho, a.removido_em AS arquivo_removido
    FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id
    LEFT JOIN arquivo a ON a.id = c.curriculo_arquivo_id
    WHERE c.id = ${id}`;
  if (!c) falhar(404, 'NAO_ENCONTRADO', 'Candidatura não encontrada.');
  const [consentimento] = await sql`SELECT aviso_versao, aceito_em, revogado_em FROM consentimento WHERE cand_funcionario_id = ${id}`;
  const [voluntario] = c.anonimizado_em ? [] : await sql`
    SELECT 1 FROM papel WHERE pessoa_id = ${c.pessoa_id} AND tipo = 'voluntario' AND status = 'ativo'`;
  const nascimento = c.data_nascimento ? dataTexto(c.data_nascimento) : null;
  return json({
    id: c.id, pessoaId: c.pessoa_id, protocolo: c.protocolo, cargo: c.cargo, status: c.status,
    nome: c.nome, cpf: c.cpf, dataNascimento: nascimento, idade: nascimento ? idadeEm(nascimento) : null,
    telefone: c.telefone, email: c.email, curriculoTexto: c.curriculo_texto,
    arquivo: c.curriculo_arquivo_id && !c.arquivo_removido ? { nome: c.arquivo_nome, tamanho: c.arquivo_tamanho } : null,
    curriculoAnonimizado: Boolean(c.curriculo_anonimizado_em),
    motivoRejeicao: c.motivo_rejeicao, triadoPor: c.triado_por, triadoEm: c.triado_em,
    efetivadoEm: c.efetivado_em, criadoEm: c.enviado_em, anonimizado: Boolean(c.anonimizado_em),
    jaVoluntario: Boolean(voluntario),
    consentimento: consentimento ? { avisoVersao: consentimento.aviso_versao, aceitoEm: consentimento.aceito_em, revogadoEm: consentimento.revogado_em } : null,
  });
});

export const PUT = rota(async (request) => {
  const { conta } = await exigirAdmin(request);
  const id = idDaRota(request);
  const corpo = await lerJson(request);
  const dados = validarCandidatura(corpo);
  const autor = conta.identificador;

  await transacao(async (tx) => {
    const [atual] = await tx.query(
      `SELECT c.*, p.anonimizado_em AS pessoa_anonimizada_em
       FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id WHERE c.id = $1 FOR UPDATE OF c`, [id]);
    if (!atual) falhar(404, 'NAO_ENCONTRADO', 'Candidatura não encontrada.');
    if (atual.anonimizado_em || atual.pessoa_anonimizada_em) {
      falhar(409, 'REGISTRO_ANONIMIZADO', 'Esta candidatura foi anonimizada e não pode ser corrigida.');
    }
    // O texto do currículo só muda se vier no corpo; o arquivo nunca muda por aqui.
    const texto = corpo.curriculoTexto === undefined ? atual.curriculo_texto : dados.curriculo_texto;
    if (!texto && !atual.curriculo_arquivo_id) {
      falhar(422, 'CURRICULO_OBRIGATORIO', 'Sem arquivo, a descrição da experiência não pode ficar vazia.', ['curriculoTexto']);
    }

    await corrigirCpf(tx, atual.pessoa_id, dados.cpf, { tabela: 'cand_funcionario', id });
    await corrigirPessoa(tx, atual.pessoa_id, dados, CAMPOS_PESSOA_CANDIDATURA, conta);

    await registrarAlteracao({
      entidadeTipo: 'cand_funcionario', entidadeId: id, estadoAnterior: { cargo: atual.cargo, curriculo_texto: atual.curriculo_texto }, autor,
    }, tx);
    await tx.query('UPDATE cand_funcionario SET cargo = $2, curriculo_texto = $3 WHERE id = $1', [id, dados.cargo, texto]);
    await registrarAuditoria({
      autorTipo: 'conta_institucional', autorId: conta.id,
      acao: 'candidatura.corrigir', entidadeTipo: 'cand_funcionario', entidadeId: id,
    }, tx);
  });
  return json({ ok: true });
});
