export const COOKIE_NAME = 'cf_studio_auth';
const enc = new TextEncoder();
const toHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

export function getAdminUsers(env) {
  return {
    'Admin 1': env.ADMIN1_PASS || 'admin1pass',
    'Admin 2': env.ADMIN2_PASS || 'admin2pass',
    'Admin 3': env.ADMIN3_PASS || 'admin3pass',
    'Admin 4': env.ADMIN4_PASS || 'admin4pass',
    'Admin 5': env.ADMIN5_PASS || 'admin5pass',
  };
}

export async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

export async function makeToken(username, env) {
  const secret = env.SESSION_SECRET || 'dev_secret';
  const exp = String(Date.now() + 14 * 864e5);
  const sig = await hmac(secret, `${username}:${exp}`);
  return `${username}.${exp}.${sig}`;
}

export async function parseToken(token, env) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [username, exp, sig] = parts;
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now()) return null;
  const secret = env.SESSION_SECRET || 'dev_secret';
  const expectedSig = await hmac(secret, `${username}:${exp}`);
  if (sig.length !== expectedSig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
  return diff === 0 ? username : null;
}

export function readCookie(request) {
  const m = (request.headers.get('Cookie') || '').match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  return m ? m[1] : null;
}

export async function checkRateLimit(env, ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const maxAttempts = 5;
  const existing = await env.DB.prepare("SELECT * FROM login_attempts WHERE ip = ?").bind(ip).first();

  if (existing) {
    if (now - existing.first_attempt > windowMs) {
      await env.DB.prepare("UPDATE login_attempts SET attempts = 1, first_attempt = ?, last_attempt = ? WHERE ip = ?").bind(now, now, ip).run();
      return { allowed: true };
    }
    if (existing.attempts >= maxAttempts) {
      return { allowed: false, retryAfter: Math.ceil((existing.first_attempt + windowMs - now) / 1000) };
    }
    await env.DB.prepare("UPDATE login_attempts SET attempts = attempts + 1, last_attempt = ? WHERE ip = ?").bind(now, ip).run();
    return { allowed: true };
  }
  await env.DB.prepare("INSERT INTO login_attempts (ip, attempts, first_attempt, last_attempt) VALUES (?, 1, ?, ?)").bind(ip, now, now).run();
  return { allowed: true };
}

export function clearRateLimit(env, ip) {
  return env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
}