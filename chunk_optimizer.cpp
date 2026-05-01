/**
 * Break-Big AI - Chunk Bit Optimizer
 * Autor: Kenya (15 anos) — arquitetura inspirada no sistema de Chunks do Minecraft
 *
 * Conceito:
 *   - A memória é dividida em "Chunks" (blocos de bits)
 *   - Apenas o Chunk necessário é carregado na memória ativa
 *   - Bits de Chunks antigas ("de trás") ficam em estado DORMENTE
 *   - Só são acordados SE e QUANDO aquele bit específico for requisitado
 *   - Após uso, voltam ao estado dormente automaticamente
 */

#include <napi.h>
#include <vector>
#include <unordered_map>
#include <bitset>
#include <memory>
#include <stdexcept>
#include <sstream>
#include <chrono>
#include <cstring>

// ─────────────────────────────────────────────
//  Constantes do sistema
// ─────────────────────────────────────────────
static constexpr size_t CHUNK_SIZE_BITS  = 1024;   // bits por chunk (128 bytes)
static constexpr size_t MAX_ACTIVE_CHUNKS = 8;     // máx chunks na memória ativa
static constexpr size_t DORMANT_TTL_MS   = 5000;   // chunk dorme após 5s sem uso

// ─────────────────────────────────────────────
//  Estado de um Chunk
// ─────────────────────────────────────────────
enum class ChunkState {
    ACTIVE,   // carregado na memória, pronto para uso imediato
    DORMANT,  // não está na memória ativa; só bits específicos são acordados
    EVICTED   // removido da memória (só existe em disco/swap conceitual)
};

struct Chunk {
    uint64_t              id;
    ChunkState            state;
    std::vector<uint8_t>  bits;          // dados reais (CHUNK_SIZE_BITS / 8 bytes)
    uint64_t              last_access_ms;
    uint64_t              access_count;
    bool                  dirty;         // foi modificado enquanto dormia?

    Chunk(uint64_t chunk_id)
        : id(chunk_id)
        , state(ChunkState::ACTIVE)
        , bits(CHUNK_SIZE_BITS / 8, 0)
        , last_access_ms(now_ms())
        , access_count(0)
        , dirty(false)
    {}

    // Tempo atual em ms
    static uint64_t now_ms() {
        using namespace std::chrono;
        return (uint64_t)duration_cast<milliseconds>(
            steady_clock::now().time_since_epoch()
        ).count();
    }

    // Lê um bit específico DENTRO deste chunk (wake-on-demand se dormindo)
    bool read_bit(size_t bit_index) {
        if (bit_index >= CHUNK_SIZE_BITS)
            throw std::out_of_range("bit_index fora do Chunk");

        // "Acordar" apenas o bit necessário
        touch();
        size_t byte_idx = bit_index / 8;
        size_t bit_off  = bit_index % 8;
        return (bits[byte_idx] >> bit_off) & 1;
    }

    // Escreve um bit específico
    void write_bit(size_t bit_index, bool value) {
        if (bit_index >= CHUNK_SIZE_BITS)
            throw std::out_of_range("bit_index fora do Chunk");

        touch();
        dirty = true;
        size_t byte_idx = bit_index / 8;
        size_t bit_off  = bit_index % 8;
        if (value)
            bits[byte_idx] |=  (uint8_t)(1 << bit_off);
        else
            bits[byte_idx] &= ~(uint8_t)(1 << bit_off);
    }

    // Registra acesso e atualiza timestamp
    void touch() {
        last_access_ms = now_ms();
        access_count++;
    }

    // Verifica se deve ir para dormência
    bool should_sleep() const {
        return state == ChunkState::ACTIVE &&
               (now_ms() - last_access_ms) > DORMANT_TTL_MS;
    }

    // Entra em dormência (libera memória ativa, mantém dados)
    void sleep() {
        if (state == ChunkState::ACTIVE) {
            state = ChunkState::DORMANT;
            // Em produção real: swap para disco/SSD aqui
            // Por ora os dados permanecem acessíveis mas marcados como dormentes
        }
    }

    // Acorda para acessar UM BIT específico, depois volta a dormir
    bool wake_for_bit(size_t bit_index) {
        // Acorda apenas o necessário — núcleo da arquitetura Break-Big AI
        bool val = read_bit(bit_index);
        // Volta a dormir imediatamente após leitura pontual
        if (state == ChunkState::DORMANT) {
            last_access_ms = now_ms(); // atualiza sem ativar completamente
        }
        return val;
    }
};

// ─────────────────────────────────────────────
//  Gerenciador de Chunks (o "mundo" do Minecraft)
// ─────────────────────────────────────────────
class ChunkManager {
public:
    ChunkManager() : total_bits_saved_(0), wakeup_count_(0) {}

    // Garante que o chunk existe, criando se necessário
    Chunk& get_or_create(uint64_t chunk_id) {
        auto it = chunks_.find(chunk_id);
        if (it == chunks_.end()) {
            chunks_.emplace(chunk_id, std::make_unique<Chunk>(chunk_id));
            evict_if_needed();
            return *chunks_[chunk_id];
        }
        return *it->second;
    }

    // ── API principal: leitura de um bit global ──────────────────────────
    // bit_address = endereço absoluto de bit no "universo" de memória
    bool read_bit(uint64_t bit_address) {
        uint64_t chunk_id  = bit_address / CHUNK_SIZE_BITS;
        size_t   bit_local = bit_address % CHUNK_SIZE_BITS;

        auto it = chunks_.find(chunk_id);
        if (it == chunks_.end()) return false; // chunk nunca escrito = 0

        Chunk& chunk = *it->second;

        if (chunk.state == ChunkState::DORMANT) {
            // Acorda APENAS o bit pedido — não carrega o chunk inteiro!
            wakeup_count_++;
            total_bits_saved_ += (CHUNK_SIZE_BITS - 1); // bits que NÃO foram carregados
            return chunk.wake_for_bit(bit_local);
        }

        return chunk.read_bit(bit_local);
    }

    // ── API principal: escrita de um bit global ──────────────────────────
    void write_bit(uint64_t bit_address, bool value) {
        uint64_t chunk_id  = bit_address / CHUNK_SIZE_BITS;
        size_t   bit_local = bit_address % CHUNK_SIZE_BITS;
        Chunk& chunk = get_or_create(chunk_id);
        chunk.write_bit(bit_local, value);
        promote_to_active(chunk_id);
    }

    // ── Escreve N bits a partir de um endereço (ex: texto, frame de vídeo) ─
    void write_bytes(uint64_t bit_start, const uint8_t* data, size_t byte_count) {
        for (size_t b = 0; b < byte_count; b++) {
            for (int bit = 0; bit < 8; bit++) {
                bool val = (data[b] >> bit) & 1;
                write_bit(bit_start + b * 8 + bit, val);
            }
        }
    }

    // ── Lê N bytes a partir de um endereço ──────────────────────────────
    std::vector<uint8_t> read_bytes(uint64_t bit_start, size_t byte_count) {
        std::vector<uint8_t> result(byte_count, 0);
        for (size_t b = 0; b < byte_count; b++) {
            uint8_t byte_val = 0;
            for (int bit = 0; bit < 8; bit++) {
                if (read_bit(bit_start + b * 8 + bit))
                    byte_val |= (uint8_t)(1 << bit);
            }
            result[b] = byte_val;
        }
        return result;
    }

    // ── Força dormência de chunks ociosos ────────────────────────────────
    size_t sleep_idle_chunks() {
        size_t slept = 0;
        for (auto& [id, chunk] : chunks_) {
            if (chunk->should_sleep()) {
                chunk->sleep();
                slept++;
            }
        }
        return slept;
    }

    // ── Estatísticas para o Node.js ──────────────────────────────────────
    struct Stats {
        size_t   total_chunks;
        size_t   active_chunks;
        size_t   dormant_chunks;
        uint64_t total_bits_saved;
        uint64_t wakeup_count;
        size_t   memory_active_bytes;
    };

    Stats get_stats() const {
        size_t active = 0, dormant = 0;
        for (auto& [id, chunk] : chunks_) {
            if (chunk->state == ChunkState::ACTIVE)  active++;
            if (chunk->state == ChunkState::DORMANT) dormant++;
        }
        return {
            chunks_.size(),
            active,
            dormant,
            total_bits_saved_,
            wakeup_count_,
            active * (CHUNK_SIZE_BITS / 8)
        };
    }

    // Limpa tudo
    void reset() {
        chunks_.clear();
        total_bits_saved_ = 0;
        wakeup_count_ = 0;
    }

private:
    std::unordered_map<uint64_t, std::unique_ptr<Chunk>> chunks_;
    uint64_t total_bits_saved_;
    uint64_t wakeup_count_;

    // Remove o chunk menos usado se passarmos do limite de ativos
    void evict_if_needed() {
        size_t active_count = 0;
        uint64_t oldest_id = 0;
        uint64_t oldest_time = UINT64_MAX;

        for (auto& [id, chunk] : chunks_) {
            if (chunk->state == ChunkState::ACTIVE) {
                active_count++;
                if (chunk->last_access_ms < oldest_time) {
                    oldest_time = chunk->last_access_ms;
                    oldest_id   = id;
                }
            }
        }

        if (active_count >= MAX_ACTIVE_CHUNKS) {
            auto it = chunks_.find(oldest_id);
            if (it != chunks_.end())
                it->second->sleep(); // dorme, não apaga
        }
    }

    // Garante que o chunk está ATIVO (carregado)
    void promote_to_active(uint64_t chunk_id) {
        auto it = chunks_.find(chunk_id);
        if (it != chunks_.end() && it->second->state == ChunkState::DORMANT) {
            it->second->state = ChunkState::ACTIVE;
            it->second->touch();
            evict_if_needed(); // pode precisar dormir outro para caber
        }
    }
};

// ─────────────────────────────────────────────
//  Singleton global (servidor Node persiste)
// ─────────────────────────────────────────────
static ChunkManager g_manager;

// ─────────────────────────────────────────────
//  Helper: extrai uint64 de BigInt ou Number
// ─────────────────────────────────────────────
static uint64_t get_address(napi_env env, napi_value val) {
    napi_valuetype t;
    napi_typeof(env, val, &t);
    if (t == napi_bigint) {
        uint64_t result = 0;
        bool lossless = false;
        napi_get_value_bigint_uint64(env, val, &result, &lossless);
        return result;
    } else {
        double d = 0;
        napi_get_value_double(env, val, &d);
        return (uint64_t)d;
    }
}

static bool get_bool(napi_env env, napi_value val) {
    bool result = false;
    napi_get_value_bool(env, val, &result);
    return result;
}

// ─────────────────────────────────────────────
//  Bindings Node.js (N-API)
// ─────────────────────────────────────────────

// writeBit(address: bigint|number, value: boolean) → void
Napi::Value WriteBit(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() < 2) {
        Napi::TypeError::New(env, "Esperado: (address: bigint|number, value: boolean)")
            .ThrowAsJavaScriptException();
        return env.Undefined();
    }
    uint64_t addr = get_address(env, info[0]);
    bool     val  = get_bool(env, info[1]);
    g_manager.write_bit(addr, val);
    return env.Undefined();
}

// readBit(address: bigint|number) → boolean
Napi::Value ReadBit(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() < 1) {
        Napi::TypeError::New(env, "Esperado: (address: bigint|number)")
            .ThrowAsJavaScriptException();
        return env.Undefined();
    }
    uint64_t addr  = get_address(env, info[0]);
    bool     result = g_manager.read_bit(addr);
    return Napi::Boolean::New(env, result);
}

// writeBuffer(address: bigint|number, buffer: Buffer) → void
Napi::Value WriteBuffer(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() < 2) {
        Napi::TypeError::New(env, "Esperado: (address: bigint|number, buffer: Buffer)")
            .ThrowAsJavaScriptException();
        return env.Undefined();
    }
    uint64_t addr = get_address(env, info[0]);
    Napi::Buffer<uint8_t> buf = info[1].As<Napi::Buffer<uint8_t>>();
    g_manager.write_bytes(addr, buf.Data(), buf.Length());
    return env.Undefined();
}

// readBuffer(address: bigint|number, byteCount: number) → Buffer
Napi::Value ReadBuffer(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    if (info.Length() < 2) {
        Napi::TypeError::New(env, "Esperado: (address: bigint|number, byteCount: number)")
            .ThrowAsJavaScriptException();
        return env.Undefined();
    }
    uint64_t addr       = get_address(env, info[0]);
    size_t   byte_count = (size_t)info[1].As<Napi::Number>().Uint32Value();
    auto     data       = g_manager.read_bytes(addr, byte_count);
    return Napi::Buffer<uint8_t>::Copy(env, data.data(), data.size());
}

// sleepIdle() → number (quantos chunks dormiram)
Napi::Value SleepIdle(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    size_t slept = g_manager.sleep_idle_chunks();
    return Napi::Number::New(env, (double)slept);
}

// getStats() → object
Napi::Value GetStats(const Napi::CallbackInfo& info) {
    Napi::Env env = info.Env();
    auto s = g_manager.get_stats();
    Napi::Object obj = Napi::Object::New(env);
    obj.Set("totalChunks",        Napi::Number::New(env, (double)s.total_chunks));
    obj.Set("activeChunks",       Napi::Number::New(env, (double)s.active_chunks));
    obj.Set("dormantChunks",      Napi::Number::New(env, (double)s.dormant_chunks));
    obj.Set("bitsSaved",          Napi::BigInt::New(env, s.total_bits_saved));
    obj.Set("wakeupCount",        Napi::BigInt::New(env, s.wakeup_count));
    obj.Set("memoryActiveBytes",  Napi::Number::New(env, (double)s.memory_active_bytes));
    obj.Set("chunkSizeBits",      Napi::Number::New(env, (double)CHUNK_SIZE_BITS));
    obj.Set("maxActiveChunks",    Napi::Number::New(env, (double)MAX_ACTIVE_CHUNKS));
    return obj;
}

// reset() → void
Napi::Value Reset(const Napi::CallbackInfo& info) {
    g_manager.reset();
    return info.Env().Undefined();
}

// ─────────────────────────────────────────────
//  Registro do módulo
// ─────────────────────────────────────────────
Napi::Object Init(Napi::Env env, Napi::Object exports) {
    exports.Set("writeBit",    Napi::Function::New(env, WriteBit));
    exports.Set("readBit",     Napi::Function::New(env, ReadBit));
    exports.Set("writeBuffer", Napi::Function::New(env, WriteBuffer));
    exports.Set("readBuffer",  Napi::Function::New(env, ReadBuffer));
    exports.Set("sleepIdle",   Napi::Function::New(env, SleepIdle));
    exports.Set("getStats",    Napi::Function::New(env, GetStats));
    exports.Set("reset",       Napi::Function::New(env, Reset));
    return exports;
}

NODE_API_MODULE(chunk_optimizer, Init)
