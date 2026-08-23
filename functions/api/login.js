import { getAdminUsers, makeToken, checkRateLimit, clearRateLimit, COOKIE_NAME } from './_auth';

export async function onRequestPost({ request, env }) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const limit = await checkRateLimit(env, ip);
  
  if (!limit.allowed) {
    return Response.json({ error: `Too many attempts. Retry in ${limit.retryAfter}s.` }, { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } });
  }

  const { username, passcode } = await request.json().catch(() => ({}));
  if (!username || !passcode) return Response.json({ error: 'Select Admin and enter passcode.' }, { status: 400 });

  const users = getAdminUsers(env);
  if (users[username] !== passcode) return Response.json({ error: `Invalid passcode for ${username}` }, { status: 401 });

  await clearRateLimit(env, ip);
  const token = await makeToken(username, env);
  return new Response(JSON.stringify({ ok: true, admin: username }), {
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=1209600`,
    },
  });
}