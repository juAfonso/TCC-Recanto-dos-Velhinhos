// Gestão de pessoas no Painel (US7, FR-023 a FR-024, FR-048). Decisões de 2026-10-07:
// - o Painel cadastra funcionário e voluntário; doador associado só nasce com a primeira doação
//   associativa (2026-10-04), então o Painel não cria esse papel;
// - inativar e reativar é papel por papel (a pessoa pode deixar de ser voluntária e continuar doadora);
// - funcionário não registra consentimento: o vínculo de trabalho é a base do cadastro.

import * as v from './validacao.js';
import { hojeBrasilia, dataTexto } from './datas.js';
import { falhar } from './http.js';
import { gerarProtocolo } from './protocolo.js';
import { CAMPOS_CADASTRO } from './voluntarios.js';
import { adicionarPapel, CAMPOS_PESSOA } from './papeis.js';
import { registrarAlteracao } from './historico.js';
import { registrarAuditoria } from './auditoria.js';

export const PAPEIS = ['funcionario', 'voluntario', 'doador_associado'];

const texto = (valor, max) => String(valor ?? '').trim().slice(0, max);

// Dados da pessoa (cadastro de funcionário e correção). O CPF só entra no cadastro: ele
// identifica a pessoa (FR-048) e não muda na correção.
// Na correção a data de nascimento pode ficar vazia: o doador associado se cadastra sem ela.
export function validarPessoa(corpo, { comCpf = true } = {}) {
  const dados = {
    nome: texto(corpo.nome, 150),
    cpf: v.soDigitos(corpo.cpf),
    data_nascimento: String(corpo.dataNascimento ?? '') || null,
    email: texto(corpo.email, 254).toLowerCase(),
    telefone: v.soDigitos(corpo.telefone),
  };
  const nascimento = !dados.data_nascimento && !comCpf ? null
    : v.data(dados.data_nascimento) ? 'Informe a data de nascimento.'
    : dados.data_nascimento > hojeBrasilia() ? 'A data de nascimento não pode estar no futuro.'
      : dados.data_nascimento < '1900-01-01' ? 'Confira o ano de nascimento.' : null;
  const falha = v.conferir({
    nome: v.obrigatorio(dados.nome, 'O nome'),
    cpf: comCpf ? v.cpf(dados.cpf) : null,
    dataNascimento: nascimento,
    email: v.email(dados.email),
    telefone: v.telefone(dados.telefone),
  });
  if (falha) falhar(400, 'DADOS_INVALIDOS', falha.mensagem, falha.campos, falha.mensagens);
  return dados;
}

// Submissões ainda em triagem da pessoa (FR-023a). Desde 2026-12-12 toda candidatura tem pessoa.
export async function submissoesEmTriagem(executor, pessoa) {
  return executor.query(
    `SELECT 'cand_voluntario' AS tipo, protocolo, status FROM cand_voluntario
     WHERE pessoa_id = $1 AND status IN ('pendente', 'entrevista') AND anonimizado_em IS NULL
     UNION ALL
     SELECT 'cand_funcionario', protocolo, status FROM cand_funcionario
     WHERE pessoa_id = $1 AND status IN ('em_analise', 'entrevista') AND anonimizado_em IS NULL`,
    [pessoa.id]);
}

// Correção feita pela equipe no Painel (FR-037): troca os `campos` da pessoa pelos de `dados`,
// guardando antes o estado anterior no histórico. Ao contrário do formulário público, aqui o
// dado gravado PODE ser trocado: é ação explícita da equipe, que conferiu a pessoa.
// `conta` é a conta do Painel ({ id, identificador }): a correção vai para o log como pessoa.corrigir.
export async function corrigirPessoa(tx, pessoaId, dados, campos, conta) {
  const [atual] = await tx.query(`SELECT ${campos.join(', ')} FROM pessoa WHERE id = $1 FOR UPDATE`, [pessoaId]);
  if (atual.data_nascimento) atual.data_nascimento = dataTexto(atual.data_nascimento);
  await registrarAlteracao({ entidadeTipo: 'pessoa', entidadeId: pessoaId, estadoAnterior: atual, autor: conta.identificador }, tx);
  try {
    await tx.query(
      `UPDATE pessoa SET ${campos.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`,
      [pessoaId, ...campos.map((c) => (dados[c] === '' ? null : dados[c] ?? null))]);
  } catch (e) { traduzirEmailEmUso(e); }
  await registrarAuditoria({
    autorTipo: 'conta_institucional', autorId: conta.id, acao: 'pessoa.corrigir', entidadeTipo: 'pessoa', entidadeId: pessoaId,
  }, tx);
}

// CPF corrigido na triagem: só se a pessoa existe por causa desta candidatura (nenhum papel e
// nenhuma outra candidatura). Senão o CPF identifica alguém com outra história (FR-048).
export async function corrigirCpf(tx, pessoaId, cpf, { tabela, id }) {
  const [atual] = await tx.query('SELECT cpf FROM pessoa WHERE id = $1', [pessoaId]);
  if (atual.cpf === cpf) return;
  const [outro] = await tx.query(
    `SELECT 1 FROM papel WHERE pessoa_id = $1
     UNION ALL SELECT 1 FROM cand_voluntario WHERE pessoa_id = $1 AND NOT ($2 = 'cand_voluntario' AND id = $3)
     UNION ALL SELECT 1 FROM cand_funcionario WHERE pessoa_id = $1 AND NOT ($2 = 'cand_funcionario' AND id = $3)
     LIMIT 1`, [pessoaId, tabela, id]);
  if (outro) {
    falhar(422, 'CPF_NAO_ALTERAVEL',
      'Este CPF identifica uma pessoa que já tem outro vínculo ou outra candidatura. Para corrigi-lo, fale com a equipe responsável pelos cadastros.', ['cpf']);
  }
  const [emUso] = await tx.query('SELECT 1 FROM pessoa WHERE cpf = $1 AND anonimizado_em IS NULL', [cpf]);
  if (emUso) {
    falhar(409, 'CPF_JA_CADASTRADO',
      'Este CPF já pertence a outra pessoa cadastrada. Confira o número com o candidato.', ['cpf']);
  }
  await tx.query('UPDATE pessoa SET cpf = $2 WHERE id = $1', [pessoaId, cpf]);
}

// E-mail único entre pessoas (índice pessoa_email_unico) vira mensagem no campo.
export function traduzirEmailEmUso(e) {
  if (e.code === '23505' && String(e.constraint ?? e.message).includes('pessoa_email_unico')) {
    falhar(409, 'EMAIL_EM_USO', 'Este e-mail já pertence a outra pessoa cadastrada.', ['email']);
  }
  throw e;
}

// Voluntário cadastrado direto no Painel (FR-023, 2026-10-06): gera um cadastro de voluntário com
// origem "painel" e os dados do termo de adesão (FR-011). Sem triagem e sem consentimento
// eletrônico: o termo é impresso e assinado na sede (FR-012a).
//   maior de idade → já aprovado, com pessoa e papel de voluntário;
//   menor de idade → pendente, com autorização pendente; o papel nasce na aprovação
//                    (POST /api/admin/voluntarios/:id/aprovar), depois da autorização recebida.
// A pessoa existe desde já (2026-12-12): com `pessoaId`, os dados digitados pela equipe corrigem
// os dela (com histórico); sem, ela é criada — a rota já conferiu que o CPF é novo.
// `dados` vem de validarCadastro(); `conta` é a conta do Painel; `tx` é de transacao().
export async function cadastrarVoluntarioPainel(tx, dados, conta, { pessoaId = null } = {}) {
  const autor = conta.identificador;
  let id = pessoaId;
  if (id) {
    await corrigirPessoa(tx, id, dados, CAMPOS_PESSOA, conta);
  } else {
    const colunas = ['cpf', ...CAMPOS_PESSOA];
    try {
      [{ id }] = await tx.query(
        `INSERT INTO pessoa (${colunas.join(', ')}) VALUES (${colunas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
        [dados.cpf, ...CAMPOS_PESSOA.map((c) => (dados[c] === '' ? null : dados[c]))]);
    } catch (e) { traduzirEmailEmUso(e); }
    await registrarAuditoria({
      autorTipo: 'conta_institucional', autorId: conta.id, acao: 'pessoa.cadastrar', entidadeTipo: 'pessoa', entidadeId: id,
    }, tx);
  }

  const adulto = !dados.menor_de_idade;
  const colunas = ['pessoa_id', ...CAMPOS_CADASTRO, 'protocolo', 'origem', 'menor_de_idade', 'autorizacao_status', 'status'];
  const valores = [id, ...CAMPOS_CADASTRO.map((c) => dados[c]), gerarProtocolo('VOL'), 'painel', dados.menor_de_idade,
    adulto ? 'nao_se_aplica' : 'pendente', adulto ? 'aprovado' : 'pendente'];
  const [cadastro] = await tx.query(
    `INSERT INTO cand_voluntario (${colunas.join(', ')})
     VALUES (${colunas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id, protocolo, status, autorizacao_status`,
    valores);

  if (adulto) {
    await tx.query(
      `UPDATE cand_voluntario SET triado_por = $2, triado_em = now(), concluido_em = now() WHERE id = $1`,
      [cadastro.id, autor]);
    await adicionarPapel(tx, id, 'voluntario', cadastro.id);
  }
  return {
    cadastroVoluntarioId: cadastro.id, protocolo: cadastro.protocolo, status: cadastro.status,
    autorizacaoStatus: cadastro.autorizacao_status, pessoaId: id,
  };
}
