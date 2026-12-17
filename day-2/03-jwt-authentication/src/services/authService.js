const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

class AuthService {
  constructor({ jwtAccessSecret, jwtIssuer, jwtAccessExpiresIn, refreshTtlMs }) {
    this.jwtAccessSecret = jwtAccessSecret;
    this.jwtIssuer = jwtIssuer;
    this.jwtAccessExpiresIn = jwtAccessExpiresIn;
    this.refreshTtlMs = refreshTtlMs;

    // Seed demo users with scrypt password hashes
    this.users = [
      {
        id: 'usr_alice',
        email: 'alice@example.com',
        name: 'Alice',
        role: 'customer',
        passwordHash: hashPassword('Password123!')
      },
      {
        id: 'usr_admin',
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
        passwordHash: hashPassword('AdminPass123!')
      }
    ];

    // Refresh token rotation store (simulates Redis/DB):
    // tokenHash -> { familyId, userId, used, revoked, expiresAt }
    this.refreshTokens = new Map();
    // familyId -> boolean (revoked)
    this.revokedFamilies = new Set();
  }

  authenticateUser(email, password) {
    const user = this.users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return null;
    }
    return user;
  }

  issueAccessToken(user) {
    return jwt.sign(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role
      },
      this.jwtAccessSecret,
      {
        expiresIn: this.jwtAccessExpiresIn,
        issuer: this.jwtIssuer,
        jwtid: crypto.randomUUID()
      }
    );
  }

  issueRefreshToken(userId, familyId = crypto.randomUUID()) {
    const rawRefreshToken = `rt_${crypto.randomBytes(32).toString('hex')}`;
    this.refreshTokens.set(hashToken(rawRefreshToken), {
      familyId,
      userId,
      used: false,
      expiresAt: Date.now() + this.refreshTtlMs
    });
    return { rawRefreshToken, familyId };
  }

  login(email, password) {
    const user = this.authenticateUser(email, password);
    if (!user) return null;

    const accessToken = this.issueAccessToken(user);
    const { rawRefreshToken, familyId } = this.issueRefreshToken(user.id);
    return {
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      accessToken,
      refreshToken: rawRefreshToken,
      familyId
    };
  }

  /**
   * Implements Refresh Token Rotation + Reuse Detection (Slide 24):
   * - Valid unused token -> marked used, issues new pair in same family
   * - Replayed (already used) token -> revokes entire family immediately!
   */
  rotateRefreshToken(rawRefreshToken) {
    const record = this.refreshTokens.get(hashToken(rawRefreshToken));
    if (!record) {
      return { ok: false, code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token not recognized' };
    }

    if (this.revokedFamilies.has(record.familyId)) {
      return {
        ok: false,
        code: 'TOKEN_FAMILY_REVOKED',
        message: 'Session was revoked due to logout or token reuse'
      };
    }

    if (record.used) {
      // Reuse detection! Possible token theft -> invalidate the entire family
      this.revokedFamilies.add(record.familyId);
      return {
        ok: false,
        code: 'REFRESH_TOKEN_REUSE_DETECTED',
        message: 'Refresh token reuse detected; entire session family revoked'
      };
    }

    if (Date.now() > record.expiresAt) {
      return { ok: false, code: 'REFRESH_TOKEN_EXPIRED', message: 'Refresh token expired' };
    }

    const user = this.users.find((u) => u.id === record.userId);
    if (!user) {
      return { ok: false, code: 'USER_NOT_FOUND', message: 'User no longer exists' };
    }

    record.used = true;
    const accessToken = this.issueAccessToken(user);
    const { rawRefreshToken: nextRefreshToken } = this.issueRefreshToken(user.id, record.familyId);

    return {
      ok: true,
      accessToken,
      refreshToken: nextRefreshToken,
      familyId: record.familyId
    };
  }

  revokeByRefreshToken(rawRefreshToken) {
    const record = this.refreshTokens.get(hashToken(rawRefreshToken));
    if (record) {
      this.revokedFamilies.add(record.familyId);
    }
  }

  /**
   * Educational helper showing how JWT header & payload are Base64Url-decoded
   * (readable by anyone without the secret!) while signature proves integrity.
   */
  decodeWithoutVerifying(token) {
    return jwt.decode(token, { complete: true });
  }
}

module.exports = { AuthService };
