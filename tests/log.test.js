// Quem criou e quem alterou cada registro sai do log, o registro_auditoria (decisão de
// 2026-12-12, orientação do professor, migração 012). As tabelas não têm mais colunas
// criado_por/criado_em/atualizado_por/atualizado_em.
//   * as telas continuam mostrando quem criou e quem alterou, agora lidos do log;
//   * a migração 012 copia para o log o que estava nas colunas antes de apagá-las.

import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { Pool } from '@neondatabase/serverless';
import { prepararBanco, chamar, criarConta, sql } from './_apoio.js';

let conta;

before(async () => {
  await prepararBanco();
  conta = await criarConta();
});

const admin = (caminho, corpo, metodo = 'POST') => chamar(caminho, { metodo, corpo, cookie: conta.cookie });

test('item: criação e edição aparecem na tela, lidas do log', async () => {
  const criado = await admin('/api/admin/itens', { nome: 'Fraldas', quantidade: '10', unidade: 'pacotes', prioridade: 'alta' });
  assert.equal(criado.status, 201);
  const [item] = await sql`SELECT id FROM item_necessario WHERE nome = 'Fraldas'`;

  let lista = (await chamar('/api/admin/itens', { cookie: conta.cookie })).corpo.itens;
  let linha = lista.find((i) => i.id === item.id);
  assert.equal(linha.atualizadoPor, null, 'só criado: sem alteração');

  assert.equal((await admin(`/api/admin/itens/${item.id}`,
    { nome: 'Fraldas G', quantidade: '12', unidade: 'pacotes', prioridade: 'alta' }, 'PUT')).status, 200);
  lista = (await chamar('/api/admin/itens', { cookie: conta.cookie })).corpo.itens;
  linha = lista.find((i) => i.id === item.id);
  assert.equal(linha.atualizadoPor, conta.identificador);
  assert.ok(linha.atualizadoEm);
});

test('configuração: cada valor mostra a última alteração dele', async () => {
  const antes = (await chamar('/api/admin/configuracao', { cookie: conta.cookie })).corpo;
  const r = await admin('/api/admin/configuracao', {
    itemSemAtualizacaoDias: '45', retencaoMeses: antes.retencaoMeses.valor, contatoInstituicao: antes.contatoInstituicao.valor || 'Contato de teste',
  }, 'PUT');
  assert.equal(r.status, 200);
  const depois = (await chamar('/api/admin/configuracao', { cookie: conta.cookie })).corpo;
  assert.equal(depois.itemSemAtualizacaoDias.valor, '45');
  assert.equal(depois.itemSemAtualizacaoDias.atualizadoPor, conta.identificador);
  assert.equal(depois.retencaoMeses.atualizadoPor, antes.retencaoMeses.atualizadoPor, 'o que não mudou não ganha autor');
});

test('nenhuma tabela tem mais coluna de log', async () => {
  const colunas = await sql`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = 'public' AND column_name IN ('criado_por', 'criado_em', 'atualizado_por', 'atualizado_em')`;
  assert.deepEqual(colunas, []);
});

test('migração 012 copia as colunas antigas para o log antes de apagá-las', async () => {
  const url = process.env.DATABASE_URL_TESTE;
  const pasta = new URL('../db/migrations/', import.meta.url);
  const arquivos = (await readdir(pasta)).filter((a) => a.endsWith('.sql')).sort();
  const pool = new Pool({ connectionString: url });
  const c = await pool.connect();
  try {
    await c.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    for (const a of arquivos.filter((x) => x < '012')) await c.query(await readFile(new URL(a, pasta), 'utf8'));

    const { rows: [ct] } = await c.query(
      `INSERT INTO conta_institucional (identificador, senha_hash, criado_por) VALUES ('painel@exemplo.invalid', 'x', 'sistema') RETURNING id`);
    // Item criado pela conta e editado dois dias depois, sem linhas no log.
    const { rows: [it] } = await c.query(`
      INSERT INTO item_necessario (nome, quantidade, unidade, prioridade, criado_por, criado_em, atualizado_por, atualizado_em)
      VALUES ('Leite', 5, 'litros', 'media', 'painel@exemplo.invalid', now() - interval '3 days',
              'painel@exemplo.invalid', now() - interval '1 day') RETURNING id`);
    // Pessoa vinda do Portal, já com a criação no log: não pode duplicar.
    const { rows: [p] } = await c.query(`
      INSERT INTO pessoa (cpf, nome, criado_por, criado_em) VALUES ('52998224725', 'Ana', 'publico', now() - interval '2 days') RETURNING id`);
    await c.query(`
      INSERT INTO registro_auditoria (autor_tipo, acao, entidade_tipo, entidade_id, ocorrido_em)
      VALUES ('anonimo', 'pessoa.cadastrar', 'pessoa', $1, now() - interval '2 days')`, [p.id]);
    const { rows: [n] } = await c.query(`
      INSERT INTO noticia (titulo, corpo, criado_por, criado_em, status_alterado_por, status_alterado_em)
      VALUES ('T', 'C', 'painel@exemplo.invalid', '2026-11-01T12:00:00Z', 'painel@exemplo.invalid', '2026-11-01T12:00:00Z') RETURNING id`);

    await c.query(await readFile(new URL('012_log_na_auditoria.sql', pasta), 'utf8'));

    const { rows: logItem } = await c.query(
      `SELECT acao, autor_tipo, autor_id FROM registro_auditoria WHERE entidade_id = $1 ORDER BY ocorrido_em`, [it.id]);
    assert.deepEqual(logItem.map((l) => l.acao), ['item.criar', 'item.editar']);
    assert.ok(logItem.every((l) => l.autor_tipo === 'conta_institucional' && l.autor_id === ct.id));

    const { rows: logPessoa } = await c.query(`SELECT acao FROM registro_auditoria WHERE entidade_id = $1`, [p.id]);
    assert.equal(logPessoa.length, 1, 'a criação que já estava no log não é copiada de novo');

    const { rows: [noticia] } = await c.query(`SELECT publicado_em FROM noticia WHERE id = $1`, [n.id]);
    assert.equal(noticia.publicado_em.toISOString(), '2026-11-01T12:00:00.000Z', 'criado_em virou publicado_em');

    const { rows: sobras } = await c.query(`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name IN ('criado_por', 'criado_em', 'atualizado_por', 'atualizado_em')`);
    assert.deepEqual(sobras, []);
  } finally {
    c.release();
    await pool.end();
  }
});
