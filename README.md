# Break-Big AI — Chunk Bit Optimizer
**Autor: Kenya (15 anos)**  
*Arquitetura inspirada no sistema de Chunks do Minecraft (Marcus Notch, 2009-2011)*

---

## O que é isso?

Um otimizador de memória em C++ que roda dentro do Node.js.  
Em vez de carregar tudo na memória de uma vez, ele divide os dados em **Chunks** (blocos de bits) — igual ao Minecraft divide o mapa em lajotas.

O computador só "olha" para o Chunk que precisa no momento.  
E se precisar de um bit de um Chunk que já está **dormindo**, ele acorda **apenas aquele bit**, não o Chunk inteiro.

---

## Como funciona

```
Endereço global de bit
        ↓
[ Chunk 0 ] [ Chunk 1 ] [ Chunk 2 ] ... [ Chunk N ]
 1024 bits   1024 bits   1024 bits         dormindo
  ATIVO       ATIVO      DORMINDO    ←  acorda só o bit pedido
```

- **ACTIVE**: Chunk carregado na memória, pronto para uso
- **DORMANT**: Chunk fora da memória; se um bit for pedido, só esse bit é acordado
- **Máx 8 chunks ativos** ao mesmo tempo (o mais antigo vai dormir quando um novo entra)
- **TTL de 5 segundos**: chunk sem uso vai dormir automaticamente

---

## Instalação

```bash
# Instale as dependências
npm install

# Compile o addon C++
node build.js
```

**Requisitos:**
- Node.js 16+
- g++ com suporte a C++17
- Linux: `sudo apt-get install nodejs-dev`

---

## Uso

### Iniciar o servidor (roda sem parar)
```bash
node server.js
```

### API HTTP (porta 3747)

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/stats` | Estatísticas dos chunks |
| POST | `/write/bit` | Escreve 1 bit `{ address, value }` |
| GET | `/read/bit/:addr` | Lê 1 bit |
| POST | `/write/text` | Escreve texto `{ address, text }` |
| GET | `/read/text/:addr/:len` | Lê texto |
| POST | `/sleep` | Força dormência dos chunks ociosos |
| POST | `/reset` | Limpa a memória |

### Uso direto no código

```javascript
const { ChunkOptimizer } = require('./ChunkOptimizer');

const opt = new ChunkOptimizer();

// Escrever e ler bits
opt.writeBit(0, true);
console.log(opt.readBit(0)); // true

// Escrever e ler texto
opt.writeText(1024, 'Cena 1: O herói aparece...');
console.log(opt.readText(1024, 25)); // "Cena 1: O herói aparece..."

// Ver estatísticas
console.log(opt.getStats());
// {
//   totalChunks: 3,
//   activeChunks: 2,
//   dormantChunks: 1,
//   efficiency: '33.3% em dormência',
//   memoryActiveBytes: 256,
//   ...
// }
```

---

## Exemplo: /stats

```json
{
  "ok": true,
  "stats": {
    "totalChunks": 23,
    "activeChunks": 7,
    "dormantChunks": 16,
    "bitsSaved": "16384",
    "wakeupCount": "5",
    "memoryActiveBytes": 896,
    "efficiency": "69.6% em dormência"
  }
}
```

---

## Próximos passos (Break-Big AI)

- [ ] Treinar modelo de IA leve sobre os chunks otimizados
- [ ] Chatbot que gera filmes cena por cena a partir do livro
- [ ] Interface HTML/CSS/JS sobre o servidor
- [ ] Liberar tudo Open-Source

---

*"Não precisei carregar o mundo inteiro. Só a lajota que eu precisava."*  
— Kenya, 15 anos
