// Pessoas e papéis (FR-048, research D14). Uma pessoa por CPF; um papel por linha.
// Funcionário e voluntário ativos são exclusivos — o banco garante pelo índice
// `papel_exclusivo_ativo`, e aqui a violação vira uma mensagem compreensível.
// Todas as funções recebem `tx` (de transacao()) porque sempre fazem parte de algo maior.

import { soDigitos } from './validacao.js';
import { falhar } from './http.js';
import { dataTexto } from './datas.js';
import { registrarAuditoria } from './auditoria.js';

// Dados pessoais que a candidatura informa e que ficam em `pessoa` (2026-12-12).
export const CAMPOS_PESSOA = ['nome', 'data_nascimento', 'email', 'telefone', 'rg', 'escolaridade', 'profissao',
  'endereco', 'bairro', 'cep', 'cidade', 'uf'];
// O que o formulário público pode PREENCHER numa pessoa que já existe (só se estiver vazio).
// Nome e e-mail nunca: o formulário não tem login, e trocar o e-mail de alguém abriria a conta
// dele pelo "Esqueci minha senha".
const PREENCHIVEIS = ['data_nascimento', 'telefone', 'rg', 'escolaridade', 'profissao', 'endereco', 'bairro', 'cep', 'cidade', 'uf'];

// Toda candidatura pertence a uma pessoa (decisão de 2026-12-12, crítica do orientador).
//   CPF novo       → cria a pessoa com os dados digitados; e-mail que já é de outra pessoa não é
//                    gravado (índice pessoa_email_unico), e ela nasce sem e-mail.
//   CPF existente  → reaproveita a pessoa e NUNCA troca o que já está gravado; só preenche campos
//                    vazios (PREENCHIVEIS). Divergências ficam para a equipe conferir na entrevista.
// Devolve { id, criada, nome, email, divergentes } — nome e e-mail são os GRAVADOS (e-mail pode ser null);
// `divergentes` traz só NOMES de campo (nunca o valor) que diferem do que foi digitado.
// A criação ou o preenchimento vai para o log como ação de visitante sem login (2026-12-12).
export async function pessoaDaCandidatura(tx, dados) {
  const cpf = soDigitos(dados.cpf);
  const valor = (c) => (dados[c] === undefined || dados[c] === '' ? null : dados[c]);
  const [existente] = await tx.query(
    'SELECT * FROM pessoa WHERE cpf = $1 AND anonimizado_em IS NULL FOR UPDATE', [cpf]);

  if (!existente) {
    const [emUso] = valor('email') ? await tx.query(
      'SELECT 1 FROM pessoa WHERE lower(email) = lower($1) AND anonimizado_em IS NULL', [dados.email]) : [];
    const linha = { ...Object.fromEntries(CAMPOS_PESSOA.map((c) => [c, valor(c)])), email: emUso ? null : valor('email') };
    const colunas = ['cpf', ...CAMPOS_PESSOA];
    const [nova] = await tx.query(
      `INSERT INTO pessoa (${colunas.join(', ')}) VALUES (${colunas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
      [cpf, ...CAMPOS_PESSOA.map((c) => linha[c])]);
    await registrarAuditoria({ autorTipo: 'anonimo', acao: 'pessoa.cadastrar', entidadeTipo: 'pessoa', entidadeId: nova.id }, tx);
    return { id: nova.id, criada: true, nome: linha.nome, email: linha.email, divergentes: emUso ? ['email'] : [] };
  }

  const texto = (v) => (v instanceof Date ? dataTexto(v) : v == null ? null : String(v).trim().toLowerCase());
  const divergentes = CAMPOS_PESSOA.filter((c) =>
    valor(c) != null && existente[c] != null && texto(existente[c]) !== texto(valor(c)));
  const vazios = PREENCHIVEIS.filter((c) => existente[c] == null && valor(c) != null);
  if (vazios.length) {
    await tx.query(
      `UPDATE pessoa SET ${vazios.map((c, i) => `${c} = $${i + 2}`).join(', ')} WHERE id = $1`,
      [existente.id, ...vazios.map((c) => valor(c))]);
    await registrarAuditoria({
      autorTipo: 'anonimo', acao: 'pessoa.completar', entidadeTipo: 'pessoa', entidadeId: existente.id,
      detalhe: { campos: vazios },
    }, tx);
  }
  return { id: existente.id, criada: false, nome: existente.nome, email: existente.email, divergentes };
}

// Quem adicionou ou mudou o papel fica no log, pela ação de quem chama (2026-12-12).
export async function adicionarPapel(tx, pessoaId, tipo, origemId) {
  try {
    const [papel] = await tx.query(
      `INSERT INTO papel (pessoa_id, tipo, origem_id) VALUES ($1, $2, $3) RETURNING id`,
      [pessoaId, tipo, origemId ?? null]);
    return papel.id;
  } catch (e) {
    if (e.code === '23505' && String(e.constraint ?? e.message).includes('papel_exclusivo_ativo')) {
      falhar(422, 'FUNCIONARIO_NAO_PODE_SER_VOLUNTARIO',
        'Esta pessoa já tem um vínculo ativo de funcionário ou voluntário. Funcionário não pode ser voluntário ao mesmo tempo.');
    }
    throw e;
  }
}

async function mudarStatus(tx, pessoaId, tipo, de, para) {
  return tx.query(
    `UPDATE papel SET status = $4, fim_em = CASE WHEN $4 = 'ativo' THEN NULL ELSE now() END
     WHERE pessoa_id = $1 AND tipo = $2 AND status = $3 RETURNING id`,
    [pessoaId, tipo, de, para]);
}

// Terminal: efetivação do voluntário como funcionário; revogação do doador (FR-057).
export const encerrarPapel = (tx, pessoaId, tipo) => mudarStatus(tx, pessoaId, tipo, 'ativo', 'encerrado');

// Reversível pelo Painel (FR-024).
export const inativarPapel = (tx, pessoaId, tipo) => mudarStatus(tx, pessoaId, tipo, 'ativo', 'inativo');
export const reativarPapel = (tx, pessoaId, tipo) => mudarStatus(tx, pessoaId, tipo, 'inativo', 'ativo');
