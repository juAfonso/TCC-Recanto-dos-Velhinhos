// Backup do banco com pg_dump (estrutura + dados num arquivo só, formato custom).
// Equivale a:  pg_dump "$DATABASE_URL_PRODUCAO" --format=custom --no-owner --file=backups/<arquivo>.dump
//
//   npm run backup                → banco de DATABASE_URL (dev)
//   npm run backup -- --producao  → banco de DATABASE_URL_PRODUCAO (main, dados reais)
//   npm run backup -- --teste     → banco de DATABASE_URL_TESTE
//
// Precisa do PostgreSQL instalado (pg_dump na versão do Neon ou mais nova). Restaurar:
// `npm run restaurar`. O arquivo vai para backups/, que está no .gitignore.
//
// LGPD: o backup da produção tem dados pessoais reais. Guardar só em local restrito da
// instituição, nunca em e-mail, grupo ou repositório, e apagar os antigos.

import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// A senha vai por variável de ambiente do pg_dump (PG*), não pela linha de comando.
// No Neon, o pg_dump usa a conexão direta: o endereço sem "-pooler".
export function ambientePg(url) {
  const u = new URL(url);
  return {
    PGHOST: u.hostname.replace('-pooler.', '.'),
    PGPORT: u.port || '5432',
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: u.pathname.replace(/^\//, ''),
    PGSSLMODE: u.searchParams.get('sslmode') || 'require',
  };
}

export function escolherBanco() {
  const nomeVar = process.argv.includes('--producao') ? 'DATABASE_URL_PRODUCAO'
    : process.argv.includes('--teste') ? 'DATABASE_URL_TESTE' : 'DATABASE_URL';
  const url = process.env[nomeVar];
  if (!url) {
    console.error(`${nomeVar} não definida. Confira o .env.local (modelo em .env.example).`);
    process.exit(1);
  }
  const rotulo = { DATABASE_URL_PRODUCAO: 'producao', DATABASE_URL_TESTE: 'teste', DATABASE_URL: 'dev' }[nomeVar];
  return { nomeVar, url, rotulo };
}

export function executar(programa, argumentos, url) {
  const r = spawnSync(programa, argumentos, { stdio: 'inherit', env: { ...process.env, ...ambientePg(url) } });
  if (r.error?.code === 'ENOENT') {
    console.error(`${programa} não encontrado. Instale o PostgreSQL (cliente) e ponha a pasta bin no PATH.`);
    process.exit(1);
  }
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { nomeVar, url, rotulo } = escolherBanco();
  const agora = Object.fromEntries(new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const pasta = path.join(RAIZ, 'backups');
  mkdirSync(pasta, { recursive: true });
  // O nome leva o banco de origem: a restauração usa isso para não levar dados reais à dev.
  const arquivo = path.join(pasta, `sage-${rotulo}-${agora.year}-${agora.month}-${agora.day}-${agora.hour}${agora.minute}.dump`);

  console.log(`Fazendo backup de ${nomeVar} com pg_dump…`);
  executar('pg_dump', ['--format=custom', '--no-owner', `--file=${arquivo}`], url);
  console.log(`✔ Backup gerado em ${path.relative(RAIZ, arquivo)}`);
  if (rotulo === 'producao') {
    console.log('Este arquivo tem dados pessoais reais: guarde em local restrito e não o envie por e-mail ou grupo.');
  }
}
