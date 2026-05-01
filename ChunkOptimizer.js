/**
 * Break-Big AI — Wrapper JavaScript do Chunk Optimizer
 * Expõe a API do C++ de forma amigável para o Node.js
 */

const path = require('path');

// Carrega o addon compilado
let native;
try {
  native = require('./build/chunk_optimizer.node');
} catch (e) {
  console.error('[ChunkOptimizer] Erro ao carregar addon C++:', e.message);
  console.error('Execute: node build.js  para compilar primeiro.');
  process.exit(1);
}

// ─────────────────────────────────────────────────────────────────
//  ChunkOptimizer — API principal
// ─────────────────────────────────────────────────────────────────
class ChunkOptimizer {
  constructor() {
    // Inicia o loop de dormência automática (verifica a cada 2 segundos)
    this._sleepInterval = setInterval(() => {
      const slept = native.sleepIdle();
      if (slept > 0) {
        console.log(`[ChunkOptimizer] ${slept} chunk(s) foram para dormência automática.`);
      }
    }, 2000);

    // Não impede o processo de fechar (roda em background)
    this._sleepInterval.unref();

    console.log('[ChunkOptimizer] Inicializado. Sistema de Chunks ativo.');
  }

  // ── Escrita / Leitura de bit único ──────────────────────────────
  writeBit(address, value) {
    native.writeBit(BigInt(address), Boolean(value));
  }

  readBit(address) {
    return native.readBit(BigInt(address));
  }

  // ── Escrita / Leitura de Buffer (bytes) ─────────────────────────
  writeBuffer(address, buffer) {
    if (!Buffer.isBuffer(buffer)) buffer = Buffer.from(buffer);
    native.writeBuffer(BigInt(address), buffer);
  }

  readBuffer(address, byteCount) {
    return native.readBuffer(BigInt(address), byteCount);
  }

  // ── Escrita / Leitura de texto (UTF-8) ──────────────────────────
  writeText(address, text) {
    const buf = Buffer.from(text, 'utf8');
    this.writeBuffer(address, buf);
    return buf.length; // retorna quantos bytes foram escritos
  }

  readText(address, byteCount) {
    const buf = this.readBuffer(address, byteCount);
    return buf.toString('utf8');
  }

  // ── Forçar dormência dos chunks ociosos ─────────────────────────
  sleepIdle() {
    return native.sleepIdle();
  }

  // ── Estatísticas do sistema ──────────────────────────────────────
  getStats() {
    const s = native.getStats();
    return {
      totalChunks:       s.totalChunks,
      activeChunks:      s.activeChunks,
      dormantChunks:     s.dormantChunks,
      bitsSaved:         s.bitsSaved,           // bits que NÃO foram carregados
      wakeupCount:       s.wakeupCount,          // vezes que chunk dormiu e acordou 1 bit
      memoryActiveBytes: s.memoryActiveBytes,    // bytes realmente na memória ativa
      chunkSizeBits:     s.chunkSizeBits,
      maxActiveChunks:   s.maxActiveChunks,
      // Economia calculada
      memorySavedBytes:  Number(s.bitsSaved) / 8,
      efficiency:        s.totalChunks > 0
        ? `${((s.dormantChunks / s.totalChunks) * 100).toFixed(1)}% em dormência`
        : '0%'
    };
  }

  // ── Limpa tudo ──────────────────────────────────────────────────
  reset() {
    native.reset();
    console.log('[ChunkOptimizer] Memória resetada.');
  }

  // ── Para o loop de dormência automática ─────────────────────────
  destroy() {
    clearInterval(this._sleepInterval);
  }
}

module.exports = { ChunkOptimizer };
