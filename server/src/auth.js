// Editor authentication: one shared password plus a per-person TOTP code (Google Authenticator).
//
// Environment (written by `npm run setup-editor`):
//   EDITOR_PASSWORD_HASH   scrypt$<N>$<salt b64>$<hash b64>
//   EDITOR_TOTP_SECRETS    Name:BASE32SECRET,Name:BASE32SECRET   (one per person / QR code)
//   EDITOR_SESSION_SECRET  random string used to sign session tokens
//
// Sessions are signed bearer tokens (not cookies: the site and the API live on different domains).

const crypto = require("crypto");

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

// ---- base32 (RFC 4648, no padding) --------------------------------------------
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buf) {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = str.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error("invalid base32 character");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// ---- TOTP (RFC 6238, SHA-1, 6 digits, 30 s) -------------------------------------
function hotp(key, counter) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", key).update(msg).digest();
  const off = h[h.length - 1] & 0xf;
  const code = (h.readUInt32BE(off) & 0x7fffffff) % 10 ** TOTP_DIGITS;
  return String(code).padStart(TOTP_DIGITS, "0");
}

/** Returns the matching time-step counter, or -1. Accepts one step of clock drift either way. */
function verifyTotp(secretB32, code, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return -1;
  const key = base32Decode(secretB32);
  const counter = Math.floor(now / 1000 / TOTP_STEP_SECONDS);
  for (const c of [counter, counter - 1, counter + 1]) {
    if (safeEqual(hotp(key, c), code)) return c;
  }
  return -1;
}

function newTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function otpauthUrl(secretB32, account, issuer = "Marc Yu Editor") {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

// ---- password (scrypt) ------------------------------------------------------------
const SCRYPT_N = 2 ** 15;
const SCRYPT_OPTS = { N: SCRYPT_N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, SCRYPT_OPTS);
  return `scrypt$${SCRYPT_N}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

function verifyPassword(password, stored) {
  const [scheme, n, saltB64, hashB64] = String(stored || "").split("$");
  if (scheme !== "scrypt" || !n || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = crypto.scryptSync(String(password), Buffer.from(saltB64, "base64"), expected.length, {
    ...SCRYPT_OPTS,
    N: Number(n),
  });
  return crypto.timingSafeEqual(actual, expected);
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

// ---- configuration ----------------------------------------------------------------
function loadUsers() {
  return String(process.env.EDITOR_TOTP_SECRETS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const i = entry.lastIndexOf(":");
      return { name: entry.slice(0, i).trim(), secret: entry.slice(i + 1).trim() };
    })
    .filter((u) => u.name && u.secret);
}

let sessionSecret = process.env.EDITOR_SESSION_SECRET;
if (!sessionSecret) {
  sessionSecret = crypto.randomBytes(32).toString("hex");
  console.warn("EDITOR_SESSION_SECRET is not set: editor sessions will end whenever the server restarts.");
}

function editorConfigured() {
  return Boolean(process.env.EDITOR_PASSWORD_HASH) && loadUsers().length > 0;
}

// ---- session tokens -----------------------------------------------------------------
const b64url = (buf) => Buffer.from(buf).toString("base64url");

function signSession(user) {
  const payload = b64url(JSON.stringify({ u: user, exp: Date.now() + SESSION_TTL_MS }));
  const sig = b64url(crypto.createHmac("sha256", sessionSecret).update(payload).digest());
  return `${payload}.${sig}`;
}

function verifySession(token) {
  const [payload, sig] = String(token || "").split(".");
  if (!payload || !sig) return null;
  const expected = b64url(crypto.createHmac("sha256", sessionSecret).update(payload).digest());
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    // A person removed from EDITOR_TOTP_SECRETS loses access straight away.
    if (!loadUsers().some((u) => u.name === data.u)) return null;
    return { user: data.u, expiresAt: data.exp };
  } catch {
    return null;
  }
}

// ---- login rate limiting ---------------------------------------------------------------
// Failed attempts are counted per client IP and in total, over a sliding window.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_IP = 8;
const MAX_FAILS_TOTAL = 40;
const fails = new Map(); // ip -> [timestamps]
let totalFails = [];

function prune(list, now) {
  return list.filter((t) => now - t < WINDOW_MS);
}

function loginBlocked(ip, now = Date.now()) {
  totalFails = prune(totalFails, now);
  const mine = prune(fails.get(ip) || [], now);
  fails.set(ip, mine);
  return mine.length >= MAX_FAILS_PER_IP || totalFails.length >= MAX_FAILS_TOTAL;
}

function recordFail(ip, now = Date.now()) {
  fails.set(ip, [...prune(fails.get(ip) || [], now), now]);
  totalFails.push(now);
}

// A code can be used once: remember the last accepted time step per person.
const lastCounter = new Map();

/** Checks password + code. Returns the person's name, or null. */
function login(password, code, ip) {
  if (!editorConfigured()) return { error: "The editor is not set up yet.", status: 503 };
  if (loginBlocked(ip)) return { error: "Too many attempts. Try again in a few minutes.", status: 429 };

  const passwordOk = verifyPassword(password, process.env.EDITOR_PASSWORD_HASH);
  let matched = null;
  if (passwordOk) {
    for (const u of loadUsers()) {
      const counter = verifyTotp(u.secret, String(code || "").replace(/\s/g, ""));
      if (counter !== -1 && counter > (lastCounter.get(u.name) ?? -1)) {
        matched = u.name;
        lastCounter.set(u.name, counter);
        break;
      }
    }
  }
  if (!matched) {
    recordFail(ip);
    return { error: "Incorrect password or code.", status: 401 };
  }
  fails.delete(ip);
  const token = signSession(matched);
  return { token, user: matched, expiresAt: verifySession(token).expiresAt };
}

/** Express middleware: requires a valid editor session. */
function requireEditor(req, res, next) {
  const m = /^Bearer (.+)$/.exec(req.get("authorization") || "");
  const session = m && verifySession(m[1]);
  if (!session) return res.status(401).json({ error: "Your session has ended. Sign in again." });
  req.editor = session;
  next();
}

module.exports = {
  login,
  requireEditor,
  verifySession,
  editorConfigured,
  // used by scripts/setup-editor.js and tests
  hashPassword,
  verifyPassword,
  newTotpSecret,
  otpauthUrl,
  verifyTotp,
  hotp,
  base32Decode,
};
