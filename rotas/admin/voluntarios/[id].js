// GET /api/admin/voluntarios/:id — todos os campos coletados (FR-037a).
// PUT /api/admin/voluntarios/:id — corrige os dados sem mudar o status (FR-037, 2026-10-06):
// mesmas validações do Portal; estado anterior no histórico; anonimizado → 409.
// Desde 2026-12-12 os dados pessoais estão em `pessoa`: a correção vai para ela (com histórico
// próprio) e o cadastro guarda só tipo de serviço, objetivos e condições. O CPF só muda se a
// pessoa existir apenas por causa deste cadastro (corrigirCpf): ele identifica a pessoa (FR-048).

import { sql, transacao } from '../../_lib/db.js';
import { exigirAdmin } from '../../_lib/acesso.js';
import { registrarAuditoria } from '../../_lib/auditoria.js';
import { registrarAlteracao } from '../../_lib/historico.js';
import { validarCadastro, CAMPOS_CADASTRO } from '../../_lib/voluntarios.js';
import { CAMPOS_PESSOA } from '../../_lib/papeis.js';
import { corrigirPessoa, corrigirCpf } from '../../_lib/pessoas.js';
import { idadeEm, dataTexto } from '../../_lib/datas.js';
import { json, lerJson, falhar, idDaRota, rota } from '../../_lib/http.js';

export function paraTela(c, consentimento) {
  const nascimento = c.data_nascimento ? dataTexto(c.data_nascimento) : null;
  return {
    id: c.id,
    pessoaId: c.pessoa_id,
    protocolo: c.protocolo,
    origem: c.origem,
    status: c.status,
    nome: c.nome,
    dataNascimento: nascimento,
    idade: nascimento ? idadeEm(nascimento) : null,
    cpf: c.cpf,
    rg: c.rg,
    escolaridade: c.escolaridade,
    profissao: c.profissao,
    endereco: c.endereco,
    bairro: c.bairro,
    cep: c.cep,
    cidade: c.cidade,
    uf: c.uf,
    telefone: c.telefone,
    email: c.email,
    tipoServico: c.tipo_servico,
    objetivos: c.objetivos,
    condicoes: c.condicoes,
    menorDeIdade: c.menor_de_idade,
    autorizacaoStatus: c.autorizacao_status,
    autorizacaoRecebidaPor: c.autorizacao_recebida_por,
    autorizacaoRecebidaEm: c.autorizacao_recebida_em,
    motivoRejeicao: c.motivo_rejeicao,
    triadoPor: c.triado_por,
    triadoEm: c.triado_em,
    criadoEm: c.enviado_em,
    anonimizado: Boolean(c.anonimizado_em),
    consentimento: consentimento ? { avisoVersao: consentimento.aviso_versao, aceitoEm: consentimento.aceito_em, revogadoEm: consentimento.revogado_em } : null,
  };
}

export const GET = rota(async (request) => {
  await exigirAdmin(request);
  const id = idDaRota(request);
  const [c] = await sql.query(
    `SELECT v.*, p.cpf, ${CAMPOS_PESSOA.map((campo) => `p.${campo}`).join(', ')}
     FROM cand_voluntario v JOIN pessoa p ON p.id = v.pessoa_id WHERE v.id = $1`, [id]);
  if (!c) falhar(404, 'NAO_ENCONTRADO', 'Cadastro não encontrado.');
  const [consentimento] = await sql`SELECT aviso_versao, aceito_em, revogado_em FROM consentimento WHERE cand_voluntario_id = ${id}`;
  return json(paraTela(c, consentimento));
});

export const PUT = rota(async (request) => {
  const { conta } = await exigirAdmin(request);
  const id = idDaRota(request);
  const dados = validarCadastro(await lerJson(request));
  const autor = conta.identificador;

  await transacao(async (tx) => {
    const [atual] = await tx.query(
      `SELECT v.*, p.anonimizado_em AS pessoa_anonimizada_em
       FROM cand_voluntario v JOIN pessoa p ON p.id = v.pessoa_id WHERE v.id = $1 FOR UPDATE OF v`, [id]);
    if (!atual) falhar(404, 'NAO_ENCONTRADO', 'Cadastro não encontrado.');
    if (atual.anonimizado_em || atual.pessoa_anonimizada_em) {
      falhar(409, 'REGISTRO_ANONIMIZADO', 'Este cadastro foi anonimizado e não pode ser corrigido.');
    }

    await corrigirCpf(tx, atual.pessoa_id, dados.cpf, { tabela: 'cand_voluntario', id });
    await corrigirPessoa(tx, atual.pessoa_id, dados, CAMPOS_PESSOA, conta);

    // Data de nascimento corrigida enquanto em triagem: refaz a regra do menor (FR-012).
    let autorizacao = atual.autorizacao_status;
    if (['pendente', 'entrevista'].includes(atual.status) && atual.autorizacao_status !== 'recebida') {
      autorizacao = dados.menor_de_idade ? 'pendente' : 'nao_se_aplica';
    }

    const anterior = Object.fromEntries(['menor_de_idade', 'autorizacao_status', ...CAMPOS_CADASTRO].map((c) => [c, atual[c]]));
    await registrarAlteracao({ entidadeTipo: 'cand_voluntario', entidadeId: id, estadoAnterior: anterior, autor }, tx);
    await tx.query(
      `UPDATE cand_voluntario SET ${CAMPOS_CADASTRO.map((c, i) => `${c} = $${i + 2}`).join(', ')},
              menor_de_idade = $${CAMPOS_CADASTRO.length + 2}, autorizacao_status = $${CAMPOS_CADASTRO.length + 3}
       WHERE id = $1`,
      [id, ...CAMPOS_CADASTRO.map((c) => dados[c]), dados.menor_de_idade, autorizacao]);

    await registrarAuditoria({
      autorTipo: 'conta_institucional', autorId: conta.id,
      acao: 'voluntario.corrigir', entidadeTipo: 'cand_voluntario', entidadeId: id,
    }, tx);
  });
  return json({ ok: true });
});
