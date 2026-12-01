// O script de criação (db/criar-banco.sql) e as migrações produzem o mesmo banco.
// Roda na branch de teste. Migração nova sem atualizar o criar-banco.sql → este teste falha.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from '@neondatabase/serverless';
import { prepararBanco } from './_apoio.js';
import { criarBanco } from '../db/criar-banco.js';

const url = process.env.DATABASE_URL_TESTE;

async function consulta(texto) {
  const pool = new Pool({ connectionString: url });
  try { return (await pool.query(texto)).rows; } finally { await pool.end(); }
}

// Retrato da estrutura, sem depender da ordem das colunas.
async function retrato() {
  const r = {};
  r.colunas = await consulta(`
    SELECT c.relname AS tabela, a.attname AS coluna, format_type(a.atttypid, a.atttypmod) AS tipo,
           a.attnotnull AS nn, pg_get_expr(d.adbin, d.adrelid) AS padrao
      FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
     WHERE c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
     ORDER BY 1, 2`);
  r.restricoes = await consulta(`
    SELECT conrelid::regclass::text AS tabela, conname AS nome, pg_get_constraintdef(oid) AS def
      FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2`);
  r.indices = await consulta(`SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1, 2`);
  r.gatilhos = await consulta(`
    SELECT tgname, pg_get_triggerdef(t.oid) AS def FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND NOT t.tgisinternal ORDER BY 1`);
  r.funcoes = await consulta(`
    SELECT proname, prosrc FROM pg_proc WHERE pronamespace = 'public'::regnamespace ORDER BY 1`);
  // O corpo da função guarda o fim de linha do arquivo, que depende de como o Git baixou o
  // repositório (CRLF no Windows, LF nos outros). Não é diferença de estrutura.
  for (const f of r.funcoes) f.prosrc = f.prosrc.replace(/\r\n/g, '\n');
  r.permissao = await consulta(`SELECT has_table_privilege('registro_auditoria', 'UPDATE') AS update_auditoria`);
  r.dados = await consulta(`
    SELECT 'configuracao' AS t, chave || '=' || valor AS v FROM configuracao
    UNION ALL SELECT 'conteudo', id || ':' || historia FROM conteudo_institucional
    UNION ALL SELECT 'migracao', nome FROM schema_migrations ORDER BY 1, 2`);
  return r;
}

test('criar-banco.sql produz o mesmo banco que as migrações 001–010', async () => {
  await prepararBanco();                 // migrações
  const viaMigracoes = await retrato();
  await consulta('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  await criarBanco(url);                 // script único
  const viaScript = await retrato();
  for (const parte of Object.keys(viaMigracoes)) {
    assert.deepEqual(viaScript[parte], viaMigracoes[parte], `diferença em ${parte}`);
  }
});

test('criar-banco recusa rodar em banco que já tem tabelas', async () => {
  await prepararBanco();
  await assert.rejects(criarBanco(url), /já tem/);
});
