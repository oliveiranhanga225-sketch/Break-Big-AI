/**
 * Break-Big AI — Servidor Node.js persistente
 * Roda sem parar, expõe o ChunkOptimizer via HTTP
 * 
 * Rotas:
 *   GET  /stats              → estatísticas dos chunks
 *   POST /write/bit          → escreve 1 bit
 *   GET  /read/bit/:addr     → lê 1 bit
 *   POST /write/text         → escreve texto numa "região" de memória
 *   GET  /read/text/:addr/:len → lê texto
 *   POST /sleep              → força dormência dos chunks ociosos
 *   POST /reset              → limpa tudo
 */

const http    = require('http');
const url     = require('url');
const { ChunkOptimizer } = require('./ChunkOptimizer');

const PORT = process.env.PORT || 3747;

// ─── Instância global que persiste enquanto o servidor estiver vivo ───
const optimizer = new ChunkOptimizer();

// ─── Utilitários HTTP ─────────────────────────────────────────────────
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => data += chunk);
    req.on('end',  () => {
      try { resolve(JSON.parse(data || '{}')); }
      catch(e) { resolve({}); }
    });
    req.on('error', reject);
  });
}

function send(res, status, body) {
  const json = JSON.stringify(body, (_, v) =>
    typeof v === 'bigint' ? v.toString() : v
  );
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(json);
}

// ─── Roteador ────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  const parsed   = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const method   = req.method;

  // CORS preflight
  if (method === 'OPTIONS') { send(res, 200, {}); return; }

  try {

    // GET /stats
    if (method === 'GET' && pathname === '/stats') {
      return send(res, 200, { ok: true, stats: optimizer.getStats() });
    }

    // POST /write/bit  { address, value }
    if (method === 'POST' && pathname === '/write/bit') {
      const body = await readBody(req);
      if (body.address === undefined || body.value === undefined)
        return send(res, 400, { error: 'address e value são obrigatórios' });
      optimizer.writeBit(Number(body.address), Boolean(body.value));
      return send(res, 200, { ok: true });
    }

    // GET /read/bit/:addr
    if (method === 'GET' && pathname.startsWith('/read/bit/')) {
      const addr = Number(pathname.split('/')[3]);
      if (isNaN(addr)) return send(res, 400, { error: 'endereço inválido' });
      const value = optimizer.readBit(addr);
      return send(res, 200, { ok: true, address: addr, value });
    }

    // POST /write/text  { address, text }
    if (method === 'POST' && pathname === '/write/text') {
      const body = await readBody(req);
      if (!body.text || body.address === undefined)
        return send(res, 400, { error: 'address e text são obrigatórios' });
      const written = optimizer.writeText(Number(body.address), body.text);
      return send(res, 200, { ok: true, bytesWritten: written });
    }

    // GET /read/text/:addr/:len
    if (method === 'GET' && pathname.startsWith('/read/text/')) {
      const parts = pathname.split('/');
      const addr  = Number(parts[3]);
      const len   = Number(parts[4]);
      if (isNaN(addr) || isNaN(len))
        return send(res, 400, { error: 'endereço ou comprimento inválidos' });
      const text = optimizer.readText(addr, len);
      return send(res, 200, { ok: true, address: addr, text });
    }

    // POST /sleep
    if (method === 'POST' && pathname === '/sleep') {
      const slept = optimizer.sleepIdle();
      return send(res, 200, { ok: true, chunksDormidos: slept });
    }

    // POST /reset
    if (method === 'POST' && pathname === '/reset') {
      optimizer.reset();
      return send(res, 200, { ok: true, message: 'Memória resetada.' });
    }

    // 404
    send(res, 404, { error: `Rota não encontrada: ${method} ${pathname}` });

  } catch (err) {
    console.error('[Servidor] Erro interno:', err);
    send(res, 500, { error: err.message });
  }
});

// ─── Graceful shutdown ────────────────────────────────────────────────
function shutdown(signal) {
  console.log(`\n[Servidor] Recebido ${signal}. Encerrando com segurança...`);
  optimizer.destroy();
  server.close(() => {
    console.log('[Servidor] Encerrado.');
    process.exit(0);
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

// ─── Inicia ───────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════════╗');
  console.log('║         Break-Big AI — Chunk Optimizer           ║');
  console.log('║         por Kenya (15 anos)                      ║');
  console.log('╠══════════════════════════════════════════════════╣');
  console.log(`║  Servidor rodando em: http://localhost:${PORT}    ║`);
  console.log('║  Pressione Ctrl+C para encerrar                  ║');
  console.log('╚══════════════════════════════════════════════════╝');
  console.log('');
  console.log('[ChunkOptimizer] Sistema de Chunks inspirado no Minecraft');
  console.log(`[ChunkOptimizer] Chunk size: 1024 bits | Max ativos: 8`);
  console.log('[ChunkOptimizer] Bits dormentes só acordam quando necessário!');
  console.log('');
});
