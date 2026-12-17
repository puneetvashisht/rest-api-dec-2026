const crypto = require('node:crypto');

function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function generateRawApiKey(prefix = 'nice_live_') {
  return `${prefix}${crypto.randomBytes(32).toString('hex')}`;
}

/**
 * Stores ONLY SHA-256 hashes of API keys, never plaintext keys (Slides 20–21).
 */
class ApiKeyStore {
  constructor() {
    this.records = new Map();
    this.nextKeyNum = 1;

    // Seed two deterministic demo keys for quick classroom curl demos
    this.seedDemoClient({
      keyId: 'key_partner_readonly',
      clientName: 'Analytics Partner (Read-Only)',
      rawKey: 'nice_demo_readonly_key_123456',
      scopes: ['orders:read'],
      rateLimitPerMin: 60
    });

    this.seedDemoClient({
      keyId: 'key_erp_readwrite',
      clientName: 'ERP Fulfillment Service',
      rawKey: 'nice_demo_readwrite_key_789012',
      scopes: ['orders:read', 'orders:write'],
      rateLimitPerMin: 120
    });
  }

  seedDemoClient({ keyId, clientName, rawKey, scopes, rateLimitPerMin }) {
    this.records.set(keyId, {
      keyId,
      clientName,
      keyPrefix: rawKey.slice(0, 14),
      keyHash: hashApiKey(rawKey),
      scopes,
      rateLimitPerMin,
      revoked: false,
      createdAt: new Date().toISOString()
    });
  }

  /**
   * Generates a high-entropy key, stores ONLY its SHA-256 hash,
   * and returns the plaintext key ONCE for the caller to copy.
   */
  createKey({ clientName, scopes = ['orders:read'], rateLimitPerMin = 60 }) {
    const keyId = `key_${this.nextKeyNum++}_${crypto.randomBytes(4).toString('hex')}`;
    const rawKey = generateRawApiKey();
    const record = {
      keyId,
      clientName,
      keyPrefix: rawKey.slice(0, 14),
      keyHash: hashApiKey(rawKey),
      scopes,
      rateLimitPerMin,
      revoked: false,
      createdAt: new Date().toISOString()
    };
    this.records.set(keyId, record);

    return {
      keyId: record.keyId,
      clientName: record.clientName,
      keyPrefix: record.keyPrefix,
      scopes: record.scopes,
      createdAt: record.createdAt,
      plaintextKey: rawKey // Shown ONCE!
    };
  }

  listPublicMetadata() {
    return Array.from(this.records.values()).map((r) => ({
      keyId: r.keyId,
      clientName: r.clientName,
      keyPrefix: r.keyPrefix,
      scopes: r.scopes,
      rateLimitPerMin: r.rateLimitPerMin,
      revoked: r.revoked,
      createdAt: r.createdAt
    }));
  }

  /**
   * Constant-time hash comparison to prevent timing side-channel attacks (Slide 20).
   */
  findByRawKey(rawKey) {
    const incomingBuf = Buffer.from(hashApiKey(rawKey), 'hex');

    for (const record of this.records.values()) {
      const storedBuf = Buffer.from(record.keyHash, 'hex');
      if (
        incomingBuf.length === storedBuf.length &&
        crypto.timingSafeEqual(incomingBuf, storedBuf)
      ) {
        return record;
      }
    }
    return null;
  }

  revokeKey(keyId) {
    const record = this.records.get(keyId);
    if (!record) return null;
    record.revoked = true;
    record.revokedAt = new Date().toISOString();
    return record;
  }

  rotateKey(keyId) {
    const oldRecord = this.records.get(keyId);
    if (!oldRecord) return null;
    this.revokeKey(keyId);
    return this.createKey({
      clientName: oldRecord.clientName,
      scopes: oldRecord.scopes,
      rateLimitPerMin: oldRecord.rateLimitPerMin
    });
  }
}

module.exports = { ApiKeyStore, hashApiKey, generateRawApiKey };
