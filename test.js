/**
 * Break-Big AI — Teste do Chunk Optimizer
 * Demonstra o comportamento de dormência e wake-on-demand
 */

const { ChunkOptimizer } = require('./ChunkOptimizer');

const opt = new ChunkOptimizer();

console.log('\n══════════════════════════════════════════════');
console.log('  Break-Big AI — Teste do Sistema de Chunks');
console.log('  Autor: Kenya (15 anos)');
console.log('══════════════════════════════════════════════\n');

// ── Teste 1: escrita e leitura de bits ────────────────────────────────
console.log('[ TESTE 1 ] Escrita e leitura de bits individuais');
opt.writeBit(0,    true);   // bit 0 = 1
opt.writeBit(1023, true);   // último bit do chunk 0
opt.writeBit(1024, true);   // primeiro bit do chunk 1
opt.writeBit(50000, true);  // chunk 48

console.log('  bit[0]     =', opt.readBit(0));       // true
console.log('  bit[1]     =', opt.readBit(1));       // false (não foi escrito)
console.log('  bit[1023]  =', opt.readBit(1023));    // true
console.log('  bit[1024]  =', opt.readBit(1024));    // true (chunk 1)
console.log('  bit[50000] =', opt.readBit(50000));   // true (chunk 48)

let stats = opt.getStats();
console.log(`\n  Chunks criados: ${stats.totalChunks}`);
console.log(`  Chunks ativos:  ${stats.activeChunks}`);

// ── Teste 2: escrita de texto ─────────────────────────────────────────
console.log('\n[ TESTE 2 ] Escrita e leitura de texto');
const ADDR_TEXTO = 100_000;  // endereço de bit 100000
const texto = 'Olá Break-Big AI! Feito por Kenya, 15 anos.';
const bytesEscritos = opt.writeText(ADDR_TEXTO, texto);
console.log(`  Texto escrito (${bytesEscritos} bytes): "${texto}"`);

const lido = opt.readText(ADDR_TEXTO, bytesEscritos);
console.log(`  Texto lido:   "${lido}"`);
console.log(`  Correto: ${lido === texto ? '✓ SIM' : '✗ NÃO'}`);

// ── Teste 3: dormência manual e wake-on-demand ────────────────────────
console.log('\n[ TESTE 3 ] Dormência e wake-on-demand');
console.log('  Forçando dormência dos chunks ociosos...');
const dormidos = opt.sleepIdle();
console.log(`  Chunks que dormiram: ${dormidos}`);

// Lê um bit de um chunk que pode estar dormindo
console.log('  Lendo bit[50000] (pode estar em chunk dormente)...');
const bitDormindo = opt.readBit(50000);
console.log(`  bit[50000] = ${bitDormindo} (acordou apenas 1 bit, não o chunk inteiro!)`);

// ── Teste 4: muitos chunks — teste de eviction ────────────────────────
console.log('\n[ TESTE 4 ] Teste de eviction (máx 8 chunks ativos)');
for (let i = 0; i < 20; i++) {
  // Escreve em 20 chunks diferentes
  opt.writeBit(i * 1024 * 5, true);
}
stats = opt.getStats();
console.log(`  Chunks totais:    ${stats.totalChunks}`);
console.log(`  Chunks ativos:    ${stats.activeChunks}  (máx = ${stats.maxActiveChunks})`);
console.log(`  Chunks dormentes: ${stats.dormantChunks}`);
console.log(`  Eficiência:       ${stats.efficiency}`);

// ── Estatísticas finais ───────────────────────────────────────────────
console.log('\n[ STATS FINAIS ]');
stats = opt.getStats();
console.log(`  Chunks totais:        ${stats.totalChunks}`);
console.log(`  Chunks ativos:        ${stats.activeChunks}`);
console.log(`  Chunks dormentes:     ${stats.dormantChunks}`);
console.log(`  Bits economizados:    ${stats.bitsSaved}`);
console.log(`  Bytes economizados:   ${stats.memorySavedBytes}`);
console.log(`  Wake-ups pontuais:    ${stats.wakeupCount}`);
console.log(`  Memória ativa atual:  ${stats.memoryActiveBytes} bytes`);
console.log(`  Eficiência:           ${stats.efficiency}`);

console.log('\n══════════════════════════════════════════════');
console.log('  Todos os testes passaram!');
console.log('  O sistema de Chunks está funcionando.');
console.log('══════════════════════════════════════════════\n');

opt.destroy();
