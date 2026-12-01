// Cria um banco novo e vazio a partir de db/criar-banco.sql (o estado final das migrações).
// Recusa rodar se o banco já tiver tabelas: banco existente se atualiza com `npm run migrate`.
//
//   npm run criar-banco               → banco de DATABASE_URL
//   npm run criar-banco -- --teste    → banco de DATABASE_URL_TESTE
//   npm run criar-banco -- --producao → banco de DATABASE_URL_PRODUCAO (só para criar a main do
//                                       zero; para restaurar um backup do pg_dump NÃO rode este
//                                       script antes, porque o backup já traz a estrutura)

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Pool } from '@neondatabase/serverless';

const ARQUIVO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'criar-banco.sql');

export async function criarBanco(url, { producao = false } = {}) {
  const pool = new Pool({ connectionString: url });
  const conexao = await pool.connect();
  try {
    const { rows: [{ n }] } = await conexao.query(
      `SELECT count(*)::int AS n FROM information_schema.tables
        WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`);
    if (n > 0) {
      throw new Error(`O banco já tem ${n} tabela(s). Este script só cria banco vazio; ` +
        'para atualizar um banco existente, use `npm run migrate`.');
    }
    const texto = await readFile(ARQUIVO, 'utf8');
    try {
      await conexao.query('BEGIN');
      await conexao.query(texto);
      // Mesma marca do `npm run migrate -- --producao` (incidente de 2026-10-06).
      if (producao) {
        await conexao.query(
          `INSERT INTO configuracao (chave, valor, atualizado_por) VALUES ('ambiente', 'producao', 'sistema')`);
      }
      await conexao.query('COMMIT');
    } catch (erro) {
      await conexao.query('ROLLBACK').catch(() => {});
      throw new Error(`Falha ao criar o banco: ${erro.message}`);
    }
  } finally {
    conexao.release();
    await pool.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const nomeVar = process.argv.includes('--producao') ? 'DATABASE_URL_PRODUCAO'
    : process.argv.includes('--teste') ? 'DATABASE_URL_TESTE' : 'DATABASE_URL';
  const url = process.env[nomeVar];
  if (!url) {
    console.error(`${nomeVar} não definida. Confira o .env.local (modelo em .env.example).`);
    process.exit(1);
  }
  console.log(`Criando o banco em ${nomeVar}…`);
  criarBanco(url, { producao: nomeVar === 'DATABASE_URL_PRODUCAO' })
    .then(() => console.log('Banco criado (estado das migrações 001–010).' +
      (nomeVar === 'DATABASE_URL_PRODUCAO' ? ' Marcado como produção.' : '')))
    .catch((erro) => { console.error(erro.message); process.exit(1); });
}
