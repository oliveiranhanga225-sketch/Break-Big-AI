#!/usr/bin/env node
/**
 * Break-Big AI — Script de Build
 * Compila o addon C++ para uso no Node.js
 */

const { execSync, spawnSync } = require('child_process');
const path = require('path');
const fs   = require('fs');

const ROOT = __dirname;

console.log('\n[Build] Break-Big AI — Chunk Optimizer');
console.log('[Build] Compilando addon C++...\n');

// Detecta o diretório de headers do Node.js
function findNodeHeaders() {
  // 1. Tenta headers do sistema (Linux/Ubuntu com nodejs-dev)
  if (fs.existsSync('/usr/include/node/node_api.h')) {
    return '/usr/include/node';
  }
  // 2. Tenta via node --prefix
  try {
    const prefix = execSync('node -e "process.stdout.write(process.execPath)"', { encoding: 'utf8' });
    const dir = path.join(path.dirname(path.dirname(prefix)), 'include', 'node');
    if (fs.existsSync(path.join(dir, 'node_api.h'))) return dir;
  } catch {}
  // 3. Fallback
  throw new Error('Headers do Node.js não encontrados. Instale: apt-get install nodejs-dev');
}

// Detecta o include do node-addon-api
function findNapiInclude() {
  try {
    const p = execSync('node -e "process.stdout.write(require(\'node-addon-api\').include)"',
                       { cwd: ROOT, encoding: 'utf8' }).replace(/"/g, '');
    if (fs.existsSync(p)) return p;
  } catch {}
  throw new Error('node-addon-api não encontrado. Execute: npm install');
}

try {
  const nodeInclude = findNodeHeaders();
  const napiInclude = findNapiInclude();
  const outDir      = path.join(ROOT, 'build');
  const outFile     = path.join(outDir, 'chunk_optimizer.node');
  const srcFile     = path.join(ROOT, 'chunk_optimizer.cpp');

  fs.mkdirSync(outDir, { recursive: true });

  const cmd = [
    'g++',
    '-std=c++17', '-O2', '-shared', '-fPIC',
    '-DNAPI_VERSION=8',
    `-I"${nodeInclude}"`,
    `-I"${napiInclude}"`,
    `-o "${outFile}"`,
    `"${srcFile}"`
  ].join(' ');

  console.log('[Build] Comando:', cmd, '\n');
  execSync(cmd, { stdio: 'inherit' });

  console.log('\n[Build] ✓ Compilação concluída!');
  console.log(`[Build] Arquivo: ${outFile}`);
  console.log('\n[Build] Para iniciar o servidor:');
  console.log('         node server.js\n');

} catch (err) {
  console.error('\n[Build] ✗ Erro:', err.message);
  process.exit(1);
}
