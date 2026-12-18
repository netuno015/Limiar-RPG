'use strict';

const { DatabaseSync, backup } = require('node:sqlite');
const { existsSync, mkdirSync } = require('node:fs');
const path = require('node:path');

async function main() {
  const data = path.resolve(process.env.LIMIAR_DATA || path.join(__dirname, '.limiar'));
  const filename = path.join(data, 'mesa.sqlite');
  const label = new Date().toISOString().replace(/[:.]/g, '-');
  const destination = path.resolve(process.argv[2] || path.join(data, 'backups', `limiar-${label}.sqlite`));
  if (!existsSync(filename)) throw new Error('Banco de dados do Limiar indisponível.');
  if (existsSync(destination)) throw new Error('Escolha um arquivo de backup que ainda não existe.');
  mkdirSync(path.dirname(destination), { recursive: true });
  const source = new DatabaseSync(filename, { readOnly: true });
  try { await backup(source, destination); }
  finally { source.close(); }
  const snapshot = new DatabaseSync(destination, { readOnly: true });
  try {
    if (snapshot.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('O backup falhou na verificação de integridade.');
  } finally { snapshot.close(); }
  console.log(`Backup verificado em ${destination}`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
