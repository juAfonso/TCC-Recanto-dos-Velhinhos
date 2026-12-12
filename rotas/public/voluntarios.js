// POST /api/public/voluntarios — cadastro de voluntário pelo Portal (FR-011 a FR-013, FR-049, FR-051).
// Nasce `pendente`; menor de idade nasce com autorização `pendente` (FR-012). O registro e o
// consentimento são gravados ANTES do e-mail: falha de envio nunca desfaz o cadastro (FR-049a).
// Os dados pessoais vão para a `pessoa` do CPF, nova ou já cadastrada, sem trocar o que ela já
// tem (2026-12-12). A resposta é a mesma nos dois casos: o formulário não revela quem já existe.

import { transacao } from '../_lib/db.js';
import { validarCadastro, CAMPOS_CADASTRO } from '../_lib/voluntarios.js';
import { pessoaDaCandidatura } from '../_lib/papeis.js';
import { ehMenorDeIdade, dataTexto } from '../_lib/datas.js';
import { validarAceite, registrarConsentimento } from '../_lib/consentimento.js';
import { gerarProtocolo } from '../_lib/protocolo.js';
import { registrarAuditoria } from '../_lib/auditoria.js';
import { enviarEmail } from '../_lib/email.js';
import { json, lerJson, rota } from '../_lib/http.js';

export const POST = rota(async (request) => {
  const corpo = await lerJson(request);
  const dados = validarCadastro(corpo);
  const avisoVersao = await validarAceite(corpo.consentimento);

  const cadastro = await transacao(async (tx) => {
    const pessoa = await pessoaDaCandidatura(tx, dados, 'publico');
    // Vale a data de nascimento da pessoa (a digitada só preenche se estiver vazia).
    const [{ data_nascimento: nascimento }] = await tx.query('SELECT data_nascimento FROM pessoa WHERE id = $1', [pessoa.id]);
    const menor = nascimento ? ehMenorDeIdade(dataTexto(nascimento)) : dados.menor_de_idade;
    const autorizacaoStatus = menor ? 'pendente' : 'nao_se_aplica';

    const colunas = ['pessoa_id', ...CAMPOS_CADASTRO, 'protocolo', 'origem', 'menor_de_idade', 'autorizacao_status', 'criado_por'];
    const valores = [pessoa.id, ...CAMPOS_CADASTRO.map((c) => dados[c]), gerarProtocolo('VOL'), 'portal', menor, autorizacaoStatus, 'publico'];
    const [novo] = await tx.query(
      `INSERT INTO cand_voluntario (${colunas.join(', ')})
       VALUES (${colunas.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id, protocolo, status`,
      valores);
    await registrarConsentimento({ alvo: 'cand_voluntario', alvoId: novo.id, avisoVersao, finalidade: 'cand_voluntario' }, tx);
    await registrarAuditoria({
      autorTipo: 'anonimo', acao: 'voluntario.cadastrar', entidadeTipo: 'cand_voluntario', entidadeId: novo.id,
      detalhe: { menorDeIdade: menor, pessoaJaCadastrada: !pessoa.criada, camposDivergentes: pessoa.divergentes },
    }, tx);
    return { ...novo, autorizacaoStatus, nome: pessoa.nome, email: pessoa.email };
  });

  // Vai para o e-mail gravado na pessoa; o digitado só é usado se ela não tiver nenhum.
  const emailEnviado = await enviarEmail({
    para: cadastro.email ?? dados.email,
    modelo: 'confirmacao_submissao',
    dados: { tipo: 'cand_voluntario', nome: cadastro.nome, protocolo: cadastro.protocolo },
    motivo: 'confirmacao',
    entidadeTipo: 'cand_voluntario',
    entidadeId: cadastro.id,
  });

  return json({
    protocolo: cadastro.protocolo,
    status: cadastro.status,
    autorizacaoStatus: cadastro.autorizacaoStatus,
    emailEnviado,
  }, 201);
});
