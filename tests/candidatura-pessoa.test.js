// Toda candidatura gera (ou reaproveita) uma pessoa, e os dados pessoais ficam só em `pessoa`
// (crítica do orientador, decisão de 2026-12-12, migração 011).
//   * CPF novo → pessoa nova com os dados digitados;
//   * CPF já cadastrado → a mesma pessoa, sem trocar nada do que estava gravado (o formulário não
//     tem login); campos vazios são preenchidos, e-mail nunca;
//   * e-mail de outra pessoa → a candidatura entra, a pessoa nova fica sem e-mail;
//   * anonimizar a candidatura só alcança a pessoa que não tem outro vínculo;
//   * a migração 011 converte as linhas gravadas no formato antigo.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { Pool } from '@neondatabase/serverless';
import { prepararBanco, chamar, criarConta, criarDoador, sql } from './_apoio.js';

const { caixaDeTeste } = await import('../rotas/_lib/email.js');

let conta;
const consentimento = { avisoVersao: 'v-teste', aceito: true };

const VOLUNTARIO = {
  nome: 'Clara Nunes Teste', dataNascimento: '1990-05-10', cpf: '11144477735', rg: '12.345.678-9',
  endereco: 'Rua A, 10', bairro: 'Centro', cep: '27197000', cidade: 'Pinheiral', uf: 'RJ',
  telefone: '24999998888', email: 'clara@exemplo.invalid', tipoServico: 'Atividades recreativas',
  objetivos: 'Ajudar nas oficinas.', consentimento,
};

function formularioCandidatura(campos) {
  const form = new FormData();
  for (const [nome, valor] of Object.entries({
    cargo: 'cozinha', curriculoTexto: 'Cinco anos em cozinha industrial.', avisoVersao: 'v-teste', aceito: 'true', ...campos,
  })) form.append(nome, valor);
  return form;
}

const enviarVoluntario = (corpo) => chamar('/api/public/voluntarios', { metodo: 'POST', corpo });
const enviarCandidatura = (campos) => chamar('/api/public/candidaturas', { metodo: 'POST', corpo: formularioCandidatura(campos) });

before(async () => {
  await prepararBanco();
  await sql`INSERT INTO aviso_privacidade (versao, texto, publicado_por) VALUES ('v-teste', 'Aviso de teste', 'teste')`;
  conta = await criarConta();
});

test('CPF novo: a pessoa nasce com os dados e a candidatura guarda só o que é dela', async () => {
  const r = await enviarVoluntario(VOLUNTARIO);
  assert.equal(r.status, 201, JSON.stringify(r.corpo));

  const [cad] = await sql`SELECT * FROM cand_voluntario WHERE protocolo = ${r.corpo.protocolo}`;
  for (const coluna of ['nome', 'cpf', 'email', 'telefone', 'rg', 'endereco']) {
    assert.ok(!(coluna in cad), `cand_voluntario não deveria ter a coluna ${coluna}`);
  }
  assert.equal(cad.objetivos, 'Ajudar nas oficinas.');

  const [p] = await sql`SELECT * FROM pessoa WHERE id = ${cad.pessoa_id}`;
  assert.equal(p.cpf, VOLUNTARIO.cpf);
  assert.equal(p.nome, VOLUNTARIO.nome);
  assert.equal(p.email, VOLUNTARIO.email);
  assert.equal(p.rg, VOLUNTARIO.rg);
  assert.equal(p.cidade, 'Pinheiral');
  const papeis = await sql`SELECT 1 FROM papel WHERE pessoa_id = ${p.id}`;
  assert.equal(papeis.length, 0, 'candidatura não dá papel: só a aprovação');

  // O Painel mostra os dados da pessoa como antes.
  const detalhe = await chamar(`/api/admin/voluntarios/${cad.id}`, { cookie: conta.cookie });
  assert.equal(detalhe.corpo.nome, VOLUNTARIO.nome);
  assert.equal(detalhe.corpo.cpf, VOLUNTARIO.cpf);
  assert.equal(detalhe.corpo.pessoaId, p.id);
});

test('CPF já cadastrado: mesma pessoa, nada gravado é trocado, vazio é preenchido', async () => {
  caixaDeTeste.length = 0;
  const r = await enviarCandidatura({
    nome: 'Outro Nome Qualquer', cpf: VOLUNTARIO.cpf, dataNascimento: '1990-05-10',
    telefone: '24911112222', email: 'invasor@exemplo.invalid',
  });
  assert.equal(r.status, 201, JSON.stringify(r.corpo));
  assert.deepEqual(Object.keys(r.corpo).sort(), ['emailEnviado', 'protocolo', 'status'], 'a resposta não revela que a pessoa existia');

  const pessoas = await sql`SELECT * FROM pessoa WHERE cpf = ${VOLUNTARIO.cpf}`;
  assert.equal(pessoas.length, 1, 'uma pessoa por CPF');
  const [p] = pessoas;
  assert.equal(p.nome, VOLUNTARIO.nome, 'o nome gravado não muda');
  assert.equal(p.email, VOLUNTARIO.email, 'o e-mail gravado não muda');
  assert.equal(p.telefone, VOLUNTARIO.telefone, 'o telefone gravado não muda');

  const [cand] = await sql`SELECT pessoa_id FROM cand_funcionario WHERE protocolo = ${r.corpo.protocolo}`;
  assert.equal(cand.pessoa_id, p.id);

  // A confirmação vai para o e-mail gravado, nunca para o digitado.
  assert.equal(caixaDeTeste.length, 1);
  assert.equal(caixaDeTeste[0].to, VOLUNTARIO.email);

  // A auditoria registra só o NOME dos campos diferentes, nunca o valor.
  const [aud] = await sql`
    SELECT detalhe FROM registro_auditoria WHERE acao = 'candidatura.enviar' ORDER BY ocorrido_em DESC LIMIT 1`;
  assert.equal(aud.detalhe.pessoaJaCadastrada, true);
  assert.deepEqual([...aud.detalhe.camposDivergentes].sort(), ['email', 'nome', 'telefone']);
  assert.ok(!JSON.stringify(aud).includes('invasor'));
});

test('campos vazios da pessoa existente são preenchidos pelo formulário', async () => {
  const doador = await criarDoador({ cpf: '52998224725', email: 'doadora@exemplo.invalid' });
  const r = await enviarVoluntario({ ...VOLUNTARIO, cpf: '52998224725', email: 'outro@exemplo.invalid', nome: 'Nome Diferente' });
  assert.equal(r.status, 201, JSON.stringify(r.corpo));
  const [p] = await sql`SELECT nome, email, rg, endereco, data_nascimento FROM pessoa WHERE id = ${doador.id}`;
  assert.equal(p.nome, 'Doador de Teste');
  assert.equal(p.email, 'doadora@exemplo.invalid', 'e-mail nunca é trocado pelo formulário');
  assert.equal(p.rg, VOLUNTARIO.rg, 'RG estava vazio e foi preenchido');
  assert.equal(p.endereco, VOLUNTARIO.endereco);
  assert.ok(p.data_nascimento);
});

test('CPF novo com e-mail de outra pessoa: candidatura entra, pessoa nasce sem e-mail', async () => {
  const r = await enviarCandidatura({
    nome: 'Pessoa Nova', cpf: '86288366757', dataNascimento: '1985-02-03', telefone: '24933334444', email: VOLUNTARIO.email,
  });
  assert.equal(r.status, 201, JSON.stringify(r.corpo));
  const [p] = await sql`SELECT nome, email FROM pessoa WHERE cpf = '86288366757'`;
  assert.equal(p.nome, 'Pessoa Nova');
  assert.equal(p.email, null);
});

test('aprovar não cria outra pessoa: dá o papel à pessoa da candidatura', async () => {
  const [cad] = await sql`
    SELECT v.id, v.pessoa_id FROM cand_voluntario v JOIN pessoa p ON p.id = v.pessoa_id WHERE p.cpf = ${VOLUNTARIO.cpf}`;
  const post = (caminho) => chamar(caminho, { metodo: 'POST', corpo: {}, cookie: conta.cookie });
  assert.equal((await post(`/api/admin/voluntarios/${cad.id}/entrevista`)).status, 200);
  const r = await post(`/api/admin/voluntarios/${cad.id}/aprovar`);
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM pessoa WHERE cpf = ${VOLUNTARIO.cpf}`;
  assert.equal(n, 1);
  const [papel] = await sql`SELECT tipo, status, origem_id FROM papel WHERE pessoa_id = ${cad.pessoa_id}`;
  assert.deepEqual({ ...papel }, { tipo: 'voluntario', status: 'ativo', origem_id: cad.id });
});

test('correção na triagem vai para a pessoa; CPF de quem tem papel não muda', async () => {
  const [cad] = await sql`
    SELECT v.id FROM cand_voluntario v JOIN pessoa p ON p.id = v.pessoa_id WHERE p.cpf = ${VOLUNTARIO.cpf}`;
  const put = (corpo) => chamar(`/api/admin/voluntarios/${cad.id}`, { metodo: 'PUT', corpo, cookie: conta.cookie });
  const ok = await put({ ...VOLUNTARIO, telefone: '24955556666' });
  assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
  const [p] = await sql`SELECT telefone FROM pessoa WHERE cpf = ${VOLUNTARIO.cpf}`;
  assert.equal(p.telefone, '24955556666');

  const cpfNovo = await put({ ...VOLUNTARIO, cpf: '39053344705' });
  assert.equal(cpfNovo.status, 422);
  assert.equal(cpfNovo.corpo.erro.codigo, 'CPF_NAO_ALTERAVEL');
});

test('anonimizar candidatura: alcança a pessoa só se ela não tiver outro vínculo', async () => {
  const anonimizar = (alvo, id) => chamar('/api/admin/anonimizacoes', { metodo: 'POST', corpo: { alvo, id }, cookie: conta.cookie });

  // Só tem esta candidatura → a pessoa também é anonimizada.
  const [sozinha] = await sql`
    SELECT c.id, c.pessoa_id FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id WHERE p.cpf = '86288366757'`;
  const r1 = await anonimizar('cand_funcionario', sozinha.id);
  assert.equal(r1.status, 200, JSON.stringify(r1.corpo));
  const [p1] = await sql`SELECT nome, cpf, telefone, anonimizado_em FROM pessoa WHERE id = ${sozinha.pessoa_id}`;
  assert.ok(p1.anonimizado_em);
  assert.equal(p1.nome, '[anonimizado]');
  assert.equal(p1.telefone, null);

  // A doadora → a candidatura é anonimizada, a pessoa continua (serve à doação).
  const [daDoadora] = await sql`
    SELECT v.id, v.pessoa_id FROM cand_voluntario v JOIN pessoa p ON p.id = v.pessoa_id WHERE p.cpf = '52998224725'`;
  const r2 = await anonimizar('cand_voluntario', daDoadora.id);
  assert.equal(r2.status, 200, JSON.stringify(r2.corpo));
  const [cad2] = await sql`SELECT objetivos, anonimizado_em FROM cand_voluntario WHERE id = ${daDoadora.id}`;
  assert.ok(cad2.anonimizado_em);
  assert.equal(cad2.objetivos, null);
  const [p2] = await sql`SELECT nome, anonimizado_em FROM pessoa WHERE id = ${daDoadora.pessoa_id}`;
  assert.equal(p2.anonimizado_em, null);
  assert.equal(p2.nome, 'Doador de Teste');
});

test('migração 011 converte as candidaturas gravadas no formato antigo', async () => {
  const url = process.env.DATABASE_URL_TESTE;
  const pasta = new URL('../db/migrations/', import.meta.url);
  const arquivos = (await readdir(pasta)).filter((a) => a.endsWith('.sql')).sort();
  const pool = new Pool({ connectionString: url });
  const c = await pool.connect();
  try {
    await c.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    for (const a of arquivos.filter((x) => x < '011')) await c.query(await readFile(new URL(a, pasta), 'utf8'));

    // Uma pessoa que já existe (doadora) e três candidaturas antigas: uma dela, duas de um CPF
    // novo (a mais recente com o e-mail da doadora) e uma anonimizada sem pessoa.
    const { rows: [doadora] } = await c.query(
      `INSERT INTO pessoa (cpf, nome, email, criado_por) VALUES ('52998224725', 'Doadora', 'doadora@exemplo.invalid', 'teste') RETURNING id`);
    await c.query(`
      INSERT INTO cand_voluntario (protocolo, nome, cpf, rg, endereco, telefone, email, data_nascimento, tipo_servico,
                                   menor_de_idade, autorizacao_status, status, criado_por, criado_em)
      VALUES ('VOL-AAAAAAAAAA', 'Doadora', '52998224725', '11.111.111-1', 'Rua X, 1', '24911111111', 'doadora@exemplo.invalid',
              '1980-01-01', 'Atividades recreativas', false, 'nao_se_aplica', 'pendente', 'publico', now())`);
    await c.query(`
      INSERT INTO cand_funcionario (protocolo, cargo, nome, cpf, telefone, email, data_nascimento, curriculo_texto, criado_por, criado_em)
      VALUES ('CAN-BBBBBBBBBB', 'cozinha', 'Bruno Antigo', '11144477735', '24922222222', 'bruno@exemplo.invalid', '1990-01-01',
              'Experiência.', 'publico', now() - interval '2 days'),
             ('CAN-CCCCCCCCCC', 'limpeza', 'Bruno Recente', '11144477735', '24933333333', 'doadora@exemplo.invalid', '1990-01-01',
              'Experiência.', 'publico', now() - interval '1 day')`);
    await c.query(`
      INSERT INTO cand_funcionario (protocolo, cargo, nome, cpf, data_nascimento, curriculo_texto, status, anonimizado_em, criado_por)
      VALUES ('CAN-DDDDDDDDDD', 'cozinha', '[anonimizado]', '[anonimizado]', NULL, NULL, 'rejeitada', now(), 'publico')`);

    await c.query(await readFile(new URL('011_candidatura_pessoa.sql', pasta), 'utf8'));

    const { rows: [v] } = await c.query(`SELECT pessoa_id FROM cand_voluntario WHERE protocolo = 'VOL-AAAAAAAAAA'`);
    assert.equal(v.pessoa_id, doadora.id, 'ligada à pessoa do mesmo CPF');
    const { rows: [d] } = await c.query(`SELECT rg, endereco, email FROM pessoa WHERE id = $1`, [doadora.id]);
    assert.deepEqual({ ...d }, { rg: '11.111.111-1', endereco: 'Rua X, 1', email: 'doadora@exemplo.invalid' });

    const { rows: bruno } = await c.query(`
      SELECT DISTINCT p.id, p.nome, p.email, p.telefone FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id
      WHERE c.protocolo IN ('CAN-BBBBBBBBBB', 'CAN-CCCCCCCCCC')`);
    assert.equal(bruno.length, 1, 'as duas candidaturas do mesmo CPF viram uma pessoa só');
    assert.equal(bruno[0].nome, 'Bruno Recente', 'com os dados da candidatura mais recente');
    assert.equal(bruno[0].email, null, 'o e-mail da doadora não é copiado');

    const { rows: [anon] } = await c.query(`
      SELECT p.anonimizado_em, p.ativo FROM cand_funcionario c JOIN pessoa p ON p.id = c.pessoa_id WHERE c.protocolo = 'CAN-DDDDDDDDDD'`);
    assert.ok(anon.anonimizado_em, 'a anonimizada ganha uma pessoa já anonimizada');
    assert.equal(anon.ativo, false);
  } finally {
    c.release();
    await pool.end();
  }
});
