// Restaura um backup do pg_dump com pg_restore, num banco VAZIO (branch nova do Neon).
// Equivale a:  pg_restore --dbname="$DATABASE_URL_PRODUCAO" --no-owner backups/<arquivo>.dump
//
//   npm run restaurar -- backups/<arquivo>.dump               → banco de DATABASE_URL
//   npm run restaurar -- backups/<arquivo>.dump --teste       → banco de DATABASE_URL_TESTE
//   npm run restaurar -- backups/<arquivo>.dump --producao    → banco de DATABASE_URL_PRODUCAO
//
// O backup já traz a estrutura: o destino deve estar vazio (não rodar criar-banco nem migrate
// antes). Backup da produção (sage-producao-*) só é restaurado na produção (LGPD).

import { existsSync } from 'node:fs';
import path from 'node:path';
import { ambientePg, escolherBanco, executar } from './backup.js';

const arquivo = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!arquivo || !existsSync(arquivo)) {
  console.error('Informe um arquivo existente: npm run restaurar -- backups/<arquivo>.dump [--teste | --producao]');
  process.exit(1);
}

const { nomeVar, url, rotulo } = escolherBanco();
if (path.basename(arquivo).startsWith('sage-producao-') && rotulo !== 'producao') {
  console.error('Este backup é da produção e tem dados pessoais reais. Ele só pode ser restaurado ' +
    'na produção (--producao), nunca em dev ou teste (LGPD).');
  process.exit(1);
}

console.log(`Restaurando ${arquivo} em ${nomeVar} com pg_restore…`);
// Sem --dbname o pg_restore só imprimiria o SQL; o nome do banco vem da própria URL.
executar('pg_restore', ['--no-owner', '--exit-on-error', `--dbname=${ambientePg(url).PGDATABASE}`, arquivo], url);
console.log('✔ Restaurado.');
